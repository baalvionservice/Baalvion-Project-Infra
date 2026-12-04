'use strict';
const request = require('supertest');
const { loopback } = require('../../testing/loopback');
const { createAuthServer } = require('@baalvion/auth-node');
const app = loopback(require('../../app'));
const { pool, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const subscriptions = require('../../service/subscriptions');
const workspaces = require('../../service/workspaces');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId, roles = ['owner']) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        post: (url, body) => request(app).post(`/v1${url}`).set(header).send(body),
    };
};
const operator = () => as('op', ['super_admin']);
const now = new Date('2026-12-09T12:00:00+05:30');
let count = 0;

const plan = async (extra = {}) => (await operator().post('/platform/plans', {
    name: 'Yearly', currency: 'USD', price: '2000', billing: 'yearly', minutesPerYear: 10, extraMinutePrice: '0.1234', ...extra,
})).body.data;

async function business(isDemo = false) {
    count += 1;
    const made = await workspaces.create('op', { name: `Business ${count}`, ownerUserId: `owner${count}`, isDemo });
    return { id: made.id, owner: as(`owner${count}`), workspace: await workspaces.membership(made.id, `owner${count}`) };
}

const subscribe = (id, planId, startsOn = '2026-01-01', extra = {}) => operator()
    .post(`/platform/accounts/${id}/subscriptions`, { planId, startsOn, ...extra });

const call = (tenant, { at = '2026-06-01T10:00:00+05:30', seconds = 61, status = 'completed', source = 'manual' } = {}) => inWorkspace(tenant, async (client) => {
    if (source === 'manual') {
        await client.query(
            `INSERT INTO calls (tenant_id, direction, source, status, handled_by, started_at, duration_seconds)
             VALUES ($1, 'outbound', 'manual', $2, 'x', $3, $4)`, [tenant, status, at, seconds],
        );
        return;
    }
    const { rows: [agent] } = await client.query(
        `INSERT INTO agents (tenant_id, name, template, config, created_by, updated_by)
         VALUES ($1, 'A' || gen_random_uuid(), 'sales', '{}', 'x', 'x') RETURNING id`, [tenant],
    );
    await client.query(
        `INSERT INTO agent_versions (tenant_id, agent_id, version, name, config, brief, published_by)
         VALUES ($1, $2, 1, 'A', '{}', 'b', 'x')`, [tenant, agent.id],
    );
    await client.query(
        `INSERT INTO calls (tenant_id, agent_id, agent_version, direction, source, provider, status, handled_by, started_at, duration_seconds)
         VALUES ($1, $2, 1, 'outbound', 'provider', 'exotel', $3, 'x', $4, $5)`, [tenant, agent.id, status, at, seconds],
    );
});

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

describe('plans', () => {
    test('only platform staff set prices or see the overview', async () => {
        const { owner, id } = await business();
        expect((await owner.post('/platform/plans', {})).status).toBe(403);
        expect((await owner.get('/platform/overview')).status).toBe(403);
        expect((await owner.get(`/platform/accounts/${id}`)).status).toBe(403);
        expect((await owner.post(`/platform/accounts/${id}/subscriptions`, {})).status).toBe(403);
    });

    test('amounts must be plain money', async () => {
        for (const price of ['2,000', '-1', '1.005', '1e3']) {
            expect((await operator().post('/platform/plans', { name: 'Bad', currency: 'USD', price, billing: 'yearly', minutesPerYear: 1 })).status).toBe(400);
        }
    });

    test('a retired plan cannot be sold, and those on it keep their terms', async () => {
        const offered = await plan();
        const first = await business();
        await subscribe(first.id, offered.id);
        expect((await operator().post(`/platform/plans/${offered.id}/retire`)).status).toBe(200);
        expect((await subscribe((await business()).id, offered.id)).status).toBe(400);
        expect(await subscriptions.current(first.workspace, now)).toMatchObject({ planName: 'Yearly', price: '2000.00' });
    });
});

