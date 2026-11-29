'use strict';
// The gateway against stand-ins for fal, Replicate and Runware. These prove our side of each
// integration; only a real call with a real key proves the provider's side (see
// PROVIDER_INTEGRATION_STATUS.md).
const crypto = require('node:crypto');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.JWT_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' });
process.env.FAL_KEY = 'env-fal-key';
process.env.REPLICATE_API_TOKEN = 'env-replicate-token';
process.env.RUNWARE_API_KEY = 'env-runware-key';
process.env.RATE_LIMIT_GENERATE_PER_MIN = '1000';
process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.MAX_ACTIVE_JOBS_PER_USER = '50';

const request = require('supertest');
const { db, store, providers, resetSchema, openForCustomers } = require('./helpers');
const app = require('../index');
const processor = require('../service/processor');
const wallet = require('../service/wallet');
const adapters = require('../providers');

function token(sub, { businesses } = {}) {
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const head = enc({ alg: 'RS256', typ: 'JWT' });
    const body = enc({ sub, iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 900, jti: crypto.randomUUID(), sid: 's', org_id: 'o', email_verified: true, roles: [], permissions: [], ...(businesses ? { businesses } : {}) });
    return `Bearer ${head}.${body}.${crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
}
const ADMIN = () => token('gw-admin', { businesses: { ai: 'admin' } });

function png() {
    const ihdr = Buffer.alloc(25);
    ihdr.writeUInt32BE(13, 0); ihdr.write('IHDR', 4, 'latin1'); ihdr.writeUInt32BE(1024, 8); ihdr.writeUInt32BE(1024, 12);
    return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ihdr, Buffer.alloc(64)]);
}

// ---- provider stand-ins --------------------------------------------------------------------
const mode = { fal: 'ok', replicate: 'ok', runware: 'ok' };
const submits = { fal: [], replicate: [], runware: [] };
const authSeen = {};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function refuse(name) {
    const m = mode[name];
    if (m === 'timeout') throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
    if (m === 'down') throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
    const status = { reject: 422, locked: 403, busy: 429, server: 500 }[m];
    if (!status) return null;
    if (name === 'runware') return json(status, { errors: [{ code: m, message: `runware says ${m}` }] });
    return json(status, { detail: `${name} says ${m}` });
}

const realFetch = global.fetch;
function stub(input, init = {}) {
    const url = new URL(String(input));
    const auth = init.headers?.Authorization;
    if (url.hostname === 'queue.fal.run') {
        authSeen.fal = auth;
        if (init.method === 'POST') {
            const r = refuse('fal');
            submits.fal.push(JSON.parse(init.body));
            if (r) return r;
            const id = crypto.randomUUID();
            const base = `https://queue.fal.run/fal-ai/flux/requests/${id}`;
            return json(200, { request_id: id, status_url: `${base}/status`, response_url: base, cancel_url: `${base}/cancel` });
        }
        if (url.pathname.endsWith('/status')) return json(200, mode.fal === 'failed' ? { status: 'COMPLETED', error: 'model crashed', error_type: 'runner_server_error' } : { status: 'COMPLETED' });
        return json(200, { images: [{ url: 'https://v3.fal.media/files/a.png', width: 992, height: 992 }], has_nsfw_concepts: [false] });
    }
    if (url.hostname === 'api.replicate.com') {
        authSeen.replicate = auth;
        if (url.pathname === '/v1/account') return json(200, { username: 'baalvion' });
        if (init.method === 'POST' && url.pathname.endsWith('/predictions')) {
            const r = refuse('replicate');
            submits.replicate.push({ path: url.pathname, body: JSON.parse(init.body), headers: init.headers });
            if (r) return r;
            const id = `pred_${crypto.randomUUID().slice(0, 12)}`;
            return json(201, { id, status: 'starting', urls: { get: `https://api.replicate.com/v1/predictions/${id}`, cancel: `https://api.replicate.com/v1/predictions/${id}/cancel` } });
        }
        return json(200, mode.replicate === 'failed' ? { status: 'failed', error: 'CUDA out of memory' } : { status: 'succeeded', output: ['https://replicate.delivery/abc/out.png'] });
    }
    if (url.hostname === 'api.runware.ai') {
        authSeen.runware = auth;
        const [task] = JSON.parse(init.body);
        if (task.taskType === 'accountManagement') return json(200, { data: [{ balance: 42.5 }] });
        if (task.taskType === 'getResponse') {
            if (mode.runware === 'failed') return json(200, { errors: [{ code: 'timeoutProvider', message: 'provider failed', taskUUID: task.taskUUID }] });
            return json(200, { data: [{ taskType: 'imageInference', taskUUID: task.taskUUID, status: 'success', imageURL: 'https://im.runware.ai/image/x.png', cost: 0.0019, NSFWContent: false }] });
        }
        const r = refuse('runware');
        submits.runware.push(task);
        if (r) return r;
        return json(200, { data: [{ taskType: task.taskType, taskUUID: task.taskUUID }] });
    }
    if (['v3.fal.media', 'replicate.delivery', 'im.runware.ai'].includes(url.hostname)) {
        authSeen[url.hostname] = auth;
        return new Response(png(), { status: 200 });
    }
    return realFetch(input, init);
}

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
    global.fetch = async (i, o) => stub(i, o);
});
afterAll(async () => { global.fetch = realFetch; await db.pool.end(); });

