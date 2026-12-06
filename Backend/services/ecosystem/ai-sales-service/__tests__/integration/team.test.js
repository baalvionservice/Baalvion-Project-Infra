'use strict';
const request = require('supertest');
const { loopback } = require('../../testing/loopback');
const { createAuthServer } = require('@baalvion/auth-node');
const app = loopback(require('../../app'));
const { pool } = require('../../db');
const { migrate } = require('../../migrate');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId, roles = ['owner']) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        post: (url, body) => request(app).post(`/v1${url}`).set(header).send(body),
        put: (url, body) => request(app).put(`/v1${url}`).set(header).send(body),
        patch: (url, body) => request(app).patch(`/v1${url}`).set(header).send(body),
    };
};
const operator = () => as('op', ['super_admin']);

const join = async (userId, token, name = userId) => as(userId).post('/invitations/accept', { token, name: `Name ${name}` });

async function salesperson(userId, areas = ['Pune']) {
    const invite = (await operator().post('/platform/sales/invitations', { name: `Seller ${userId}`, areas })).body.data;
    expect((await join(userId, invite.token)).status).toBe(201);
    return as(userId);
}

const dentist = (extra = {}) => ({
    businessName: 'Smile Dental', industry: 'dental', contactName: 'Dr Rao', country: 'IN', area: 'Pune', ...extra,
});

let ravi;
let meena;

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
    ravi = await salesperson('ravi');
    meena = await salesperson('meena', ['Dubai']);
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

describe('who is on the sales team', () => {
    test('only platform staff can invite a salesperson', async () => {
        expect((await ravi.post('/platform/sales/invitations', { name: 'Friend', areas: ['Pune'] })).status).toBe(403);
    });

    test('someone outside the team sees nothing of it', async () => {
        const stranger = as('stranger');
        expect((await stranger.get('/sales/customers')).status).toBe(403);
        expect((await stranger.post('/sales/demo', { industry: 'dental' })).status).toBe(403);
        expect((await stranger.get('/me')).body.data).toEqual({ isOperator: false, salesperson: null });
    });

    test('a salesperson link works once', async () => {
        const invite = (await operator().post('/platform/sales/invitations', { name: 'Once', areas: ['Goa'] })).body.data;
        expect((await join('first', invite.token)).status).toBe(201);
        expect((await join('second', invite.token)).status).toBe(404);
        expect((await as('first').get('/me')).body.data.salesperson).toMatchObject({ name: 'Once', areas: ['Goa'] });
    });

    test('removing a salesperson closes their access and their open customer links', async () => {
        const temp = await salesperson('temp');
        const business = (await temp.post('/sales/customers', dentist({ businessName: 'Temp Clinic' }))).body.data;
        const link = (await temp.post(`/sales/customers/${business.id}/invitation`)).body.data;
        expect((await operator().post('/platform/sales/people/temp/remove')).status).toBe(200);
        expect((await temp.get('/sales/customers')).status).toBe(403);
        expect((await join('temp-customer', link.token)).status).toBe(404);
        const all = (await operator().get('/sales/customers')).body.data;
        expect(all.map((c) => c.businessName)).toContain('Temp Clinic');
    });
});

