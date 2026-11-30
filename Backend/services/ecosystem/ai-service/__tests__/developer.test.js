'use strict';
// Key permissions and limits, the workspace API, and both client libraries talking to this service
// over a real port.
const { token } = require('./auth');

process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_UPLOAD_PER_MIN = '1000';
process.env.RATE_LIMIT_GENERATE_PER_MIN = '1000';
process.env.OPENAI_API_KEY = 'key-openai';

const { execFile } = require('node:child_process');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const request = require('supertest');
const { db, resetSchema, openForCustomers, store, providers } = require('./helpers');
const app = require('../index');
const wallet = require('../service/wallet');

const OWNER = token('dev-owner');
const OTHER = token('dev-other');
const SDK = path.join(__dirname, '../../../../../Frontend/ai.baalvion.com/public/sdk');
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 2, 0, 0, 0, 2, 0, 8, 2, 0, 0, 0]), Buffer.alloc(64)]);

let server;
let base;
let userId;
let ws;

const web = (t) => ({
    get: (url) => request(app).get(`/v1${url}`).set('Authorization', t),
    post: (url, body) => request(app).post(`/v1${url}`).set('Authorization', t).send(body),
    patch: (url, body) => request(app).patch(`/v1${url}`).set('Authorization', t).send(body),
});
const makeKey = async (t, extra = {}) => (await web(t).post('/developer/keys', { name: 'k', ...extra }).expect(201)).body.data;
const api = (key) => ({
    get: (url) => request(app).get(`/api/v1${url}`).set('Authorization', `Bearer ${key.key}`),
    post: (url, body) => request(app).post(`/api/v1${url}`).set('Authorization', `Bearer ${key.key}`).send(body),
    delete: (url) => request(app).delete(`/api/v1${url}`).set('Authorization', `Bearer ${key.key}`),
});

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
    await db.query("UPDATE models SET enabled = true WHERE id = 'gpt-luna'");
    store.invalidate();
    providers.invalidate();
    userId = (await web(OWNER).get('/me').expect(200)).body.data.userId;
    await web(OTHER).get('/me').expect(200);
    await db.tx((c) => wallet.grant(c, { userId, credits: 1000, source: 'promotional', originRef: 'test:dev', reason: 'test' }));
    ws = (await web(OWNER).get('/workspaces/personal').expect(200)).body.data.id;
    await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
    base = `http://127.0.0.1:${server.address().port}/api/v1`;
});
afterAll(async () => { server.close(); await db.pool.end(); });

describe('key permissions', () => {
    test('a new key can only generate; each other area needs its own permission', async () => {
        const key = await makeKey(OWNER);
        expect(key.scopes).toEqual(['generate']);
        await api(key).get('/models').expect(200);
        const r = await api(key).get('/workspaces').expect(403);
        expect(r.body.error.code).toBe('KEY_SCOPE');
        await api(key).get(`/workspaces/${ws}/posts`).expect(403);
        await api(key).get(`/workspaces/${ws}/workflows`).expect(403);
    });

    test('content without publish can draft but not schedule', async () => {
        const key = await makeKey(OWNER, { scopes: ['content'] });
        await api(key).get('/models').expect(403);
        const post = (await api(key).post(`/workspaces/${ws}/posts`, { title: 'From the API', body: 'hi', targets: [{ platform: 'linkedin' }] }).expect(201)).body.data;
        await api(key).post(`/workspaces/${ws}/posts/${post.id}/schedule`, { at: new Date(Date.now() + 3600_000).toISOString() }).expect(403);
        const publisher = await makeKey(OWNER, { scopes: ['content', 'publish'] });
        const scheduled = (await api(publisher).post(`/workspaces/${ws}/posts/${post.id}/schedule`, { at: new Date(Date.now() + 3600_000).toISOString() }).expect(200)).body.data;
        expect(scheduled.status).toBe('scheduled');
        expect((await api(key).get(`/workspaces/${ws}/posts?status=scheduled`).expect(200)).body.data.map((p) => p.id)).toContain(post.id);
    });

    test('running a workflow that schedules posts needs publish too', async () => {
        const f = (await web(OWNER).post(`/workspaces/${ws}/workflows`, {
            name: 'send', definition: { steps: [{ key: 'd', type: 'create_post', config: { title: 'x', platforms: ['linkedin'] } }, { key: 's', type: 'publish_post', config: { post: 'steps.d', delayMinutes: 5 } }] },
        }).expect(201)).body.data;
        await api(await makeKey(OWNER, { scopes: ['workflows'] })).post(`/workspaces/${ws}/workflows/${f.id}/runs`, {}).expect(403);
        const ok = (await api(await makeKey(OWNER, { scopes: ['workflows', 'publish'] })).post(`/workspaces/${ws}/workflows/${f.id}/runs`, {}).expect(202)).body.data;
        expect(ok.status).toBe('running');
    });

    test("another person's key cannot reach the workspace, whatever it may do", async () => {
        const key = await makeKey(OTHER, { scopes: ['generate', 'content', 'publish', 'workflows'] });
        for (const url of [`/workspaces/${ws}`, `/workspaces/${ws}/posts`, `/workspaces/${ws}/files`, `/workspaces/${ws}/members`, `/workspaces/${ws}/workflows`, `/workspaces/${ws}/analytics`]) {
            await api(key).get(url).expect(404);
        }
        expect((await api(key).get('/workspaces').expect(200)).body.data.map((w) => w.id)).not.toContain(ws);
    });

    test('permissions can be changed later, but not by someone else', async () => {
        const key = await makeKey(OWNER);
        await web(OTHER).patch(`/developer/keys/${key.id}`, { scopes: ['content'] }).expect(404);
        await web(OWNER).patch(`/developer/keys/${key.id}`, { scopes: ['everything'] }).expect(400);
        await web(OWNER).patch(`/developer/keys/${key.id}`, { scopes: ['generate', 'content'] }).expect(200);
        await api(key).get('/workspaces').expect(200);
    });
});

