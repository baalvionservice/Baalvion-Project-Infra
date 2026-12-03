'use strict';
const crypto = require('node:crypto');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.JWT_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' });

const request = require('supertest');
const { db, resetSchema } = require('./helpers');
const app = require('../index');
const storage = require('../service/storage');
const receipts = require('../service/receipts');
const privacy = require('../service/privacy');
const { cell } = require('../utils/csv');

function token(sub, { businesses, roles = [] } = {}) {
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const head = enc({ alg: 'RS256', typ: 'JWT' });
    const body = enc({ sub, iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 600, jti: crypto.randomUUID(), sid: 's', org_id: 'o', email_verified: true, roles, permissions: [], ...(businesses ? { businesses } : {}) });
    return `Bearer ${head}.${body}.${crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
}

async function userWithPayment(sub, { amount = 49900, status = 'captured', createdAt = new Date() } = {}) {
    await request(app).get('/v1/me').set('Authorization', token(sub)).expect(200);
    const { rows: [u] } = await db.query('SELECT id FROM users WHERE platform_subject = $1', [sub]);
    const { rows: [p] } = await db.query(
        `INSERT INTO payments (user_id, provider, purpose, reference, provider_order_id, provider_payment_id, amount_minor, currency, status, credits_granted, created_at)
         VALUES ($1, 'razorpay', 'credit_pack', 'pack_500', $2, $3, $4, 'INR', $5, 500, $6) RETURNING id`,
        [u.id, `order_${crypto.randomUUID()}`, `pay_${crypto.randomUUID().slice(0, 12)}`, amount, status, createdAt],
    );
    return { userId: u.id, paymentId: p.id };
}

beforeAll(resetSchema);
afterAll(() => db.pool.end());

describe('receipts', () => {
    test('financial year runs April to March in IST', () => {
        expect(receipts.fiscalYear('2026-03-31T18:29:59Z')).toBe('2025-26');
        expect(receipts.fiscalYear('2026-03-31T18:30:00Z')).toBe('2026-27');
        expect(receipts.fiscalYear('2027-01-15T00:00:00Z')).toBe('2026-27');
    });

    test('tax is split out of the inclusive price exactly, in paise', () => {
        const inter = receipts.splitInclusive(49900, 1800, false);
        expect(inter).toEqual({ taxable: 42288, igst: 7612, cgst: 0, sgst: 0, totalTax: 7612 });
        const intra = receipts.splitInclusive(49900, 1800, true);
        expect(intra.cgst + intra.sgst).toBe(7612);
        expect(intra.taxable + intra.cgst + intra.sgst).toBe(49900);
    });

    test('concurrent downloads get distinct, sequential numbers that never change', async () => {
        const created = await Promise.all(Array.from({ length: 10 }, (_, i) => userWithPayment(`rcpt-${i}`, { createdAt: new Date('2026-11-20T10:00:00Z') })));
        const first = await Promise.all(created.map((c) => receipts.pdfFor(c.paymentId)));
        const numbers = first.map((r) => r.number).sort();
        expect(new Set(numbers).size).toBe(10);
        expect(numbers[0]).toBe('BAI/2026-27/000001');
        expect(numbers[9]).toBe('BAI/2026-27/000010');
        const again = await receipts.pdfFor(created[3].paymentId);
        expect(again.number).toBe(first[3].number);
        expect(first[0].pdf.subarray(0, 5).toString()).toBe('%PDF-');
    });

    test('a user downloads only their own receipt, and only once paid', async () => {
        const mine = await userWithPayment('rcpt-owner');
        const res = await request(app).get(`/v1/billing/payments/${mine.paymentId}/receipt`).set('Authorization', token('rcpt-owner')).expect(200);
        expect(res.headers['content-type']).toBe('application/pdf');
        await request(app).get(`/v1/billing/payments/${mine.paymentId}/receipt`).set('Authorization', token('someone-else')).expect(404);
        const pending = await userWithPayment('rcpt-pending', { status: 'created' });
        await request(app).get(`/v1/billing/payments/${pending.paymentId}/receipt`).set('Authorization', token('rcpt-pending')).expect(409);
    });

    test('billing profile rejects an invalid GSTIN and stores a valid one', async () => {
        const t = token('gst-user');
        await request(app).put('/v1/billing/profile').set('Authorization', t).send({ gstin: 'NOTAGSTIN' }).expect(400);
        const res = await request(app).put('/v1/billing/profile').set('Authorization', t).send({ legalName: 'Acme Studio LLP', gstin: '27aapfu0939f1zv' }).expect(200);
        expect(res.body.data).toMatchObject({ legalName: 'Acme Studio LLP', gstin: '27AAPFU0939F1ZV', stateCode: '27' });
    });
});

describe('data protection', () => {
    test('export contains the person\'s records and is rate limited', async () => {
        const { paymentId } = await userWithPayment('exporter');
        const t = token('exporter');
        const res = await request(app).get('/v1/me/export').set('Authorization', t).expect(200);
        expect(res.headers['content-disposition']).toMatch(/attachment/);
        expect(res.body.payments.map((p) => p.id)).toContain(paymentId);
        expect(res.body.controller).toBe('Baalvion Industries Private Limited');
        await request(app).get('/v1/me/export').set('Authorization', t).expect(429);
    });

    test('erasure needs the exact phrase', async () => {
        await request(app).post('/v1/me/erase').set('Authorization', token('careful')).send({ confirm: 'delete my data' }).expect(400);
    });

    test('erasure is refused while a subscription would still renew', async () => {
        const { userId } = await userWithPayment('subscriber');
        await db.query("INSERT INTO subscriptions (user_id, plan_code, provider, provider_subscription_id, status) VALUES ($1, 'creator', 'razorpay', 'sub_x', 'active')", [userId]);
        const res = await request(app).post('/v1/me/erase').set('Authorization', token('subscriber')).send({ confirm: 'DELETE MY DATA' }).expect(409);
        expect(res.body.error.code).toBe('SUBSCRIPTION_ACTIVE');
    });

    test('erasure removes content and identity, keeps the books, and a later sign-in starts fresh', async () => {
        const sub = 'to-erase';
        const { userId, paymentId } = await userWithPayment(sub);
        const t = token(sub);
        await db.query("INSERT INTO credit_buckets (user_id, source, granted, remaining, origin_ref) VALUES ($1, 'purchase', 500, 500, 'p1')", [userId]);
        const key = `uploads/${userId}/x.png`;
        await storage.put(key, Buffer.from('png'), 'image/png');
        await db.query("INSERT INTO uploads (user_id, storage_key, content_type, bytes, sha256, kind) VALUES ($1, $2, 'image/png', 3, 'x', 'image')", [userId, key]);
        await db.query(`INSERT INTO generation_jobs (user_id, model_id, category, task, status, input, provider, provider_model_id, estimated_credits)
                        VALUES ($1, 'flux-schnell', 'image', 'text_to_image', 'succeeded', '{"params":{"prompt":"my private idea"}}', 'fal', 'x', 1)`, [userId]);
        await request(app).put('/v1/billing/profile').set('Authorization', t).send({ legalName: 'Private Person' }).expect(200);

        await request(app).post('/v1/me/erase').set('Authorization', t).send({ confirm: 'DELETE MY DATA' }).expect(200);

        const { rows: [u] } = await db.query('SELECT platform_subject, status, erased_at FROM users WHERE id = $1', [userId]);
        expect(u.platform_subject).toMatch(/^erased:/);
        expect(u.erased_at).not.toBeNull();
        const { rows: jobs } = await db.query('SELECT input FROM generation_jobs WHERE user_id = $1', [userId]);
        expect(JSON.stringify(jobs)).not.toContain('my private idea');
        expect((await db.query('SELECT 1 FROM uploads WHERE user_id = $1', [userId])).rows).toHaveLength(0);
        expect((await db.query('SELECT 1 FROM billing_profiles WHERE user_id = $1', [userId])).rows).toHaveLength(0);
        await expect(storage.read(key)).rejects.toThrow();
        expect((await db.query('SELECT 1 FROM payments WHERE id = $1', [paymentId])).rows).toHaveLength(1);
        const { rows: [bal] } = await db.query('SELECT COALESCE(SUM(remaining),0)::int AS n FROM credit_buckets WHERE user_id = $1', [userId]);
        expect(bal.n).toBe(0);

        const fresh = await request(app).get('/v1/me').set('Authorization', t).expect(200);
        expect(fresh.body.data.userId).not.toBe(userId);
        expect(await privacy.drainDeletions()).toBe(0);
    });
});

describe('staff tools', () => {
    const as = (role) => token(`staff-${role}`, { businesses: { ai: role } });

    test('CSV cells that a spreadsheet would execute are neutralised', () => {
        expect(cell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
        expect(cell('+1')).toBe("'+1");
        expect(cell('a,b')).toBe('"a,b"');
        expect(cell(null)).toBe('');
    });

    test('exports are role-gated and audited', async () => {
        const q = '?from=2026-01-01T00:00:00Z&to=2027-01-01T00:00:00Z';
        await request(app).get('/v1/admin/exports/payments.csv?from=2020-01-01T00:00:00Z&to=2030-01-01T00:00:00Z').set('Authorization', as('finance')).expect(400);
        const res = await request(app).get(`/v1/admin/exports/payments.csv${q}`).set('Authorization', as('finance')).expect(200);
        expect(res.text.split('\r\n')[0]).toContain('id,user_id,purpose');
        await request(app).get(`/v1/admin/exports/payments.csv${q}`).set('Authorization', as('support')).expect(403);
        await request(app).get(`/v1/admin/exports/users.csv${q}`).set('Authorization', as('support')).expect(200);
        await request(app).get('/v1/admin/exports/jobs.csv?from=2026-01-01T00:00:00Z&to=2020-01-01T00:00:00Z').set('Authorization', as('support')).expect(400);
        const { rows } = await db.query("SELECT COUNT(*)::int AS n FROM audit_logs WHERE action = 'export.csv'");
        expect(rows[0].n).toBeGreaterThanOrEqual(2);
    });

    test('usage is zero-filled per day and hides revenue from support', async () => {
        const fin = await request(app).get('/v1/admin/usage?days=7').set('Authorization', as('finance')).expect(200);
        expect(fin.body.data).toHaveLength(7);
        expect(fin.body.data[0]).toHaveProperty('revenueMinor');
        const sup = await request(app).get('/v1/admin/usage?days=7').set('Authorization', as('support')).expect(200);
        expect(sup.body.data[0]).not.toHaveProperty('revenueMinor');
    });

    test('generation detail shows the job, its outputs and its credit movements', async () => {
        const { rows: [u] } = await db.query("SELECT id FROM users WHERE platform_subject = 'exporter'");
        const { rows: [j] } = await db.query(`INSERT INTO generation_jobs (user_id, model_id, category, task, status, input, provider, provider_model_id, estimated_credits, error_code)
            VALUES ($1, 'flux-dev', 'image', 'text_to_image', 'failed', '{"params":{"prompt":"x"}}', 'fal', 'fal-ai/flux/dev', 5, 'PROVIDER_FAILED') RETURNING id`, [u.id]);
        const res = await request(app).get(`/v1/admin/jobs/${j.id}`).set('Authorization', as('support')).expect(200);
        expect(res.body.data.job).toMatchObject({ status: 'failed', errorCode: 'PROVIDER_FAILED', providerModelId: 'fal-ai/flux/dev' });
        await request(app).get(`/v1/admin/jobs/${j.id}`).set('Authorization', as('viewer')).expect(403);
    });

    test('a user sees their own daily usage', async () => {
        const res = await request(app).get('/v1/me/usage?days=14').set('Authorization', token('exporter')).expect(200);
        expect(res.body.data).toHaveLength(14);
    });
});
