'use strict';
/** Each test is a way a stranger could misuse the service. */
const request = require('supertest');
const crypto = require('node:crypto');
const app = require('../../app');
const config = require('../../config/appConfig');
const { pool, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const publicChecks = require('../../service/publicChecks');
const workspaces = require('../../service/workspaces');
const leads = require('../../service/leads');

let alpha, form;
beforeAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await migrate({ log: () => {} });
    alpha = await workspaces.create('Alpha', { userId: '10', email: 'a@example.com' });
    form = await inWorkspace(alpha, () => leads.settings());
});
afterAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await pool.end();
});
beforeEach(async () => {
    await pool.query('DELETE FROM public_checks');
    await pool.query('DELETE FROM leads');
    await pool.query("DO $$ BEGIN IF to_regclass('public_attempts') IS NOT NULL THEN DELETE FROM public_attempts; END IF; END $$");
    config.publicCheck.perVisitor = 3;
    config.publicCheck.reuseSeconds = 600;
});

const good = { engine: async (url) => ({ url, title: 't', findings: [], access: null, words: 1, schemaTypes: [] }) };
const broken = { engine: async () => { throw new Error('unreachable'); } };
const ran = async (jobs) => (await Promise.allSettled(jobs)).filter((r) => r.status === 'fulfilled').length;

test('checks that fail still count against the visitor', async () => {
    let calls = 0;
    const counting = { engine: async () => { calls += 1; throw new Error('unreachable'); } };
    for (let i = 0; i < 8; i += 1) await publicChecks.create({ url: `x${i}.example.com` }, '198.51.100.1', counting).catch(() => {});
    expect(calls).toBe(3);
    await publicChecks.create({ url: 'ok.example.com' }, '198.51.100.2', good);
    await expect(publicChecks.create({ url: 'y.example.com' }, '198.51.100.2', broken)).rejects.toMatchObject({ code: 'CHECK_FAILED' });
});

test('asking many times at once does not get round the daily number', async () => {
    let calls = 0;
    const slow = { engine: async (url) => { calls += 1; await new Promise((r) => setTimeout(r, 100)); return good.engine(url); } };
    await ran(Array.from({ length: 4 }, (_, i) => publicChecks.create({ url: `p${i}.example.com` }, '198.51.100.3', slow)));
    for (let i = 0; i < 6; i += 1) await publicChecks.create({ url: `q${i}.example.com` }, '198.51.100.3', slow).catch(() => {});
    expect(calls).toBeLessThanOrEqual(3);
});

test('one visitor cannot fill a business with made-up enquiries', async () => {
    const input = (i) => ({ url: 'same.example.com', widgetKey: form.widgetKey, email: `fake${i}@example.com`, consent: true });
    for (let i = 0; i < 12; i += 1) await publicChecks.create(input(i), '198.51.100.4', good).catch(() => {});
    expect((await inWorkspace(alpha, () => leads.list())).length).toBeLessThanOrEqual(3);
});

test('one busy account cannot use up everyone else’s requests', async () => {
    const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const token = (sub) => {
        const now = Math.floor(Date.now() / 1000);
        const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ sub, email: `${sub}@example.com`, roles: [], org_id: 'o', sid: 's', jti: crypto.randomUUID(), iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 600 })}`;
        return `${unsigned}.${crypto.createSign('RSA-SHA256').update(unsigned).sign(process.env.JWT_PRIVATE_KEY, 'base64url')}`;
    };
    config.requestsPerMinute = 5;
    // Both arrive from the same address, as they do behind the gateway.
    const call = (sub) => request(app).get('/v1/me').set('Authorization', `Bearer ${token(sub)}`);
    let last;
    for (let i = 0; i < 8; i += 1) last = await call('noisy');
    expect(last.status).toBe(429);
    expect((await call('quiet')).status).toBe(200);
});
