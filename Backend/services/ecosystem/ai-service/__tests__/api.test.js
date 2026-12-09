'use strict';
const crypto = require('node:crypto');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.JWT_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' });
process.env.FAL_KEY = 'test-fal-key';
process.env.RAZORPAY_KEY_ID = 'rzp_test_x';
process.env.RAZORPAY_KEY_SECRET = 'rzp_secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_rzp';

const request = require('supertest');
const { db, resetSchema, openForCustomers } = require('./helpers');
const app = require('../index');
const processor = require('../service/processor');

function token(sub, { emailVerified = true, businesses, roles = [] } = {}) {
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const head = enc({ alg: 'RS256', typ: 'JWT' });
    const body = enc({ sub, iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 600, jti: crypto.randomUUID(), sid: crypto.randomUUID(), org_id: 'org-1', email_verified: emailVerified, roles, permissions: [], ...(businesses ? { businesses } : {}) });
    const sig = crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url');
    return `Bearer ${head}.${body}.${sig}`;
}

// Minimal valid PNG header (signature + IHDR) — enough for sniffing and dimension reads.
function png(width, height) {
    const ihdr = Buffer.alloc(25);
    ihdr.writeUInt32BE(13, 0);
    ihdr.write('IHDR', 4, 'latin1');
    ihdr.writeUInt32BE(width, 8);
    ihdr.writeUInt32BE(height, 12);
    ihdr[16] = 8; ihdr[17] = 6;
    return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ihdr, Buffer.alloc(64)]);
}

// --- provider stub -------------------------------------------------------------------------
const realFetch = global.fetch;
const fal = { mode: 'ok', submitted: [] };
const rzp = { payments: {} };

function json(status, body) {
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
    global.fetch = async (input, init = {}) => {
        const url = new URL(typeof input === 'string' ? input : input.toString());
        if (url.hostname === 'queue.fal.run') {
            expect(init.headers.Authorization).toBe('Key test-fal-key');
            if (init.method === 'POST') {
                const id = `req_${fal.submitted.length + 1}`;
                fal.submitted.push({ endpoint: url.pathname.slice(1), body: JSON.parse(init.body), id });
                const app = url.pathname.split('/').slice(1, 3).join('/');
                return json(200, {
                    request_id: id,
                    status_url: `https://queue.fal.run/${app}/requests/${id}/status`,
                    response_url: `https://queue.fal.run/${app}/requests/${id}`,
                    cancel_url: `https://queue.fal.run/${app}/requests/${id}/cancel`,
                });
            }
            if (url.pathname.endsWith('/status')) {
                return json(200, fal.mode === 'error' ? { status: 'COMPLETED', error: 'boom', error_type: 'runner' } : { status: 'COMPLETED' });
            }
            return json(200, { images: [{ url: 'https://v3.fal.media/files/out.png', width: 992, height: 992, content_type: 'image/png' }], has_nsfw_concepts: [false] });
        }
        if (url.hostname === 'v3.fal.media') return new Response(png(992, 992), { status: 200 });
        if (url.hostname === 'api.razorpay.com') {
            if (url.pathname === '/v1/orders') {
                const b = JSON.parse(init.body);
                return json(200, { id: `order_${Object.keys(rzp.payments).length + 1}`, amount: b.amount, currency: b.currency });
            }
            const m = url.pathname.match(/^\/v1\/payments\/([^/]+)$/);
            if (m) return json(200, rzp.payments[m[1]]);
        }
        return realFetch(input, init);
    };
});

afterAll(async () => {
    global.fetch = realFetch;
    await db.pool.end();
});

async function drain() {
    for (let i = 0; i < 4; i += 1) {
        await db.query('UPDATE generation_jobs SET next_poll_at = now(), locked_until = NULL');
        await processor.runOnce();
    }
}

