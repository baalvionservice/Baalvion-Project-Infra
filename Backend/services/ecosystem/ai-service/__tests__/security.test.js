'use strict';
// Regressions for the findings in SECURITY_REVIEW.md. Providers and Razorpay are stand-ins.
const crypto = require('node:crypto');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.JWT_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' });
process.env.FAL_KEY = 'test-fal-key';
process.env.RAZORPAY_KEY_ID = 'rzp_test_x';
process.env.RAZORPAY_KEY_SECRET = 'rzp_secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_rzp';
process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_UPLOAD_PER_MIN = '5';
process.env.UPLOAD_QUOTA_BYTES = '300';
process.env.RATE_LIMIT_COUPON_PER_MIN = '3';

const request = require('supertest');
const { db, store, providers, resetSchema, openForCustomers } = require('./helpers');
const app = require('../index');
const processor = require('../service/processor');
const settings = require('../service/settings');
const catalog = require('../registry/catalog');
const privacy = require('../service/privacy');
const billing = require('../billing/service');
const secrets = require('../utils/secrets');
const safeUrl = require('../utils/safeUrl');
const fal = require('../providers/fal');

function token(sub, { businesses } = {}) {
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const head = enc({ alg: 'RS256', typ: 'JWT' });
    const body = enc({ sub, iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 900, jti: crypto.randomUUID(), sid: 's', org_id: 'o', email_verified: true, roles: [], permissions: [], ...(businesses ? { businesses } : {}) });
    return `Bearer ${head}.${body}.${crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
}
const ADMIN = () => token('sec-admin', { businesses: { ai: 'admin' } });

// 97 bytes: a PNG header that reports 512x512.
function png() {
    const ihdr = Buffer.alloc(25);
    ihdr.writeUInt32BE(13, 0); ihdr.write('IHDR', 4, 'latin1'); ihdr.writeUInt32BE(512, 8); ihdr.writeUInt32BE(512, 12);
    return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ihdr, Buffer.alloc(64)]);
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const realFetch = global.fetch;
const world = { submits: 0, cancels: 0, duringSubmit: null, jwksFetches: 0, refunds: 0, payments: {} };

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
    global.fetch = async (input, init = {}) => {
        const url = new URL(String(input));
        if (url.hostname === 'queue.fal.run') {
            if (init.method === 'PUT') { world.cancels += 1; return json(200, {}); }
            if (init.method === 'POST') {
                world.submits += 1;
                if (world.duringSubmit) await world.duringSubmit();
                const id = crypto.randomUUID();
                const base = `https://queue.fal.run/fal-ai/flux/requests/${id}`;
                return json(200, { request_id: id, status_url: `${base}/status`, response_url: base, cancel_url: `${base}/cancel` });
            }
            if (url.pathname.endsWith('/status')) return json(200, { status: 'COMPLETED' });
            return json(200, { images: [{ url: 'https://v3.fal.media/files/a.png' }], has_nsfw_concepts: [false] });
        }
        if (url.hostname === 'v3.fal.media') return new Response(png(), { status: 200 });
        if (url.hostname === 'rest.fal.ai') { world.jwksFetches += 1; return json(200, { keys: [] }); }
        if (url.hostname === 'api.razorpay.com') {
            if (url.pathname === '/v1/orders') {
                const b = JSON.parse(init.body);
                return json(200, { id: `order_${crypto.randomUUID().slice(0, 12)}`, amount: b.amount, currency: b.currency });
            }
            if (url.pathname.endsWith('/refund')) {
                world.refunds += 1;
                await new Promise((r) => { setTimeout(r, 150); });
                return json(200, { id: `rfnd_${world.refunds}` });
            }
            const m = url.pathname.match(/^\/v1\/payments\/([^/]+)$/);
            if (m) return json(200, world.payments[m[1]]);
        }
        return realFetch(input, init);
    };
});

afterAll(async () => {
    global.fetch = realFetch;
    await db.pool.end();
});