describe('monthly spending limit', () => {
    const write = (key) => api(key).post(`/workspaces/${ws}/copy`, { action: 'caption', brief: 'coffee', model: 'gpt-luna' });

    test('a key stops at its limit, counting work still running, and other keys carry on', async () => {
        const probe = await makeKey(OWNER, { scopes: ['generate'] });
        const cost = (await write(probe).expect(202)).body.data.credits;
        const limited = await makeKey(OWNER, { scopes: ['generate'], monthlyCreditLimit: cost * 2 });
        await write(limited).expect(202);
        await write(limited).expect(202);
        const r = await write(limited).expect(402);
        expect(r.body.error.code).toBe('KEY_LIMIT_REACHED');
        await write(probe).expect(202);
        const listed = (await web(OWNER).get('/developer/keys').expect(200)).body.data.find((k) => k.id === limited.id);
        expect(listed).toMatchObject({ monthlyCreditLimit: cost * 2, usedThisMonth: cost * 2 });
    });

    test('parallel requests cannot both slip under the limit', async () => {
        // Room under the limit of running jobs per person, so only the key limit decides.
        await db.query("UPDATE generation_jobs SET status = 'failed' WHERE status = 'queued'");
        const probe = await makeKey(OWNER, { scopes: ['generate'] });
        const cost = (await write(probe).expect(202)).body.data.credits;
        const limited = await makeKey(OWNER, { scopes: ['generate'], monthlyCreditLimit: cost });
        const results = await Promise.all([write(limited), write(limited), write(limited)]);
        expect(results.filter((x) => x.status === 202)).toHaveLength(1);
    });
});