beforeEach(async () => {
    for (const k of Object.keys(mode)) mode[k] = 'ok';
    await db.query('UPDATE providers SET consecutive_failures = 0, circuit_open_until = NULL');
    providers.invalidate();
    // Finish anything an earlier test left queued, so each test sees only its own traffic.
    await drain();
    for (const k of Object.keys(submits)) submits[k] = [];
});

async function userWithCredits(credits = 500) {
    const t = token(`gw-${crypto.randomUUID()}`);
    const me = await request(app).get('/v1/me').set('Authorization', t).expect(200);
    const userId = me.body.data.userId;
    if (credits) await db.tx((c) => wallet.grant(c, { userId, credits, source: 'purchase', originRef: `t-${userId}`, reason: 'test' }));
    return { t, userId, balance: async () => db.tx((c) => wallet.available(c, userId)) };
}

async function drain() {
    for (let i = 0; i < 6; i += 1) {
        await db.query('UPDATE generation_jobs SET next_poll_at = now(), locked_until = NULL');
        await processor.runOnce();
    }
}

const generate = (t, body) => request(app).post('/v1/generations').set('Authorization', t).send(body);
const job = async (t, id) => (await request(app).get(`/v1/generations/${id}`).set('Authorization', t).expect(200)).body.data;
const schnell = (extra = {}) => ({ modelId: 'flux-schnell', params: { prompt: 'a lighthouse' }, ...extra });

describe.each(['fal', 'replicate', 'runware'])('%s integration', (name) => {
    test('success: submits, tracks status, stores the output privately and charges once', async () => {
        const u = await userWithCredits(10);
        const before = await u.balance();
        const created = await generate(u.t, schnell({ provider: name })).expect(202);
        expect(created.body.data.provider.id).toBe(name);
        await drain();
        const done = await job(u.t, created.body.data.id);
        expect(done).toMatchObject({ status: 'succeeded', chargedCredits: 1, provider: { id: name } });
        expect(done.outputs).toHaveLength(1);
        await request(app).get(new URL(done.outputs[0].url).pathname).expect(200);
        expect(await u.balance()).toBe(before - 1);
        expect(submits[name]).toHaveLength(1);
    });

    test('invalid request: refused before any provider call or charge', async () => {
        const u = await userWithCredits(10);
        const before = await u.balance();
        const res = await generate(u.t, schnell({ provider: name, params: { prompt: 'x', nonsense: 1 } })).expect(400);
        expect(res.body.error.details.nonsense).toBeDefined();
        expect(submits[name]).toHaveLength(0);
        expect(await u.balance()).toBe(before);
    });

    test('insufficient credits: refused, nothing sent', async () => {
        const u = await userWithCredits(0);
        await db.query('UPDATE credit_buckets SET remaining = 0 WHERE user_id = $1', [u.userId]);
        const res = await generate(u.t, schnell({ provider: name })).expect(402);
        expect(res.body.error.code).toBe('INSUFFICIENT_CREDITS');
        expect(submits[name]).toHaveLength(0);
    });

    test('provider rejects the input: refunded, and not counted against provider health', async () => {
        mode[name] = 'reject';
        const u = await userWithCredits(10);
        const before = await u.balance();
        const created = await generate(u.t, schnell({ provider: name })).expect(202);
        await drain();
        expect(await job(u.t, created.body.data.id)).toMatchObject({ status: 'failed', error: { code: 'PROVIDER_REJECTED_INPUT' } });
        expect(await u.balance()).toBe(before);
        providers.invalidate();
        expect((await providers.get(name)).consecutive_failures).toBe(0);
    });

    test('generation fails at the provider: refunded, with no raw provider error shown', async () => {
        const u = await userWithCredits(10);
        const before = await u.balance();
        const created = await generate(u.t, schnell({ provider: name })).expect(202);
        mode[name] = 'failed';
        await drain();
        const done = await job(u.t, created.body.data.id);
        expect(done.status).toBe('failed');
        expect(JSON.stringify(done)).not.toMatch(/CUDA|model crashed|provider failed|runner_server_error/);
        expect(await u.balance()).toBe(before);
    });

    test('timeout on submit: refunded and never sent a second time', async () => {
        mode[name] = 'timeout';
        const u = await userWithCredits(10);
        const before = await u.balance();
        const created = await generate(u.t, schnell({ provider: name })).expect(202);
        await drain();
        expect(await job(u.t, created.body.data.id)).toMatchObject({ status: 'failed', error: { code: 'PROVIDER_UNREACHABLE' } });
        expect(submits[name].length).toBeLessThanOrEqual(1);
        expect(await u.balance()).toBe(before);
    });

    test('duplicate request with one idempotency key reaches the provider once', async () => {
        const u = await userWithCredits(10);
        const body = schnell({ provider: name, idempotencyKey: `idem-${name}-0001` });
        const [a, b] = await Promise.all([generate(u.t, body), generate(u.t, body)]);
        expect(a.body.data.id).toBe(b.body.data.id);
        await drain();
        expect(submits[name]).toHaveLength(1);
        expect((await job(u.t, a.body.data.id)).chargedCredits).toBe(1);
    });
});