describe('catalogue', () => {
    test('lists enabled models only, with credit prices', async () => {
        const res = await request(app).get('/v1/catalog/models').expect(200);
        const ids = res.body.data.map((m) => m.id);
        expect(ids).toContain('flux-schnell');
        expect(ids).not.toContain('birefnet');
        expect(ids).not.toContain('trellis');
        const schnell = res.body.data.find((m) => m.id === 'flux-schnell');
        expect(schnell.available).toBe(true);
        expect(schnell.pricing).toEqual({ unit: 'megapixel', creditsPerUnit: 1 });
        expect(JSON.stringify(res.body)).not.toMatch(/fal-ai\//);
    });
});

describe('generation lifecycle', () => {
    const user = token('user-1');

    test('a verified user gets the monthly free grant once', async () => {
        const a = await request(app).get('/v1/me').set('Authorization', user).expect(200);
        expect(a.body.data.credits.available).toBe(30);
        const b = await request(app).get('/v1/me').set('Authorization', user).expect(200);
        expect(b.body.data.credits.available).toBe(30);
    });

    test('an unverified user gets no credits and cannot generate', async () => {
        const t = token('user-unverified', { emailVerified: false });
        const me = await request(app).get('/v1/me').set('Authorization', t).expect(200);
        expect(me.body.data.credits.available).toBe(0);
        const res = await request(app).post('/v1/generations').set('Authorization', t).send({ modelId: 'flux-schnell', params: { prompt: 'x' } });
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('EMAIL_UNVERIFIED');
    });

    test('estimate matches the published price', async () => {
        const res = await request(app).post('/v1/generations/estimate').set('Authorization', user)
            .send({ modelId: 'flux-dev', params: { prompt: 'a lighthouse', num_images: 2 } }).expect(200);
        // 2 images x 1 MP x $0.025 = $0.05 -> 10 credits at $0.005
        expect(res.body.data.credits).toBe(10);
    });

    test('rejects params the model does not accept', async () => {
        const res = await request(app).post('/v1/generations').set('Authorization', user)
            .send({ modelId: 'flux-schnell', params: { prompt: 'x', num_images: 9 } }).expect(400);
        expect(res.body.error.details.num_images).toBeDefined();
    });

    test('succeeds end to end and charges the reserved credits', async () => {
        const created = await request(app).post('/v1/generations').set('Authorization', user)
            .send({ modelId: 'flux-schnell', params: { prompt: 'a red fox in snow', aspect_ratio: '16:9' }, idempotencyKey: 'idem-fox-1' }).expect(202);
        expect(created.body.data.status).toBe('queued');
        expect(created.body.data.estimatedCredits).toBe(1);

        const replay = await request(app).post('/v1/generations').set('Authorization', user)
            .send({ modelId: 'flux-schnell', params: { prompt: 'a red fox in snow', aspect_ratio: '16:9' }, idempotencyKey: 'idem-fox-1' }).expect(200);
        expect(replay.body.data.id).toBe(created.body.data.id);

        await drain();
        const sent = fal.submitted.at(-1);
        expect(sent.endpoint).toBe('fal-ai/flux/schnell');
        expect(sent.body.image_size).toEqual({ width: 1328, height: 752 });

        const job = await request(app).get(`/v1/generations/${created.body.data.id}`).set('Authorization', user).expect(200);
        expect(job.body.data.status).toBe('succeeded');
        expect(job.body.data.chargedCredits).toBe(1);
        expect(job.body.data.outputs).toHaveLength(1);
        expect(job.body.data.outputs[0]).toMatchObject({ kind: 'image', width: 992, height: 992 });

        const file = await request(app).get(new URL(job.body.data.outputs[0].url).pathname).expect(200);
        expect(file.headers['content-type']).toBe('image/png');

        const me = await request(app).get('/v1/credits').set('Authorization', user).expect(200);
        expect(me.body.data.available).toBe(29);
        expect(me.body.data.held).toBe(0);
    });

    test('another user cannot read the job', async () => {
        const { rows: [j] } = await db.query('SELECT id FROM generation_jobs LIMIT 1');
        await request(app).get(`/v1/generations/${j.id}`).set('Authorization', token('user-2')).expect(404);
    });

    test('a provider failure returns the credits', async () => {
        fal.mode = 'error';
        const created = await request(app).post('/v1/generations').set('Authorization', user)
            .send({ modelId: 'flux-dev', params: { prompt: 'storm' } }).expect(202);
        await drain();
        fal.mode = 'ok';
        const job = await request(app).get(`/v1/generations/${created.body.data.id}`).set('Authorization', user).expect(200);
        expect(job.body.data.status).toBe('failed');
        const me = await request(app).get('/v1/credits').set('Authorization', user).expect(200);
        expect(me.body.data.available).toBe(29);
        const { rows } = await db.query("SELECT entry_type, amount FROM credit_ledger WHERE reservation_id = (SELECT reservation_id FROM generation_jobs WHERE id = $1) ORDER BY id", [created.body.data.id]);
        expect(rows.map((r) => [r.entry_type, Number(r.amount)])).toEqual([['reserve', -5], ['release', 5]]);
    });

    test('refuses when the balance is too low', async () => {
        const res = await request(app).post('/v1/generations').set('Authorization', user)
            .send({ modelId: 'kling-3-t2v', params: { prompt: 'a long cinematic shot', duration: '10' } }).expect(402);
        expect(res.body.error.code).toBe('INSUFFICIENT_CREDITS');
        expect(res.body.error.details.needed).toBe(280);
    });

    test('image-to-image prices from the uploaded image', async () => {
        const up = await request(app).post('/v1/uploads').set('Authorization', user).set('Content-Type', 'application/octet-stream')
            .set('X-Filename', 'source.png').send(png(2000, 1000)).expect(201);
        expect(up.body.data).toMatchObject({ kind: 'image', width: 2000, height: 1000 });
        const est = await request(app).post('/v1/generations/estimate').set('Authorization', user)
            .send({ modelId: 'flux-dev-i2i', params: { prompt: 'oil painting', image: { type: 'upload', id: up.body.data.id } } }).expect(200);
        // 2 MP x $0.03 = $0.06 -> 12 credits
        expect(est.body.data.credits).toBe(12);
        await request(app).post('/v1/generations/estimate').set('Authorization', token('user-2'))
            .send({ modelId: 'flux-dev-i2i', params: { prompt: 'x', image: { type: 'upload', id: up.body.data.id } } }).expect(400);
    });

    test('rejects uploads that are not real media', async () => {
        await request(app).post('/v1/uploads').set('Authorization', user).set('Content-Type', 'image/png')
            .send(Buffer.from('<html><script>alert(1)</script></html>')).expect(400);
    });
});

describe('developer API', () => {
    const user = token('dev-1');
    let key;

    test('a key can generate and is billed to its owner', async () => {
        await request(app).get('/v1/me').set('Authorization', user).expect(200);
        const created = await request(app).post('/v1/developer/keys').set('Authorization', user).send({ name: 'ci' }).expect(201);
        key = created.body.data.key;
        expect(key).toMatch(/^bv_live_/);
        const list = await request(app).get('/v1/developer/keys').set('Authorization', user).expect(200);
        expect(JSON.stringify(list.body)).not.toContain(key);

        const job = await request(app).post('/api/v1/generations').set('Authorization', `Bearer ${key}`)
            .send({ model: 'flux-schnell', input: { prompt: 'api test' } }).expect(202);
        await drain();
        const done = await request(app).get(`/api/v1/generations/${job.body.data.id}`).set('Authorization', `Bearer ${key}`).expect(200);
        expect(done.body.data.status).toBe('succeeded');
        const usage = await request(app).get('/v1/developer/usage').set('Authorization', user).expect(200);
        expect(usage.body.data.recent.length).toBeGreaterThan(0);
    });

    test('a revoked key stops working', async () => {
        const { body } = await request(app).get('/v1/developer/keys').set('Authorization', user);
        await request(app).delete(`/v1/developer/keys/${body.data[0].id}`).set('Authorization', user).expect(200);
        await request(app).get('/api/v1/models').set('Authorization', `Bearer ${key}`).expect(401);
    });

    test('webhook URLs pointing inside the network are refused', async () => {
        await request(app).post('/v1/developer/webhooks').set('Authorization', user).send({ url: 'https://127.0.0.1/hook' }).expect(400);
        await request(app).post('/v1/developer/webhooks').set('Authorization', user).send({ url: 'http://example.com/hook' }).expect(400);
    });
});

describe('billing', () => {
    const user = token('buyer-1');
    const rzpSig = (s) => crypto.createHmac('sha256', 'rzp_secret').update(s).digest('hex');

    test('a pack checkout grants credits once, however many confirmations arrive', async () => {
        const start = await request(app).post('/v1/billing/packs/checkout').set('Authorization', user).send({ pack: 'pack_500' }).expect(201);
        const { orderId } = start.body.data;
        rzp.payments.pay_1 = { id: 'pay_1', order_id: orderId, status: 'captured', amount: 29900, currency: 'INR' };

        await request(app).post('/v1/billing/packs/confirm').set('Authorization', user)
            .send({ orderId, paymentId: 'pay_1', signature: 'f'.repeat(64) }).expect(400);

        const ok = await request(app).post('/v1/billing/packs/confirm').set('Authorization', user)
            .send({ orderId, paymentId: 'pay_1', signature: rzpSig(`${orderId}|pay_1`) }).expect(200);
        expect(ok.body.data.creditsGranted).toBe(500);

        const event = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: rzp.payments.pay_1 } }, created_at: 1 });
        const whSig = crypto.createHmac('sha256', 'whsec_rzp').update(event).digest('hex');
        for (let i = 0; i < 2; i += 1) {
            await request(app).post('/v1/webhooks/razorpay').set('X-Razorpay-Signature', whSig).set('X-Razorpay-Event-Id', 'evt_1')
                .set('Content-Type', 'application/json').send(event).expect(200);
        }
        const credits = await request(app).get('/v1/credits').set('Authorization', user).expect(200);
        expect(credits.body.data.bySource.purchase).toBe(500);
    });

    test('a webhook with a bad signature is rejected', async () => {
        await request(app).post('/v1/webhooks/razorpay').set('X-Razorpay-Signature', 'nope').set('Content-Type', 'application/json').send('{}').expect(401);
    });

    test('an amount that does not match the order grants nothing', async () => {
        const start = await request(app).post('/v1/billing/packs/checkout').set('Authorization', user).send({ pack: 'pack_2000' }).expect(201);
        const { orderId } = start.body.data;
        rzp.payments.pay_2 = { id: 'pay_2', order_id: orderId, status: 'captured', amount: 100, currency: 'INR' };
        const res = await request(app).post('/v1/billing/packs/confirm').set('Authorization', user)
            .send({ orderId, paymentId: 'pay_2', signature: rzpSig(`${orderId}|pay_2`) }).expect(409);
        expect(res.body.error.code).toBe('AMOUNT_MISMATCH');
    });

    test('a subscription plan without a Razorpay plan id cannot be bought', async () => {
        const res = await request(app).post('/v1/billing/subscription').set('Authorization', user).send({ plan: 'creator' }).expect(503);
        expect(res.body.error.code).toBe('PLAN_NOT_CONNECTED');
    });
});

