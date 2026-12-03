'use strict';
const crypto = require('node:crypto');
const { token } = require('./auth');

process.env.FAL_KEY = 'test-fal-key';
process.env.RAZORPAY_KEY_ID = 'rzp_test_x';
process.env.RAZORPAY_KEY_SECRET = 'rzp_secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_rzp';
process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_GENERATE_PER_MIN = '1000';

const request = require('supertest');
const { db, resetSchema, openForCustomers } = require('./helpers');
const app = require('../index');
const billing = require('../billing/service');
const processor = require('../service/processor');
const settings = require('../service/settings');
const retention = require('../service/retention');

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const realFetch = global.fetch;
const world = { duringDownload: null };
const png = () => {
    const b = Buffer.alloc(64);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
    b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(640, 16); b.writeUInt32BE(480, 20);
    return b;
};

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
    global.fetch = async (input, init = {}) => {
        const url = new URL(String(input));
        if (url.hostname === 'queue.fal.run') {
            if (init.method === 'PUT') return json(200, {});
            if (init.method === 'POST') {
                const id = crypto.randomUUID();
                const base = `https://queue.fal.run/a/b/requests/${id}`;
                return json(200, { request_id: id, status_url: `${base}/status`, response_url: base, cancel_url: `${base}/cancel` });
            }
            if (url.pathname.endsWith('/status')) return json(200, { status: 'COMPLETED' });
            return json(200, { images: [{ url: 'https://v3.fal.media/files/o.png' }] });
        }
        if (url.hostname === 'v3.fal.media') {
            if (world.duringDownload) await world.duringDownload();
            return new Response(png(), { status: 200 });
        }
        if (url.hostname === 'api.razorpay.com' && url.pathname === '/v1/orders') {
            const b = JSON.parse(init.body);
            return json(200, { id: `order_${crypto.randomUUID().slice(0, 12)}`, amount: b.amount, currency: b.currency });
        }
        return realFetch(input, init);
    };
});
afterAll(async () => {
    global.fetch = realFetch;
    await db.pool.end();
});

const me = async (t) => (await request(app).get('/v1/me').set('Authorization', t).expect(200)).body.data;
const admin = token('hard-admin', { businesses: { ai: 'admin' } });

test('closing sign-ups stops new accounts and leaves existing ones working', async () => {
    const old = token('early');
    await me(old);
    await request(app).patch('/v1/admin/settings').set('Authorization', admin).send({ signup_open: false }).expect(200);
    await me(old);
    const res = await request(app).get('/v1/me').set('Authorization', token('late')).expect(403);
    expect(res.body.error.code).toBe('SIGNUP_CLOSED');
    await request(app).patch('/v1/admin/settings').set('Authorization', admin).send({ signup_open: true }).expect(200);
    settings.invalidate();
});

test('a request by an existing account does not rewrite its row', async () => {
    const t = token('steady');
    const { userId } = await me(t);
    const version = async () => (await db.query('SELECT xmin::text AS v FROM users WHERE id = $1', [userId])).rows[0].v;
    const before = await version();
    await me(t);
    await me(t);
    expect(await version()).toBe(before);
});

test('staff cannot add credits to their own account', async () => {
    const t = token('self-dealer', { businesses: { ai: 'finance' } });
    const { userId } = await me(t);
    await request(app).post(`/v1/admin/users/${userId}/credits`).set('Authorization', t).send({ delta: 500, reason: 'for me', idempotencyKey: 'self-0001' }).expect(403);
    await request(app).post(`/v1/admin/users/${userId}/credits`).set('Authorization', admin).send({ delta: 500, reason: 'agreed', idempotencyKey: 'other-0001' }).expect(200);
});

test('looking at a customer\'s generation is recorded', async () => {
    const t = token('private-person');
    await me(t);
    const job = (await request(app).post('/v1/generations').set('Authorization', t).send({ modelId: 'flux-schnell', params: { prompt: 'x' } }).expect(202)).body.data;
    await request(app).get(`/v1/admin/jobs/${job.id}`).set('Authorization', admin).expect(200);
    const { rows } = await db.query("SELECT 1 FROM audit_logs WHERE action = 'content.view_generation' AND target_id = $1", [job.id]);
    expect(rows).toHaveLength(1);
    await db.query("UPDATE generation_jobs SET status = 'canceled' WHERE id = $1", [job.id]);
});

test('a pack bought before it was edited still delivers what was offered', async () => {
    const t = token('quoted');
    await me(t);
    const { orderId, paymentId } = (await request(app).post('/v1/billing/packs/checkout').set('Authorization', t).send({ pack: 'pack_500' }).expect(201)).body.data;
    await db.query("UPDATE credit_packs SET credits = 5 WHERE code = 'pack_500'");
    await billing.fulfilPackPayment(orderId, { id: 'pay_q', amount: 29900, currency: 'INR' });
    const { rows: [p] } = await db.query('SELECT credits_granted FROM payments WHERE id = $1', [paymentId]);
    expect(p.credits_granted).toBe(500);
    await db.query("UPDATE credit_packs SET credits = 500 WHERE code = 'pack_500'");
});