describe('what each adapter sends', () => {
    test('Replicate: official-model path, bearer token, and the token on output downloads', async () => {
        const u = await userWithCredits(10);
        await generate(u.t, schnell({ provider: 'replicate', params: { prompt: 'fox', num_images: 1, aspect_ratio: '16:9' } })).expect(202);
        await drain();
        const sent = submits.replicate[0];
        expect(sent.path).toBe('/v1/models/black-forest-labs/flux-schnell/predictions');
        expect(sent.body.input).toEqual({ prompt: 'fox', aspect_ratio: '16:9', num_outputs: 1 });
        expect(sent.headers.Prefer).toBe('wait=1');
        expect(authSeen['replicate.delivery']).toBe('Bearer env-replicate-token');
    });

    test('Runware: async image task with cost reporting; real cost recorded; no key on downloads', async () => {
        const u = await userWithCredits(10);
        const created = await generate(u.t, schnell({ provider: 'runware' })).expect(202);
        await drain();
        expect(submits.runware[0]).toMatchObject({ taskType: 'imageInference', model: 'runware:100@1', positivePrompt: 'a lighthouse', width: 1024, height: 1024, deliveryMethod: 'async', includeCost: true, safety: { checkContent: true } });
        expect(authSeen['im.runware.ai']).toBeUndefined();
        const { rows: [j] } = await db.query('SELECT provider_billed_usd_micros, actual_cost_usd_micros FROM generation_jobs WHERE id = $1', [created.body.data.id]);
        expect(Number(j.provider_billed_usd_micros)).toBe(1900);
        expect(Number(j.actual_cost_usd_micros)).toBe(2000);
    });
});