describe('admin', () => {
    test('only staff reach the console', async () => {
        await request(app).get('/v1/admin/overview').set('Authorization', token('user-1')).expect(403);
        const res = await request(app).get('/v1/admin/overview').set('Authorization', token('admin-subject', { businesses: { ai: 'admin' } })).expect(200);
        expect(res.body.data.users.total).toBeGreaterThan(0);
    });

    test('credit adjustments are audited and idempotent', async () => {
        const admin = token('admin-subject', { businesses: { ai: 'admin' } });
        const { rows: [u] } = await db.query("SELECT id FROM users WHERE platform_subject = 'user-1'");
        const body = { delta: 50, reason: 'goodwill', idempotencyKey: 'adj-0001', validDays: 30 };
        await request(app).post(`/v1/admin/users/${u.id}/credits`).set('Authorization', admin).send(body).expect(200);
        await request(app).post(`/v1/admin/users/${u.id}/credits`).set('Authorization', admin).send(body).expect(409);
        const { rows } = await db.query("SELECT COUNT(*)::int AS n FROM audit_logs WHERE action = 'credits.adjust' AND target_id = $1", [u.id]);
        expect(rows[0].n).toBe(1);
    });

    test('an unpriced model can be priced and switched on', async () => {
        const admin = token('admin-subject', { businesses: { ai: 'admin' } });
        await request(app).patch('/v1/admin/models/birefnet').set('Authorization', admin).send({ enabled: true, creditsOverride: 2 }).expect(200);
        const res = await request(app).get('/v1/catalog/models/birefnet').expect(200);
        expect(res.body.data).toMatchObject({ available: true, pricing: { unit: 'request', creditsPerUnit: 2 } });
    });
});

