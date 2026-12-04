'use strict';
const request = require('supertest');
const { createAuthServer } = require('@baalvion/auth-node');
const { loopback } = require('../../testing/loopback');
const app = loopback(require('../../app'));
const { pool, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');
const agents = require('../../service/agents');
const calls = require('../../service/calls');
const messages = require('../../service/messages');
const actions = require('../../service/agentActions');
const alerts = require('../../service/alerts');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles: ['owner'] })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        put: (url, body) => request(app).put(`/v1${url}`).set(header).send(body),
    };
};

const start = new Date('2026-12-09T09:00:00+05:30');
const after = (minutes) => new Date(start.getTime() + minutes * 60_000);
const MAIL_ENV = ['ALERT_EMAILS_ENABLED', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'SALES_SITE_URL'];
const switchOn = () => Object.assign(process.env, {
    ALERT_EMAILS_ENABLED: 'true', AWS_ACCESS_KEY_ID: 'test', AWS_SECRET_ACCESS_KEY: 'test', SALES_SITE_URL: 'https://sales.example.test/',
});

let counter = 0;
let outbox;
const sender = (answer = () => ({ status: 'sent' })) => async (mail) => {
    outbox.push(mail);
    return answer(mail);
};
const quiet = { error: () => {} };
const round = (at, send = sender()) => alerts.tick(at, { send, log: quiet });

async function clinic({ name = 'Rao <Dental> Clinic', emails = ['doctor@example.test'], isDemo = false } = {}) {
    const owner = `owner${(counter += 1)}`;
    const made = await workspaces.create(owner, { name, ownerUserId: owner, isDemo });
    const ws = await workspaces.membership(made.id, owner);
    const draft = await agents.create(ws, owner, { template: 'clinic', name: 'Lakshmi' });
    const saved = await agents.save(ws, owner, draft.id, {
        revision: draft.revision, name: draft.name, config: { ...draft.config, businessInfo: 'Invented.', afterHoursMessage: 'Closed.' },
    });
    const agent = await agents.publish(ws, owner, saved.id, { revision: saved.revision });
    if (emails.length) await alerts.save(ws, owner, emails);
    return { ws, owner, agent };
}

async function leave({ ws, agent }, { urgent = true, at = start } = {}) {
    counter += 1;
    const call = await calls.registerInbound(ws, { agentId: agent.id, provider: 'exotel', providerCallId: `in-${counter}`, phone: `+91987100${1000 + counter}` }, at);
    return actions.run(ws, call.id, { id: `t${counter}`, name: 'take_message', parameters: { message: 'Severe tooth pain', name: 'Asha Test', urgent } }, at);
}

const waiting = async (ws) => (await messages.list(ws)).open;

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
});

beforeEach(async () => {
    switchOn();
    outbox = [];
    // Alerts left by an earlier test would otherwise go out during a later one.
    await pool.query(`TRUNCATE ${SCHEMA}.message_alerts`);
});