describe('routing', () => {
    const run = async (body) => {
        const u = await userWithCredits(10);
        const res = await generate(u.t, body);
        return { u, res };
    };

    test('a family request follows the configured provider priority', async () => {
        const { res } = await run(schnell());
        expect(res.body.data.provider.id).toBe('fal');
        expect(res.body.data.routing.reason).toBe('configured provider priority');
    });

    test('lowest cost picks the cheapest listed price', async () => {
        const u = await userWithCredits(10);
        const key = await request(app).post('/v1/developer/keys').set('Authorization', u.t).send({ name: 'k' }).expect(201);
        const res = await request(app).post('/api/v1/generations').set('Authorization', `Bearer ${key.body.data.key}`)
            .send({ model: 'flux-schnell', prompt: 'x', routing: 'lowest_cost' }).expect(202);
        expect(res.body.data.provider.id).toBe('runware');
        expect(res.body.data.routing.reason).toBe('lowest listed provider price');
    });

    test('fastest is not claimed until there is enough data', async () => {
        const u = await userWithCredits(10);
        const key = await request(app).post('/v1/developer/keys').set('Authorization', u.t).send({ name: 'k' }).expect(201);
        const res = await request(app).post('/api/v1/generations').set('Authorization', `Bearer ${key.body.data.key}`)
            .send({ model: 'flux-schnell', parameters: { prompt: 'x' }, routing: 'fastest' }).expect(202);
        expect(res.body.data.provider.id).toBe('fal');
        expect(res.body.data.routing.reason).toMatch(/fewer than 20 recent results/);
    });

    test('a setting only one provider supports restricts the choice to it', async () => {
        const { res } = await run(schnell({ params: { prompt: 'x', quality: 'hd' } }));
        expect(res.body.data.provider.id).toBe('fal');
        const other = await run(schnell({ provider: 'replicate', params: { prompt: 'x', quality: 'hd' } }));
        expect(other.res.status).toBe(400);
        expect(other.res.body.error.details.quality).toBeDefined();
    });

    test('asking for a provider that lacks the model is refused', async () => {
        const { res } = await run({ modelId: 'hailuo-02-t2v', provider: 'runware', params: { prompt: 'x' } });
        expect(res.status).toBe(400);
    });

    test('fails over when the first provider certainly refused the work, charging once', async () => {
        mode.fal = 'locked';
        const { u, res } = await run(schnell());
        const before = await u.balance();
        await drain();
        const done = await job(u.t, res.body.data.id);
        expect(done).toMatchObject({ status: 'succeeded', chargedCredits: 1, routing: { failedOver: true } });
        expect(done.provider.id).toBe('replicate');
        expect(await u.balance()).toBe(before);
        expect(submits.fal).toHaveLength(1);
    });

    test('does not fail over after a timeout, when the first provider may still be working', async () => {
        mode.fal = 'timeout';
        const { u, res } = await run(schnell());
        await drain();
        expect((await job(u.t, res.body.data.id)).status).toBe('failed');
        expect(submits.replicate).toHaveLength(0);
        expect(submits.runware).toHaveLength(0);
    });

    test('does not move a request the caller pinned to a provider', async () => {
        mode.fal = 'locked';
        const { u, res } = await run(schnell({ provider: 'fal' }));
        await drain();
        expect((await job(u.t, res.body.data.id)).status).toBe('failed');
        expect(submits.replicate).toHaveLength(0);
    });

    test('a provider failing repeatedly is taken out of rotation for a while', async () => {
        for (let i = 0; i < providers.CIRCUIT_AFTER; i += 1) await providers.recordFailure('fal', 'boom');
        const { res } = await run(schnell());
        expect(res.body.data.provider.id).toBe('replicate');
    });
});

describe('contractual permission', () => {
    afterAll(openForCustomers);

    test('a provider without API permission serves the app but not the developer API', async () => {
        await db.query('UPDATE providers SET allow_api = false');
        providers.invalidate();
        const u = await userWithCredits(10);
        await generate(u.t, schnell()).expect(202);
        const key = await request(app).post('/v1/developer/keys').set('Authorization', u.t).send({ name: 'k' }).expect(201);
        const auth = `Bearer ${key.body.data.key}`;
        const res = await request(app).post('/api/v1/generations').set('Authorization', auth).send({ model: 'flux-schnell', prompt: 'x' }).expect(503);
        expect(res.body.error.code).toBe('MODEL_NOT_PERMITTED');
        expect(res.body.error.message).toBe('This model is not available yet.');
        expect((await request(app).get('/api/v1/models').set('Authorization', auth).expect(200)).body.data).toHaveLength(0);
    });

    test('opening a provider to customers needs the written basis on record', async () => {
        await db.query('UPDATE providers SET allow_app = false, allow_api = false');
        providers.invalidate();
        await request(app).patch('/v1/admin/providers/runware').set('Authorization', ADMIN()).send({ allowApp: true }).expect(400);
        await request(app).patch('/v1/admin/providers/runware').set('Authorization', ADMIN())
            .send({ allowApp: true, permissionNote: 'Written permission from Runware, filed in legal drive, 1 Dec 2026' }).expect(200);
        const list = await request(app).get('/v1/admin/providers').set('Authorization', ADMIN()).expect(200);
        expect(list.body.data.find((p) => p.id === 'runware')).toMatchObject({ allowApp: true, allowApi: false });
        const { rows } = await db.query("SELECT 1 FROM audit_logs WHERE action = 'provider.update' AND target_id = 'runware'");
        expect(rows.length).toBeGreaterThan(0);
    });
});