describe('businesses visited', () => {
    test('each salesperson sees their own; platform staff see all', async () => {
        const mine = (await ravi.post('/sales/customers', dentist({ contactPhone: '98765 43210' }))).body.data;
        expect(mine).toMatchObject({ contactPhone: '+919876543210', status: 'visited', salespersonName: 'Seller ravi' });
        expect((await meena.get('/sales/customers')).body.data).toEqual([]);
        expect((await meena.patch(`/sales/customers/${mine.id}`, { notes: 'x' })).status).toBe(404);
        expect((await meena.post(`/sales/customers/${mine.id}/invitation`)).status).toBe(404);
        expect((await operator().get('/sales/customers?area=pune')).body.data.map((c) => c.id)).toContain(mine.id);
    });

    test('one phone number cannot be on the list twice', async () => {
        const res = await meena.post('/sales/customers', dentist({ businessName: 'Same door', contactPhone: '+91 98765 43210' }));
        expect(res.status).toBe(409);
    });

    test('a number outside India needs its country code', async () => {
        const res = await meena.post('/sales/customers', dentist({ country: 'AE', area: 'Dubai', contactPhone: '050 123 4567' }));
        expect(res.status).toBe(400);
        expect(res.body.error.message).toContain('+971');
    });

    test('only platform staff move a business to someone else, and the old link dies', async () => {
        const business = (await ravi.post('/sales/customers', dentist({ businessName: 'Handover Dental' }))).body.data;
        const link = (await ravi.post(`/sales/customers/${business.id}/invitation`)).body.data;
        expect((await ravi.patch(`/sales/customers/${business.id}`, { salespersonId: 'meena' })).status).toBe(403);
        expect((await operator().patch(`/sales/customers/${business.id}`, { salespersonId: 'nobody' })).status).toBe(400);
        expect((await operator().patch(`/sales/customers/${business.id}`, { salespersonId: 'meena' })).status).toBe(200);
        expect((await join('handover-owner', link.token)).status).toBe(404);
        expect((await ravi.get('/sales/customers')).body.data.map((c) => c.id)).not.toContain(business.id);
    });
});

describe('a business joins', () => {
    test('the customer becomes owner of a new account that the salesperson cannot open', async () => {
        const business = (await meena.post('/sales/customers', dentist({ businessName: 'Gulf Dental', country: 'AE', area: 'Dubai' }))).body.data;
        const first = (await meena.post(`/sales/customers/${business.id}/invitation`)).body.data;
        const second = (await meena.post(`/sales/customers/${business.id}/invitation`)).body.data;
        expect((await join('gulf-owner', first.token)).status).toBe(404);

        const seen = await as('gulf-owner').post('/invitations/preview', { token: second.token });
        expect(seen.body.data).toMatchObject({ kind: 'customer', businessName: 'Gulf Dental', role: 'owner' });
        expect((await join('meena', second.token)).status).toBe(409);

        const accepted = (await join('gulf-owner', second.token)).body.data;
        const accounts = (await as('gulf-owner').get('/workspaces')).body.data;
        expect(accounts).toEqual([expect.objectContaining({
            id: accepted.workspaceId, name: 'Gulf Dental', role: 'owner', timezone: 'Asia/Dubai', defaultCallingCode: '971', isDemo: false,
        })]);
        expect((await meena.get(`/workspaces/${accepted.workspaceId}/leads`)).status).toBe(404);

        const sector = (await operator().get(`/platform/activity/${accepted.workspaceId}`)).body.data.industry;
        expect(sector).toBe('dental');

        const listed = (await meena.get('/sales/customers?status=joined')).body.data;
        expect(listed.map((c) => c.id)).toContain(business.id);
        expect((await meena.post(`/sales/customers/${business.id}/invitation`)).status).toBe(409);
        expect((await meena.patch(`/sales/customers/${business.id}`, { status: 'visited' })).status).toBe(409);
    });

    test('an expired link does nothing', async () => {
        const business = (await ravi.post('/sales/customers', dentist({ businessName: 'Late Dental' }))).body.data;
        const link = (await ravi.post(`/sales/customers/${business.id}/invitation`)).body.data;
        await pool.query(`UPDATE ${SCHEMA}.invitations SET expires_at = now() - interval '1 minute' WHERE customer_id = $1`, [business.id]);
        expect((await join('late-owner', link.token)).status).toBe(404);
    });

    test('the stored link cannot be read back from the database', async () => {
        const invite = (await operator().post('/platform/sales/invitations', { name: 'Hidden', areas: ['Goa'] })).body.data;
        const { rows } = await pool.query(`SELECT token_hash FROM ${SCHEMA}.invitations WHERE id = $1`, [invite.id]);
        expect(rows[0].token_hash).not.toContain(invite.token);
    });
});