afterEach(async () => {
    world.duringSubmit = null;
    // Leave no runnable job behind for the next test's worker pass.
    await db.query("UPDATE generation_jobs SET status = 'canceled' WHERE status IN ('queued','submitted','running')");
});

const balance = async (t) => (await request(app).get('/v1/credits').set('Authorization', t).expect(200)).body.data.available;
const userId = async (t) => (await request(app).get('/v1/me').set('Authorization', t).expect(200)).body.data.userId;

async function start(t) {
    await userId(t);
    const res = await request(app).post('/v1/generations').set('Authorization', t).send({ modelId: 'flux-schnell', params: { prompt: 'a lighthouse' } }).expect(202);
    return res.body.data.id;
}

const job = async (id) => (await db.query('SELECT * FROM generation_jobs WHERE id = $1', [id])).rows[0];

async function drain() {
    for (let i = 0; i < 3; i += 1) {
        await db.query('UPDATE generation_jobs SET next_poll_at = now(), locked_until = NULL');
        await processor.runOnce();
    }
}

describe('cancel against a running worker', () => {
    test('cancelling while the job is being sent to the provider cannot produce a free result', async () => {
        const t = token('canceller');
        const id = await start(t);
        let cancelStatus;
        world.duringSubmit = async () => {
            cancelStatus = (await request(app).post(`/v1/generations/${id}/cancel`).set('Authorization', t)).status;
        };
        await processor.runOnce();
        world.duringSubmit = null;
        await drain();

        expect(cancelStatus).toBe(409);
        const j = await job(id);
        expect(j.status).toBe('succeeded');
        expect(j.charged_credits).toBeGreaterThan(0);
        expect(await balance(t)).toBe(30 - j.charged_credits);
    });

    test('a worker holding a stale copy cannot revive a cancelled job, and tells the provider to stop', async () => {
        const t = token('stale');
        const id = await start(t);
        const [claimed] = await processor.claim(10);
        await db.query("UPDATE generation_jobs SET status = 'canceled' WHERE id = $1", [id]);
        const cancels = world.cancels;
        await processor.process(claimed);
        expect((await job(id)).status).toBe('canceled');
        expect(world.cancels).toBe(cancels + 1);
    });

    test('a queued job nobody holds can still be cancelled for a full refund', async () => {
        const t = token('quick-cancel');
        const id = await start(t);
        await request(app).post(`/v1/generations/${id}/cancel`).set('Authorization', t).expect(200);
        expect(await balance(t)).toBe(30);
    });

    test('the lease outlasts the longest provider timeout, so a slow submit is not sent twice', async () => {
        const id = await start(token('slow'));
        await processor.claim(10);
        const { rows: [r] } = await db.query('SELECT EXTRACT(EPOCH FROM locked_until - now())::int AS s FROM generation_jobs WHERE id = $1', [id]);
        expect(r.s).toBeGreaterThan(180);
    });
});