afterAll(async () => {
    MAIL_ENV.forEach((name) => delete process.env[name]);
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

describe('who gets the emails', () => {
    test('only the owner sets them, and sales colleagues do not see the addresses', async () => {
        const { ws, owner } = await clinic({ emails: [] });
        await workspaces.setMember(ws.id, owner, { userId: 'helper', role: 'sales' });
        const url = `/workspaces/${ws.id}/alerts`;

        expect((await as('helper').put(url, { emails: ['me@example.test'] })).status).toBe(403);
        expect((await as('stranger').get(url)).status).toBe(404);
        expect((await as(owner).put(url, { emails: ['not-an-address'] })).status).toBe(400);
        expect((await as(owner).put(url, { emails: ['a@x.test', 'b@x.test', 'c@x.test', 'd@x.test'] })).status).toBe(400);

        const saved = await as(owner).put(url, { emails: [' Doctor@Example.test ', 'doctor@example.test'] });
        expect(saved.body.data).toMatchObject({ sending: true, count: 1, emails: ['doctor@example.test'] });
        expect((await as('helper').get(url)).body.data).toMatchObject({ count: 1, emails: [] });
    });

    test('says so while sending is switched off, and promises the caller nothing', async () => {
        const business = await clinic();
        delete process.env.ALERT_EMAILS_ENABLED;
        expect(await alerts.settings(business.ws)).toMatchObject({ sending: false, count: 1 });
        expect((await leave(business)).text).toContain('Nobody is alerted');
        switchOn();
        delete process.env.AWS_ACCESS_KEY_ID;
        expect(await alerts.settings(business.ws)).toMatchObject({ sending: false });
        switchOn();
        await round(after(60));
        expect(outbox).toEqual([]);
    });
});

describe('sending', () => {
    test('emails each address about an urgent message without anything about the caller', async () => {
        const business = await clinic({ emails: ['doctor@example.test', 'desk@example.test'] });
        expect((await leave(business)).text).toContain('email alert to the staff is being sent');
        await round(after(0));

        expect(outbox.map((m) => m.to)).toEqual(['doctor@example.test', 'desk@example.test']);
        const [mail] = outbox;
        expect(mail.subject).toBe('An urgent message is waiting – Rao <Dental> Clinic');
        expect(mail.text).toContain(`https://sales.example.test/w/${business.ws.id}/messages`);
        expect(mail.html).toContain('Rao &#60;Dental&#62; Clinic');
        expect(`${mail.subject} ${mail.text} ${mail.html}`).not.toMatch(/Asha|tooth|\+9198/);
        expect((await waiting(business.ws))[0].alert).toBe('sent');
        await round(after(1));
        expect(outbox).toHaveLength(2);
    });

    test('stays quiet for ordinary messages, sample accounts and businesses without an address', async () => {
        await leave(await clinic(), { urgent: false });
        await leave(await clinic({ isDemo: true }));
        await leave(await clinic({ emails: [] }));
        await round(after(60));
        expect(outbox).toEqual([]);
    });

    test('reminds once after half an hour, unless the message was dealt with', async () => {
        const ignored = await clinic({ name: 'Ignored' });
        const answered = await clinic({ name: 'Answered' });
        await leave(ignored);
        await leave(answered);
        await round(after(0));
        const [message] = await waiting(answered.ws);
        await messages.setDone(answered.ws, answered.owner, message.id, true);
        outbox = [];

        await round(after(29));
        expect(outbox).toEqual([]);
        await round(after(30));
        await round(after(90));
        expect(outbox.map((m) => m.subject)).toEqual(['An urgent message is waiting – Ignored']);
    });

    test('covers a burst with one email and keeps emails ten minutes apart', async () => {
        const business = await clinic();
        await leave(business);
        await leave(business);
        await round(after(0));
        expect(outbox.map((m) => m.subject)).toEqual([expect.stringContaining('2 urgent messages are waiting')]);

        await leave(business, { at: after(2) });
        await round(after(2));
        await round(after(9));
        expect(outbox).toHaveLength(1);
        await round(after(10));
        expect(outbox).toHaveLength(2);
    });

    test('tries again after a passing fault, then admits defeat', async () => {
        const business = await clinic();
        await leave(business);
        const down = sender(() => { throw new Error('throttled'); });
        for (const minute of [0, 2, 6, 14]) await round(after(minute), down);
        expect(outbox).toHaveLength(4);
        expect((await waiting(business.ws))[0].alert).toBe('failed');
    });

    test('never counts a skipped or refused email as sent', async () => {
        const business = await clinic();
        await leave(business);
        await round(after(0), sender(() => ({ status: 'skipped' })));
        expect((await waiting(business.ws))[0].alert).toBe('failed');
    });

    test('counts it as sent when at least one address got it', async () => {
        const business = await clinic({ emails: ['bad@example.test', 'good@example.test'] });
        await leave(business);
        await round(after(0), sender((mail) => ({ status: mail.to.startsWith('bad') ? 'failed' : 'sent' })));
        expect((await waiting(business.ws))[0].alert).toBe('sent');
    });

    test('takes over an alert whose sender stopped half way, and drops stale ones', async () => {
        const business = await clinic();
        await leave(business);
        await inWorkspace(business.ws.id, (client) => client.query(
            `UPDATE message_alerts SET status = 'sending', attempts = 1, due_at = $1 WHERE kind = 'first'`, [after(5)],
        ));
        await round(after(4));
        expect(outbox).toEqual([]);
        await round(after(5));
        expect(outbox).toHaveLength(1);

        outbox = [];
        await round(after(60 * 25));
        expect(outbox).toEqual([]);
        expect((await waiting(business.ws))[0].alert).toBe('sent');
    });
});