describe('information prepared during a visit', () => {
    const fees = { title: 'Fees', format: 'text', content: '# Fees\n\nA check-up costs 500 rupees.' };
    let business;
    let url;

    beforeAll(async () => {
        business = (await ravi.post('/sales/customers', dentist({ businessName: 'Prepared Dental', contactPhone: '98111 22233' }))).body.data;
        url = `/sales/customers/${business.id}/documents`;
    });

    test('only the salesperson handling the business can read or change it', async () => {
        const made = (await ravi.post(url, fees)).body.data;
        expect(made).toMatchObject({ title: 'Fees', revision: 1 });
        expect((await meena.get(url)).status).toBe(404);
        expect((await meena.get(`${url}/${made.id}`)).status).toBe(404);
        expect((await as('stranger').get(url)).status).toBe(403);
        expect((await ravi.put(`${url}/${made.id}`, { ...fees, revision: 7 })).status).toBe(409);
        expect((await ravi.put(`${url}/${made.id}`, { ...fees, title: 'Our fees', revision: 1 })).body.data.revision).toBe(2);
        const spare = (await ravi.post(url, { ...fees, title: 'Spare' })).body.data;
        expect((await ravi.post(`${url}/${spare.id}/remove`)).status).toBe(200);
        expect((await ravi.get(url)).body.data.map((d) => d.title)).toEqual(['Our fees']);
        expect((await ravi.post(url, { title: 'Empty', format: 'table', content: 'Treatment,Fee' })).status).toBe(400);
    });

    test('it moves to the business when it joins, switched off until the business has read it', async () => {
        const link = (await ravi.post(`/sales/customers/${business.id}/invitation`)).body.data;
        const { workspaceId } = (await join('prepared-owner', link.token)).body.data;
        const owner = as('prepared-owner');
        const library = (await owner.get(`/workspaces/${workspaceId}/knowledge`)).body.data;
        expect(library.documents).toEqual([expect.objectContaining({ title: 'Our fees', inUse: false, toCheck: true })]);
        expect((await owner.get(`/workspaces/${workspaceId}/knowledge/search?q=check-up`)).body.data.passages).toEqual([]);
        expect((await owner.get(`/workspaces/${workspaceId}/attention`)).body.data.toCheck).toBe(1);

        const [{ id }] = library.documents;
        expect((await owner.post(`/workspaces/${workspaceId}/knowledge/${id}/use`, { inUse: true })).body.data.toCheck).toBe(false);
        expect((await owner.get(`/workspaces/${workspaceId}/knowledge/search?q=check-up`)).body.data.passages).toHaveLength(1);

        expect((await ravi.get(url)).body.data).toEqual([]);
        expect((await ravi.post(url, fees)).status).toBe(409);
        expect((await ravi.get(`/workspaces/${workspaceId}/knowledge`)).status).toBe(404);
    });
});

describe('an owner invites their staff', () => {
    let owner;
    let workspaceId;

    beforeAll(async () => {
        owner = as('boss');
        workspaceId = (await operator().post('/workspaces', { name: 'Clinic', ownerUserId: 'boss' })).body.data.id;
    });

    test('the new person gets the chosen role and is listed by name', async () => {
        const link = (await owner.post(`/workspaces/${workspaceId}/invitations`, { role: 'sales' })).body.data;
        expect((await join('desk', link.token, 'Desk')).status).toBe(201);
        const members = (await owner.get(`/workspaces/${workspaceId}/members`)).body.data;
        expect(members).toContainEqual(expect.objectContaining({ userId: 'desk', role: 'sales', name: 'Name Desk' }));
        expect((await as('desk').post(`/workspaces/${workspaceId}/invitations`, { role: 'owner' })).status).toBe(403);
    });

    test('an invitation cannot change the role of someone already inside', async () => {
        const link = (await owner.post(`/workspaces/${workspaceId}/invitations`, { role: 'owner' })).body.data;
        expect((await join('desk', link.token)).status).toBe(409);
    });

    test('a cancelled link does nothing', async () => {
        const link = (await owner.post(`/workspaces/${workspaceId}/invitations`, { role: 'manager' })).body.data;
        expect((await owner.post(`/workspaces/${workspaceId}/invitations/${link.id}/revoke`)).status).toBe(200);
        expect((await join('nobody', link.token)).status).toBe(404);
    });

    test('a link from someone who is no longer an owner does nothing', async () => {
        await owner.put(`/workspaces/${workspaceId}/members`, { userId: 'partner', role: 'owner' });
        const link = (await as('partner').post(`/workspaces/${workspaceId}/invitations`, { role: 'manager' })).body.data;
        await owner.put(`/workspaces/${workspaceId}/members`, { userId: 'partner', role: 'sales' });
        expect((await join('guest', link.token)).status).toBe(404);
    });
});