test('a late subscription event cannot bring a cancelled plan back', async () => {
    const { userId } = await me(token('subber'));
    await db.query("INSERT INTO subscriptions (user_id, plan_code, provider, provider_subscription_id, status) VALUES ($1, 'creator', 'razorpay', 'sub_order', 'active')", [userId]);
    const entity = (status) => ({ payload: { subscription: { entity: { id: 'sub_order', status } } } });
    const now = Math.floor(Date.now() / 1000);
    await billing.handleWebhook('e-cancel', { event: 'subscription.cancelled', created_at: now, ...entity('cancelled') });
    await billing.handleWebhook('e-late', { event: 'subscription.activated', created_at: now - 600, ...entity('active') });
    const { rows: [s] } = await db.query("SELECT status FROM subscriptions WHERE provider_subscription_id = 'sub_order'");
    expect(s.status).toBe('cancelled');
});

test('a result that arrives after cancellation leaves no stored file behind', async () => {
    const t = token('too-late');
    await me(t);
    const job = (await request(app).post('/v1/generations').set('Authorization', t).send({ modelId: 'flux-schnell', params: { prompt: 'x' } }).expect(202)).body.data;
    await db.query("UPDATE generation_jobs SET status = 'canceled' WHERE status IN ('queued','submitted','running') AND id <> $1", [job.id]);
    await processor.runOnce();
    world.duringDownload = () => db.query("UPDATE generation_jobs SET status = 'canceled' WHERE id = $1", [job.id]);
    await db.query('UPDATE generation_jobs SET next_poll_at = now(), locked_until = NULL WHERE id = $1', [job.id]);
    await processor.runOnce();
    world.duringDownload = null;
    expect((await db.query('SELECT 1 FROM generation_outputs WHERE job_id = $1', [job.id])).rows).toHaveLength(0);
    const { rows } = await db.query('SELECT storage_key FROM storage_deletions WHERE storage_key LIKE $1', [`%/${job.id}/%`]);
    expect(rows).toHaveLength(1);
});

test('a stored result records its size and dimensions from the file', async () => {
    const t = token('sized');
    await me(t);
    const job = (await request(app).post('/v1/generations').set('Authorization', t).send({ modelId: 'flux-schnell', params: { prompt: 'x' } }).expect(202)).body.data;
    for (let i = 0; i < 3; i += 1) {
        await db.query('UPDATE generation_jobs SET next_poll_at = now(), locked_until = NULL WHERE id = $1', [job.id]);
        await processor.runOnce();
    }
    const { rows: [o] } = await db.query('SELECT width, height, bytes, content_type FROM generation_outputs WHERE job_id = $1', [job.id]);
    expect(o).toEqual({ width: 640, height: 480, bytes: 64, content_type: 'image/png' });
});

test('old operational records are purged, recent ones and money records are kept', async () => {
    const { userId } = await me(token('retained'));
    await db.query("INSERT INTO notifications (user_id, kind, title, created_at) VALUES ($1, 'x', 'old', now() - interval '400 days'), ($1, 'x', 'new', now())", [userId]);
    const ledger = async () => (await db.query('SELECT COUNT(*)::int AS n FROM credit_ledger')).rows[0].n;
    const before = await ledger();
    expect(await retention.purge()).toBeGreaterThan(0);
    expect((await db.query('SELECT title FROM notifications WHERE user_id = $1 AND kind = $2', [userId, 'x'])).rows).toEqual([{ title: 'new' }]);
    expect(await ledger()).toBe(before);
});

test('database TLS is verified unless switched off by name', () => {
    const load = (env) => {
        let out;
        jest.isolateModules(() => {
            const saved = { ...process.env };
            Object.assign(process.env, env);
            out = require('../config/appConfig').db;
            process.env = saved;
        });
        return out;
    };
    expect(load({ DB_SSL: 'true' })).toMatchObject({ ssl: true, sslInsecure: false });
    expect(load({ DB_SSL: 'true', DB_SSL_INSECURE: 'true' }).sslInsecure).toBe(true);
});

test('signed files can be read by our own pages and by no other site', async () => {
    const request = require('supertest');
    const app = require('../index');
    const storage = require('../service/storage');
    await storage.put('cors-check/a.txt', Buffer.from('hello'), 'text/plain');
    const url = new URL(await storage.signedUrl('cors-check/a.txt')).pathname;
    const ours = await request(app).get(url).set('Origin', 'http://localhost:3113').expect(200);
    expect(ours.headers['access-control-allow-origin']).toBe('http://localhost:3113');
    const theirs = await request(app).get(url).set('Origin', 'https://evil.example').expect(200);
    expect(theirs.headers['access-control-allow-origin']).toBeUndefined();
    await storage.remove('cors-check/a.txt');
});