describe('client libraries', () => {
    let key;
    beforeAll(async () => {
        await db.query('UPDATE api_keys SET revoked_at = now()');
        await db.query("UPDATE generation_jobs SET status = 'failed' WHERE status = 'queued'");
        key = await makeKey(OWNER, { scopes: ['generate', 'content', 'publish', 'workflows'] });
    });

    test('JavaScript: the whole round against the running service', async () => {
        // Run by plain node, as a customer would run it.
        const script = `
import crypto from 'node:crypto';
const { Baalvion, BaalvionError, verifyWebhook } = await import(${JSON.stringify(pathToFileURL(path.join(SDK, 'baalvion.mjs')).href)});
const ai = new Baalvion(${JSON.stringify(key.key)}, { baseUrl: ${JSON.stringify(base)} });
const ws = ${JSON.stringify(ws)};
const png = Buffer.from(${JSON.stringify(png.toString('base64'))}, 'base64');
const out = {};
out.models = (await ai.models.list()).length > 0;
out.credits = (await ai.credits()).available > 0;
out.ws = (await ai.workspaces.list()).some((w) => w.id === ws);
const file = await ai.workspaces.uploadFile(ws, png, { filename: 'sdk.png' });
const post = await ai.posts.create(ws, { title: 'SDK', body: 'hello', mediaIds: [file.id], targets: [{ platform: 'linkedin' }] });
out.scheduled = (await ai.posts.schedule(ws, post.id, new Date(Date.now() + 3600000))).status;
out.back = (await ai.posts.unschedule(ws, post.id)).status;
const upload = await ai.uploads.create(png, { filename: 'u.png', expiresInSeconds: 600 });
await ai.uploads.delete(upload.id);
out.gone = await ai.uploads.get(upload.id).then(() => null, (e) => [e.status, e.code]);
const ask = { action: 'caption', brief: 'coffee', model: 'gpt-luna' };
const job = await ai.writing.create(ws, ask, { idempotencyKey: 'same-key' });
out.sameJob = (await ai.writing.create(ws, ask, { idempotencyKey: 'same-key' })).id === job.id;
out.badKey = await new Baalvion('bv_live_'.padEnd(50, 'x'), { baseUrl: ${JSON.stringify(base)} }).credits().then(() => false, (e) => e instanceof BaalvionError);
const body = '{"event":"generation.succeeded"}';
const t = Math.floor(Date.now() / 1000);
const sig = 't=' + t + ',v1=' + crypto.createHmac('sha256', 'whsec_x').update(t + '.' + body).digest('hex');
out.hook = [await verifyWebhook(body, sig, 'whsec_x'), await verifyWebhook(body + ' ', sig, 'whsec_x'), await verifyWebhook(body, sig, 'other')];
console.log(JSON.stringify(out));
`;
        const stdout = await new Promise((resolve, reject) => {
            execFile(process.execPath, ['--input-type=module', '-e', script], { timeout: 30_000 }, (err, out, errOut) => (err ? reject(new Error(errOut || err.message)) : resolve(out)));
        });
        expect(JSON.parse(stdout)).toEqual({ models: true, credits: true, ws: true, scheduled: 'scheduled', back: 'draft', gone: [404, 'NOT_FOUND'], sameJob: true, badKey: true, hook: [true, false, false] });
    });

    test('Python: the same service, with the standard library only', async () => {
        const script = `
import json, sys, time, hmac, hashlib
sys.path.insert(0, ${JSON.stringify(SDK)})
from baalvion import Baalvion, BaalvionError, verify_webhook
ai = Baalvion(${JSON.stringify(key.key)}, base_url=${JSON.stringify(base)})
ws = ${JSON.stringify(ws)}
post = ai.create_post(ws, title="Py", body="hi", targets=[{"platform": "linkedin"}])
out = {"models": len(ai.models()) > 0, "ws": ws in [w["id"] for w in ai.workspaces()], "post": post["title"], "posts": len(ai.posts(ws)) > 0}
try:
    ai.generation("00000000-0000-0000-0000-000000000000")
except BaalvionError as e:
    out["missing"] = [e.status, e.code]
t = str(int(time.time()))
sig = "t=" + t + ",v1=" + hmac.new(b"s", (t + ".body").encode(), hashlib.sha256).hexdigest()
out["hook"] = [verify_webhook(b"body", sig, "s"), verify_webhook(b"other", sig, "s")]
print(json.dumps(out))
`;
        const stdout = await new Promise((resolve, reject) => {
            execFile('python3', ['-I', '-B', '-c', script], { timeout: 30_000 }, (err, out, errOut) => (err ? reject(new Error(errOut || err.message)) : resolve(out)));
        });
        expect(JSON.parse(stdout)).toEqual({ models: true, ws: true, post: 'Py', posts: true, missing: [404, 'NOT_FOUND'], hook: [true, false] });
    });
});

describe('staff view of keys', () => {
    test('lists use without anything that could be used, and only an admin can revoke', async () => {
        const staff = (role) => token(`dev-staff-${role}`, { businesses: { ai: role } });
        const key = await makeKey(OTHER);
        await api(key).get('/models').expect(200);
        const list = (await web(staff('support')).get('/admin/api-keys').expect(200)).body.data;
        expect(list.find((k) => k.id === key.id)).toMatchObject({ scopes: ['generate'], revokedAt: null });
        expect(JSON.stringify(list)).not.toContain(key.key);
        expect(JSON.stringify(list)).not.toMatch(/key_hash/);
        await web(OTHER).get('/admin/api-keys').expect(403);
        await web(staff('support')).post(`/admin/api-keys/${key.id}/revoke`, { reason: 'leaked' }).expect(403);
        await web(staff('admin')).post(`/admin/api-keys/${key.id}/revoke`, { reason: 'leaked' }).expect(200);
        await api(key).get('/models').expect(401);
    });
});