describe('outbound webhook addresses', () => {
    test.each(['::ffff:7f00:1', '::ffff:a9fe:a9fe', 'fe90::1', 'febf::1', '64:ff9b::7f00:1', 'ff02::1', '198.18.0.1', '192.0.0.8'])('%s is refused', (ip) => {
        expect(safeUrl.privateAddress(ip)).toBe(true);
    });

    test.each(['https://[::ffff:127.0.0.1]/x', 'https://[::ffff:169.254.169.254]/x'])('%s cannot be registered', async (url) => {
        const t = token('hook-owner');
        await userId(t);
        await request(app).post('/v1/developer/webhooks').set('Authorization', t).send({ url }).expect(400);
    });

    test.each([[{}], [{ all: true }]])('the address is checked again at the moment of connecting (%j)', (options) => new Promise((resolve) => {
        safeUrl.publicLookup('localhost', options, (err) => {
            expect(err?.message).toMatch(/public address/);
            resolve();
        });
    }));

    test('delivery connects through the checking lookup and signs the body', async () => {
        const https = require('node:https');
        const dns = require('node:dns/promises');
        const { EventEmitter } = require('node:events');
        const seen = [];
        const lookupSpy = jest.spyOn(dns, 'lookup').mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
        const requestSpy = jest.spyOn(https, 'request').mockImplementation((url, options, onResponse) => {
            const req = new EventEmitter();
            req.end = (body) => {
                seen.push({ url: String(url), options, body });
                process.nextTick(() => onResponse(Object.assign(new EventEmitter(), { statusCode: 204, resume() {} })));
            };
            return req;
        });
        try {
            const res = await safeUrl.postPublic('https://hooks.example.test/in', { headers: { 'X-Test': '1' }, body: '{"a":1}', timeoutMs: 1000 });
            expect(res.status).toBe(204);
            expect(seen[0].options.lookup).toBe(safeUrl.publicLookup);
            expect(seen[0].options.method).toBe('POST');
            expect(seen[0].body).toBe('{"a":1}');
        } finally {
            lookupSpy.mockRestore();
            requestSpy.mockRestore();
        }
    });
});

describe('erasing data does not reset one-per-person grants', () => {
    test('neither the monthly free credits nor a used code can be claimed again', async () => {
        const t = token('farmer');
        await db.query("INSERT INTO coupons (code, credits) VALUES ('WELCOME', 50)");
        await userId(t);
        await request(app).post('/v1/credits/redeem').set('Authorization', t).send({ code: 'WELCOME' }).expect(200);
        expect(await balance(t)).toBe(80);
        await request(app).post('/v1/me/erase').set('Authorization', t).send({ confirm: 'DELETE MY DATA' }).expect(200);

        await userId(t);
        expect(await balance(t)).toBe(0);
        await request(app).post('/v1/credits/redeem').set('Authorization', t).send({ code: 'WELCOME' }).expect(409);
        expect(await balance(t)).toBe(0);
    });

    test('the markers hold no readable identity and are dropped once they stop mattering', async () => {
        const { rows } = await db.query('SELECT subject_hash, grant_ref FROM grant_markers');
        expect(rows.length).toBeGreaterThan(0);
        for (const r of rows) expect(r.subject_hash).toMatch(/^[0-9a-f]{64}$/);
        await db.query("UPDATE grant_markers SET expires_at = now() - interval '1 day'");
        await privacy.purgeExpiredMarkers();
        expect((await db.query('SELECT 1 FROM grant_markers')).rows).toHaveLength(0);
    });

    test('an abandoned subscription checkout does not block erasure', async () => {
        const t = token('abandoned');
        const id = await userId(t);
        await db.query("INSERT INTO subscriptions (user_id, plan_code, provider, provider_subscription_id, status) VALUES ($1, 'creator', 'razorpay', 'sub_abandoned', 'created')", [id]);
        await request(app).post('/v1/me/erase').set('Authorization', t).send({ confirm: 'DELETE MY DATA' }).expect(200);
        const { rows: [s] } = await db.query("SELECT status FROM subscriptions WHERE provider_subscription_id = 'sub_abandoned'");
        expect(s.status).toBe('expired');
    });
});