describe('what a business has bought', () => {
    test('a yearly plan covers one year, and dates cannot overlap', async () => {
        const yearly = await plan();
        const { id, workspace } = await business();
        const made = await subscribe(id, yearly.id);
        expect(made.body.data).toMatchObject({ startsOn: '2026-01-01', endsOn: '2027-01-01', paid: '0.00' });
        expect((await subscribe(id, yearly.id, '2026-12-31')).status).toBe(409);
        expect(await subscriptions.current(workspace, now)).toMatchObject({ endingSoon: true });
        expect((await subscribe(id, yearly.id, '2027-01-01')).status).toBe(201);
        expect(await subscriptions.current(workspace, now)).toMatchObject({ endingSoon: false });
        expect(await subscriptions.current(workspace, new Date('2028-02-01T00:00:00Z'))).toBeNull();
    });

    test('a permanent plan has no end and a new minute allowance each year', async () => {
        const forever = await plan({ name: 'Permanent', price: '10000', billing: 'lifetime' });
        const { id, workspace } = await business();
        expect((await subscribe(id, forever.id, '2025-03-15')).body.data.endsOn).toBeNull();
        await call(id, { source: 'provider', at: '2025-06-01T10:00:00+05:30', seconds: 6000 });
        await call(id, { source: 'provider', at: '2026-04-01T10:00:00+05:30', seconds: 30 });
        expect(await subscriptions.current(workspace, now)).toMatchObject({
            periodStart: '2026-03-15', periodEnd: '2027-03-15', minutesUsed: 1, extraMinutes: 0, endingSoon: false,
        });
        expect((await subscribe(id, forever.id, '2040-01-01')).status).toBe(409);
    });

    test('only finished agent calls count, each rounded up, and extra minutes are valued exactly', async () => {
        const yearly = await plan();
        const { id, workspace } = await business();
        await subscribe(id, yearly.id);
        await call(id, { source: 'provider', seconds: 61 });
        await call(id, { source: 'provider', seconds: 600 });
        await call(id, { source: 'provider', seconds: 0 });
        await call(id, { source: 'provider', seconds: null });
        await call(id, { source: 'provider', seconds: 500, status: 'failed' });
        await call(id, { source: 'manual', seconds: 900 });
        await call(id, { source: 'provider', seconds: 900, at: '2025-12-31T23:00:00+05:30' });
        expect(await subscriptions.current(workspace, now)).toMatchObject({
            minutesUsed: 12, minutesIncluded: 10, extraMinutes: 2, extraValue: '0.25', unmeasuredCalls: 1,
        });
    });

    test('a payment reference is recorded once', async () => {
        const yearly = await plan();
        const { id, owner } = await business();
        const sub = (await subscribe(id, yearly.id, '2026-01-01', { price: '1800' })).body.data;
        const url = `/platform/accounts/${id}/subscriptions/${sub.id}/payments`;
        const payment = { amount: '900.10', receivedOn: '2026-01-02', reference: 'UTR-1001' };
        expect((await operator().post(url, payment)).status).toBe(201);
        expect((await operator().post(url, { ...payment, reference: 'utr-1001' })).status).toBe(409);
        expect((await operator().post(url, { ...payment, amount: '0', reference: 'UTR-2' })).status).toBe(400);
        expect((await operator().post(url, { ...payment, receivedOn: '2026-02-30', reference: 'UTR-3' })).status).toBe(400);
        await operator().post(url, { ...payment, amount: '899.90', reference: 'UTR-1002' });
        const account = (await operator().get(`/platform/accounts/${id}`)).body.data;
        expect(account.subscriptions[0]).toMatchObject({ price: '1800.00', paid: '1800.00' });
        expect(account.payments).toHaveLength(2);
        expect((await owner.get(`/workspaces/${id}/plan`)).status).toBe(200);
    });

    test('cancelling frees the dates and keeps the record', async () => {
        const yearly = await plan();
        const { id, workspace } = await business();
        const sub = (await subscribe(id, yearly.id)).body.data;
        const url = `/platform/accounts/${id}/subscriptions/${sub.id}/cancel`;
        expect((await operator().post(url, { reason: 'Entered on the wrong business' })).status).toBe(200);
        expect((await operator().post(url, { reason: 'again' })).status).toBe(409);
        expect(await subscriptions.current(workspace, now)).toBeNull();
        expect((await subscribe(id, yearly.id)).status).toBe(201);
    });

    test('a demo account cannot be sold a plan, and sales staff cannot see the plan', async () => {
        const yearly = await plan();
        const demo = await business(true);
        expect((await subscribe(demo.id, yearly.id)).status).toBe(400);
        const real = await business();
        await workspaces.setMember(real.id, 'op', { userId: 'desk', role: 'sales' });
        expect((await as('desk').get(`/workspaces/${real.id}/plan`)).status).toBe(403);
    });
});

describe('the overview', () => {
    test('lists real businesses with totals of what was received', async () => {
        const seen = (await operator().get('/platform/overview')).body.data;
        expect(seen.accounts.every((a) => a.name.startsWith('Business'))).toBe(true);
        expect(seen.received).toEqual([{ currency: 'USD', amount: '1800.00' }]);
        expect(seen.team).toEqual({ salespeople: 0, businesses: 0, interested: 0, joined: 0 });
    });

    test('shows what is still owed and what came in, leaving out cancelled plans', async () => {
        const dirhams = await plan({ name: 'Dirham', currency: 'AED', price: '500' });
        const owing = await business();
        const dropped = await business();
        const sub = (await subscribe(owing.id, dirhams.id)).body.data;
        const other = (await subscribe(dropped.id, dirhams.id)).body.data;
        await operator().post(`/platform/accounts/${owing.id}/subscriptions/${sub.id}/payments`,
            { amount: '120.25', receivedOn: '2026-01-05', reference: 'AED-1' });
        await operator().post(`/platform/accounts/${dropped.id}/subscriptions/${other.id}/cancel`, { reason: 'Changed their mind' });

        const seen = (await operator().get('/platform/overview')).body.data;
        expect(seen.outstanding.filter((o) => o.currency === 'AED')).toEqual([
            expect.objectContaining({ workspaceId: owing.id, planName: 'Dirham', due: '379.75' }),
        ]);
        expect(seen.outstandingTotals).toContainEqual({ currency: 'AED', amount: '379.75' });
        expect(seen.payments).toContainEqual(expect.objectContaining({ workspaceId: owing.id, amount: '120.25', reference: 'AED-1' }));
    });

    test('counts agent minutes day by day for the last thirty days', async () => {
        const { id } = await business();
        await call(id, { source: 'provider', at: '2026-12-08T23:50:00+05:30', seconds: 61 });
        await call(id, { source: 'provider', at: '2026-12-09T00:10:00+05:30', seconds: 30 });
        await call(id, { source: 'manual', at: '2026-12-09T09:00:00+05:30', seconds: 900 });
        const { daily } = await subscriptions.overview(now);
        expect(daily).toHaveLength(30);
        expect(daily.slice(-2)).toEqual([{ day: '2026-12-08', minutes: 2 }, { day: '2026-12-09', minutes: 1 }]);
        expect(daily[0]).toEqual({ day: '2026-11-10', minutes: 0 });
    });
});