describe('staff roles come from the central grant', () => {
    const as = (business, extra = {}) => token(`staff-${business ?? 'none'}-${Math.random()}`, { businesses: business ? { ai: business } : undefined, ...extra });

    test('each role reaches exactly its own sections', async () => {
        const viewer = as('viewer');
        await request(app).get('/v1/admin/overview').set('Authorization', viewer).expect(200);
        await request(app).get('/v1/admin/users').set('Authorization', viewer).expect(403);

        const support = as('support');
        await request(app).get('/v1/admin/users').set('Authorization', support).expect(200);
        await request(app).get('/v1/admin/payments').set('Authorization', support).expect(403);

        const finance = as('finance');
        await request(app).get('/v1/admin/payments').set('Authorization', finance).expect(200);
        await request(app).get('/v1/admin/models').set('Authorization', finance).expect(403);

        const moderator = as('moderator');
        await request(app).get('/v1/admin/moderation/outputs').set('Authorization', moderator).expect(200);
        await request(app).get('/v1/admin/plans').set('Authorization', moderator).expect(403);

        await request(app).get('/v1/admin/models').set('Authorization', as('admin')).expect(200);
    });

    test('a grant for another business gives nothing here', async () => {
        await request(app).get('/v1/admin/overview').set('Authorization', token('trade-ops', { businesses: { trade: 'admin' } })).expect(403);
    });

    test('a company super_admin is always an admin', async () => {
        await request(app).get('/v1/admin/models').set('Authorization', token('owner', { roles: ['super_admin'] })).expect(200);
    });

    test('an old local role row no longer grants anything', async () => {
        const sub = 'legacy-local-admin';
        await request(app).get('/v1/me').set('Authorization', token(sub)).expect(200);
        await db.query("INSERT INTO user_roles (user_id, role) SELECT id, 'admin' FROM users WHERE platform_subject = $1", [sub]);
        await request(app).get('/v1/admin/overview').set('Authorization', token(sub)).expect(403);
    });

    test('/me reports the role so the web app can show the console', async () => {
        const res = await request(app).get('/v1/me').set('Authorization', as('finance')).expect(200);
        expect(res.body.data.roles).toEqual(['finance']);
    });
});