describe('money records', () => {
    const sign = (s) => crypto.createHmac('sha256', 'rzp_secret').update(s).digest('hex');

    async function checkout(t) {
        await userId(t);
        return (await request(app).post('/v1/billing/packs/checkout').set('Authorization', t).send({ pack: 'pack_500' }).expect(201)).body.data;
    }

    test('an amount mismatch is recorded, not rolled away', async () => {
        const t = token('mismatch');
        const { orderId, paymentId } = await checkout(t);
        world.payments.pay_low = { id: 'pay_low', order_id: orderId, status: 'captured', amount: 100, currency: 'INR' };
        await request(app).post('/v1/billing/packs/confirm').set('Authorization', t).send({ orderId, paymentId: 'pay_low', signature: sign(`${orderId}|pay_low`) }).expect(409);
        const { rows: [p] } = await db.query('SELECT status, failure_reason FROM payments WHERE id = $1', [paymentId]);
        expect(p).toEqual({ status: 'failed', failure_reason: 'amount mismatch' });
        expect((await db.query("SELECT 1 FROM audit_logs WHERE action = 'payment.amount_mismatch' AND target_id = $1", [paymentId])).rows).toHaveLength(1);
    });

    test('two refunds clicked at once reach Razorpay once', async () => {
        const t = token('refundee');
        const { orderId, paymentId } = await checkout(t);
        world.payments.pay_ok = { id: 'pay_ok', order_id: orderId, status: 'captured', amount: 29900, currency: 'INR' };
        await billing.fulfilPackPayment(orderId, world.payments.pay_ok);
        const admin = await userId(ADMIN());
        const before = world.refunds;
        const results = await Promise.allSettled([billing.adminRefund(admin, paymentId, 1000, 'dup'), billing.adminRefund(admin, paymentId, 1000, 'dup')]);
        expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
        expect(results.find((r) => r.status === 'rejected').reason.code).toBe('REFUND_IN_PROGRESS');
        expect(world.refunds).toBe(before + 1);
        // The lock is released, so a later, deliberate second refund still works.
        await billing.adminRefund(admin, paymentId, 1000, 'second');
        expect(world.refunds).toBe(before + 2);
    });
});

describe('abuse limits', () => {
    const upload = (t) => request(app).post('/v1/uploads').set('Authorization', t).set('Content-Type', 'application/octet-stream').send(png());

    test('one account can only upload so much', async () => {
        const t = token('hoarder');
        await userId(t);
        for (let i = 0; i < 3; i += 1) await upload(t).expect(201);
        const res = await upload(t).expect(413);
        expect(res.body.error.code).toBe('STORAGE_QUOTA');
    });

    test('upload requests are rate limited per account', async () => {
        const t = token('flooder');
        await userId(t);
        const codes = [];
        for (let i = 0; i < 6; i += 1) codes.push((await upload(t)).status);
        expect(codes[5]).toBe(429);
    });

    test('promo codes cannot be guessed quickly', async () => {
        const t = token('guesser');
        await userId(t);
        const codes = [];
        for (let i = 0; i < 4; i += 1) codes.push((await request(app).post('/v1/credits/redeem').set('Authorization', t).send({ code: `NOPE${i}` })).status);
        expect(codes).toEqual([400, 400, 400, 429]);
    });

    test('an oversized Idempotency-Key is refused', async () => {
        const t = token('long-key');
        await userId(t);
        await request(app).post('/v1/generations').set('Authorization', t).set('Idempotency-Key', 'k'.repeat(300))
            .send({ modelId: 'flux-schnell', params: { prompt: 'x' } }).expect(400);
        const key = (await request(app).post('/v1/developer/keys').set('Authorization', t).send({ name: 'k' }).expect(201)).body.data.key;
        await request(app).post('/api/v1/generations').set('Authorization', `Bearer ${key}`).set('Idempotency-Key', 'k'.repeat(300))
            .send({ model: 'flux-schnell', prompt: 'x' }).expect(400);
    });

    test('forged fal webhooks cannot make us refetch its keys on every request', async () => {
        const headers = { 'x-fal-webhook-request-id': 'r', 'x-fal-webhook-user-id': 'u', 'x-fal-webhook-timestamp': String(Math.floor(Date.now() / 1000)), 'x-fal-webhook-signature': 'ab'.repeat(32) };
        const before = world.jwksFetches;
        for (let i = 0; i < 10; i += 1) expect((await fal.verifyWebhook(headers, Buffer.from('{}'))).ok).toBe(false);
        expect(world.jwksFetches - before).toBeLessThanOrEqual(2);
    });

    test('a stored secret with a shortened authentication tag is rejected', () => {
        const [v, iv, tag, body] = secrets.encrypt('hello-world-secret').split('.');
        const short = Buffer.from(tag, 'base64url').subarray(0, 4).toString('base64url');
        expect(() => secrets.decrypt([v, iv, short, body].join('.'))).toThrow();
    });
});