describe('demo accounts', () => {
    test('has a published assistant and sample contacts, and can contact nobody', async () => {
        const made = (await ravi.post('/sales/demo', { industry: 'dental' })).body.data;
        expect(made.created).toBe(true);
        const base = `/workspaces/${made.workspaceId}`;
        expect((await ravi.get('/workspaces')).body.data).toContainEqual(expect.objectContaining({ name: 'Demo: Dentist', isDemo: true }));
        expect((await ravi.get(`${base}/agents`)).body.data).toEqual([expect.objectContaining({ name: 'Lakshmi', status: 'published' })]);
        const leads = (await ravi.get(`${base}/leads`)).body.data.items;
        expect(leads).toHaveLength(3);
        expect(leads.every((l) => !l.phone && l.email.endsWith('@example.com'))).toBe(true);
        expect((await ravi.get(`${base}/voice`)).body.data.ready).toBe(false);

        const again = (await ravi.post('/sales/demo', { industry: 'dental' })).body.data;
        expect(again).toEqual({ workspaceId: made.workspaceId, created: false });
    });

    test.each(['healthcare', 'real_estate', 'other'])('can be made for %s', async (industry) => {
        const res = await ravi.post('/sales/demo', { industry });
        expect(res.status).toBe(201);
    });

    test.each(['automotive', 'education', 'ecommerce'])('is not offered yet for %s', async (industry) => {
        expect((await ravi.post('/sales/demo', { industry })).status).toBe(400);
        expect((await ravi.post('/sales/customers', dentist({ businessName: `Locked ${industry}`, industry }))).status).toBe(400);
    });

    test('for a developer shows invented homes the assistant may talk about', async () => {
        const { workspaceId } = (await ravi.post('/sales/demo', { industry: 'real_estate' })).body.data;
        const homes = (await ravi.get(`/workspaces/${workspaceId}/property/homes`)).body.data;
        expect(homes).toHaveLength(5);
        expect(homes.every((h) => h.approvedAt && h.projectName.includes('(invented)'))).toBe(true);
    });
});

describe('going back to a business', () => {
    const at = '2026-12-10T10:30:00+05:30';

    test('a visit can be planned, moved and cleared, and other changes keep it', async () => {
        const made = (await ravi.post('/sales/customers', dentist({ businessName: 'Return Clinic', nextVisitAt: at }))).body.data;
        expect(made.nextVisitAt).toBe('2026-12-10T05:00:00.000Z');
        const url = `/sales/customers/${made.id}`;
        expect((await ravi.patch(url, { notes: 'Bring the price sheet' })).body.data.nextVisitAt).toBe('2026-12-10T05:00:00.000Z');
        expect((await ravi.patch(url, { nextVisitAt: null })).body.data.nextVisitAt).toBeNull();
        expect((await ravi.patch(url, { nextVisitAt: 'tomorrow' })).status).toBe(400);
        expect((await meena.patch(url, { nextVisitAt: at })).status).toBe(404);
    });

    test('an unused link that ran out is reported until a new one is made', async () => {
        const made = (await ravi.post('/sales/customers', dentist({ businessName: 'Slow Clinic' }))).body.data;
        await ravi.post(`/sales/customers/${made.id}/invitation`);
        const find = async () => (await ravi.get('/sales/customers')).body.data.find((c) => c.id === made.id);
        expect(await find()).toMatchObject({ linkLapsedAt: null, joinedAt: null });
        await pool.query(`UPDATE ${SCHEMA}.invitations SET expires_at = now() - interval '1 hour' WHERE customer_id = $1`, [made.id]);
        expect(await find()).toMatchObject({ invitationExpiresAt: null, linkLapsedAt: expect.any(String) });
        const link = (await ravi.post(`/sales/customers/${made.id}/invitation`)).body.data;
        expect(await find()).toMatchObject({ linkLapsedAt: null, invitationExpiresAt: expect.any(String) });
        await join('slow-owner', link.token);
        expect(await find()).toMatchObject({ status: 'joined', joinedAt: expect.any(String) });
    });
});