describe('verification and the editable registry', () => {
    afterAll(openForCustomers);

    test('a model added by an admin works only after a real staff test, and costs no credits to test', async () => {
        const spec = {
            id: 'flux-custom', providerId: 'fal', providerModelId: 'fal-ai/custom/model', name: 'Custom', media: 'image', task: 'text_to_image',
            params: [{ name: 'prompt', type: 'text', required: true, label: 'Prompt' }],
            inputMap: { prompt: '$prompt', fixed: 7 }, outputMap: { kind: 'image', list: 'images', url: 'url' },
            pricing: { unit: 'image', usdMicros: 12000 }, commercialUse: 'permitted',
        };
        await request(app).post('/v1/admin/models').set('Authorization', ADMIN()).send(spec).expect(201);
        await request(app).patch('/v1/admin/models/flux-custom').set('Authorization', ADMIN()).send({ enabled: true }).expect(200);

        const u = await userWithCredits(10);
        const before = await u.balance();
        const refused = await generate(u.t, { modelId: 'flux-custom', params: { prompt: 'x' } }).expect(503);
        expect(refused.body.error.code).toBe('MODEL_UNVERIFIED');

        const adminToken = ADMIN();
        const testRun = await request(app).post('/v1/admin/models/flux-custom/test').set('Authorization', adminToken).send({ params: { prompt: 'verification' } }).expect(202);
        await drain();
        expect(submits.fal.at(-1)).toEqual({ prompt: 'verification', fixed: 7 });
        const { rows: [m] } = await db.query("SELECT verified_at, verified_job_id FROM models WHERE id = 'flux-custom'");
        expect(m.verified_job_id).toBe(testRun.body.data.id);
        const { rows: [j] } = await db.query('SELECT channel, charged_credits, reservation_id FROM generation_jobs WHERE id = $1', [testRun.body.data.id]);
        expect(j).toMatchObject({ channel: 'staff_test', charged_credits: 0, reservation_id: null });

        store.invalidate();
        await generate(u.t, { modelId: 'flux-custom', params: { prompt: 'x' } }).expect(202);
        expect(await u.balance()).toBe(before - 3);

        await request(app).patch('/v1/admin/models/flux-custom').set('Authorization', ADMIN()).send({ providerModelId: 'fal-ai/custom/v2' }).expect(200);
        await generate(u.t, { modelId: 'flux-custom', params: { prompt: 'x' } }).expect(503);
    });

    test('a spec that would break every job is refused', async () => {
        const patch = (body) => request(app).patch('/v1/admin/models/flux-dev').set('Authorization', ADMIN()).send(body);
        await patch({ outputMap: { kind: 'hologram' } }).expect(400);
        await patch({ pricing: { unit: 'banana', usdMicros: 5 } }).expect(400);
        await patch({ params: [{ name: 'a', type: 'enum', label: 'A' }] }).expect(400);
    });

    test('only an AI admin can touch providers and models', async () => {
        await request(app).get('/v1/admin/providers').set('Authorization', token('f', { businesses: { ai: 'finance' } })).expect(403);
        await request(app).post('/v1/admin/models/flux-dev/test').set('Authorization', token('s', { businesses: { ai: 'support' } })).send({}).expect(403);
    });
});

describe('credentials', () => {
    afterAll(async () => { await db.query('DELETE FROM provider_credentials'); providers.invalidate(); });

    test('saved encrypted, never returned, used in place of the environment, and testable', async () => {
        await request(app).put('/v1/admin/providers/replicate/credentials/api_key').set('Authorization', ADMIN()).send({ value: 'r8_console_secret_9999' }).expect(200);
        const { rows: [row] } = await db.query("SELECT ciphertext, last4 FROM provider_credentials WHERE provider_id = 'replicate'");
        expect(row.ciphertext).not.toContain('r8_console_secret_9999');
        expect(row.last4).toBe('9999');
        const list = await request(app).get('/v1/admin/providers').set('Authorization', ADMIN()).expect(200);
        expect(JSON.stringify(list.body)).not.toContain('r8_console_secret_9999');
        const cred = list.body.data.find((p) => p.id === 'replicate').credentials.find((c) => c.name === 'api_key');
        expect(cred).toMatchObject({ source: 'console', last4: '9999' });

        const check = await request(app).post('/v1/admin/providers/replicate/test').set('Authorization', ADMIN()).expect(200);
        expect(check.body.data.ok).toBe(true);
        expect(authSeen.replicate).toBe('Bearer r8_console_secret_9999');

        await request(app).delete('/v1/admin/providers/replicate/credentials/api_key').set('Authorization', ADMIN()).expect(200);
        providers.invalidate();
        expect((await providers.credentials('replicate')).sources.api_key).toBe('environment');
    });
});