describe('provider permissions and model licences', () => {
    const reason = async (id, channel) => {
        store.invalidate();
        providers.invalidate();
        return catalog.unavailableReason(await store.get(id), channel);
    };

    test.each([['unverified', 'licence_unreviewed'], ['restricted', 'licence_restricted']])('a %s model licence keeps customers out, not testers', async (value, expected) => {
        await db.query('UPDATE models SET commercial_use = $1 WHERE id = $2', [value, 'flux-schnell']);
        expect(await reason('flux-schnell', 'app')).toBe(expected);
        expect(await reason('flux-schnell', 'api')).toBe(expected);
        expect(await reason('flux-schnell', 'staff_test')).toBeNull();
        await db.query("UPDATE models SET commercial_use = 'permitted' WHERE id = 'flux-schnell'");
    });

    test('a new install allows no testing and no customers', async () => {
        const { rows } = await db.query("SELECT column_name, column_default FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'providers' AND column_name LIKE 'allow_%' ORDER BY 1", [db.schema]);
        expect(rows).toEqual([
            { column_name: 'allow_api', column_default: 'false' },
            { column_name: 'allow_app', column_default: 'false' },
            { column_name: 'allow_testing', column_default: 'false' },
        ]);
    });

    test('a paid test run needs the testing permission, and every change is kept', async () => {
        await db.query('UPDATE providers SET allow_testing = false');
        providers.invalidate();
        const run = () => request(app).post('/v1/admin/models/flux-schnell/test').set('Authorization', ADMIN()).send({ params: { prompt: 'check' } });
        const patch = (body) => request(app).patch('/v1/admin/providers/fal').set('Authorization', ADMIN()).send(body);

        const refused = await run().expect(503);
        expect(refused.body.error.code).toBe('MODEL_TESTING_NOT_PERMITTED');
        await patch({ allowTesting: true }).expect(200);
        await run().expect(202);
        await patch({ allowTesting: false }).expect(200);

        await db.query('UPDATE providers SET allow_app = false');
        providers.invalidate();
        await patch({ allowApp: true, permissionNote: 'Written reply from fal, filed in legal drive', permissionRestrictions: 'End users 18+ only' }).expect(200);

        const res = await request(app).get('/v1/admin/providers/fal/authorizations').set('Authorization', ADMIN()).expect(200);
        expect(res.body.data.map((a) => [a.channel, a.granted])).toEqual([['app', true], ['testing', false], ['testing', true]]);
        expect(res.body.data[0]).toMatchObject({ note: 'Written reply from fal, filed in legal drive', restrictions: 'End users 18+ only' });
        await expect(db.query('UPDATE provider_authorizations SET granted = false')).rejects.toThrow(/append-only/);
    });
});

describe('automatic model choice through the API', () => {
    test('generates once, charges once, and honours the budget', async () => {
        const t = token('auto-user');
        await userId(t);
        const send = () => request(app).post('/v1/generations').set('Authorization', t).set('Idempotency-Key', 'auto-key-123')
            .send({ modelId: 'auto', task: 'text_to_image', mode: 'lowest_cost', params: { prompt: 'a lighthouse' } });
        const first = await send().expect(202);
        const again = await send().expect(200);
        expect(again.body.data.id).toBe(first.body.data.id);
        expect(first.body.data.routing.strategy).toBe('lowest_cost');
        expect(await balance(t)).toBe(30 - first.body.data.estimatedCredits);
        const over = await request(app).post('/v1/generations').set('Authorization', t)
            .send({ modelId: 'flux-pro-1.1', params: { prompt: 'x' }, maxCredits: 1 }).expect(400);
        expect(over.body.error.code).toBe('OVER_BUDGET');
    });
});