describe('provider webhooks', () => {
    test('Replicate signatures are checked with the decoded secret', () => {
        const secretBytes = crypto.randomBytes(24);
        const secret = `whsec_${secretBytes.toString('base64')}`;
        const body = Buffer.from('{"id":"p1"}');
        const ts = Math.floor(Date.now() / 1000);
        const sig = crypto.createHmac('sha256', secretBytes).update(`msg_1.${ts}.`).update(body).digest('base64');
        const headers = { 'webhook-id': 'msg_1', 'webhook-timestamp': String(ts), 'webhook-signature': `v1,wrong v1,${sig}` };
        const replicate = adapters.get('replicate');
        expect(replicate.verifyWebhook(headers, body, secret).ok).toBe(true);
        expect(replicate.verifyWebhook(headers, Buffer.from('{"id":"p2"}'), secret).ok).toBe(false);
        expect(replicate.verifyWebhook({ ...headers, 'webhook-timestamp': String(ts - 600) }, body, secret).reason).toBe('stale');
    });

    test('Runware callbacks need the per-job token', async () => {
        const id = crypto.randomUUID();
        await request(app).post(`/v1/webhooks/runware?job=${id}&token=nope`).expect(401);
        await request(app).post(`/v1/webhooks/runware?job=${id}&token=${adapters.get('runware').webhookToken(id)}`).expect(200);
    });
});

describe('developer API and reporting', () => {
    test('one request shape for every provider; models, providers and usage', async () => {
        const u = await userWithCredits(10);
        const key = await request(app).post('/v1/developer/keys').set('Authorization', u.t).send({ name: 'k' }).expect(201);
        const auth = `Bearer ${key.body.data.key}`;
        const models = await request(app).get('/api/v1/models').set('Authorization', auth).expect(200);
        expect(new Set(models.body.data.map((m) => m.provider.id))).toEqual(new Set(['fal', 'replicate', 'runware']));
        expect(JSON.stringify(models.body)).not.toMatch(/runware:100@1|fal-ai\/|black-forest-labs/);
        const providersRes = await request(app).get('/api/v1/providers').set('Authorization', auth).expect(200);
        expect(providersRes.body.data.map((p) => p.id).sort()).toEqual(['fal', 'replicate', 'runware']);
        await request(app).post('/api/v1/generations').set('Authorization', auth).send({ model: 'flux-dev', prompt: 'a city', parameters: { aspect_ratio: '16:9', num_images: 1 }, provider: 'replicate' }).expect(202);
        await request(app).post('/api/v1/generations').set('Authorization', auth).send({ model: 'flux-dev', prompt: 'x', secret_option: true }).expect(400);
        await drain();
        const usage = await request(app).get('/api/v1/usage').set('Authorization', auth).expect(200);
        expect(usage.body.data.recent.length).toBeGreaterThan(0);
        await request(app).get('/api/v1/providers').expect(401);
    });

    test('contribution is only calculated once a rupee rate has been entered', async () => {
        const finance = token('fin', { businesses: { ai: 'finance' } });
        const before = await request(app).get('/v1/admin/usage-report').set('Authorization', finance).expect(200);
        expect(before.body.data.contributionInrMinor).toBeNull();
        expect(before.body.data.byProvider.map((p) => p.key)).toEqual(expect.arrayContaining(['fal', 'runware']));
        await request(app).patch('/v1/admin/settings').set('Authorization', ADMIN()).send({ usd_inr_rate: 90 }).expect(200);
        const after = await request(app).get('/v1/admin/usage-report').set('Authorization', finance).expect(200);
        expect(after.body.data.providerCostInrMinor).toBe(Math.round((after.body.data.totals.costUsdMicros / 1e6) * 90 * 100));
        expect(after.body.data.contributionInrMinor).toBe(after.body.data.revenueInrMinor - after.body.data.providerCostInrMinor);
    });
});
