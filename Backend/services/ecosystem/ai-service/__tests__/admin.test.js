'use strict';
const { token } = require('./auth');

process.env.FAL_KEY = 'test-fal-key';
process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_GENERATE_PER_MIN = '1000';

const request = require('supertest');
const { db, resetSchema, openForCustomers } = require('./helpers');
const app = require('../index');
const wallet = require('../service/wallet');

const as = (t) => ({
    get: (url) => request(app).get(url).set('Authorization', t),
    post: (url, body) => request(app).post(url).set('Authorization', t).send(body),
});
const staff = (role) => token(`staff-${role}`, { businesses: { ai: role } });
const CUSTOMER = token('report-customer');
const A = '/v1/admin';
let customerId;

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
    customerId = (await as(CUSTOMER).get('/v1/me').expect(200)).body.data.userId;
    await db.tx((c) => wallet.grant(c, { userId: customerId, credits: 100, source: 'purchase', originRef: 'p:1', reason: 'test' }));
    await db.query("INSERT INTO payments (user_id, provider, purpose, reference, provider_order_id, provider_payment_id, amount_minor, currency, status, credits_granted) VALUES ($1, 'razorpay', 'credit_pack', 'pack_500', 'o1', 'p1', 29900, 'INR', 'captured', 500)", [customerId]);
    await as(CUSTOMER).post('/v1/generations', { modelId: 'flux-schnell', params: { prompt: 'secret prompt text' } }).expect(202);
    await as(CUSTOMER).post('/v1/generations', { modelId: 'auto', task: 'text_to_image', mode: 'lowest_cost', params: { prompt: 'another' } }).expect(202);
});
afterAll(() => db.pool.end());

describe('who may see what', () => {
    test.each([
        ['/reports/wallets', ['finance'], ['support', 'moderator', 'viewer']],
        ['/reports/customers', ['finance'], ['support', 'moderator', 'viewer']],
        ['/reports/products', ['finance'], ['support', 'viewer']],
        ['/teams', ['support', 'finance'], ['viewer']],
        ['/workflow-runs', ['support', 'moderator'], ['viewer']],
        ['/moderation/reports', ['moderator'], ['support', 'finance', 'viewer']],
        ['/audit', [], ['finance', 'support', 'moderator', 'viewer']],
    ])('%s', async (path, allowed, refused) => {
        for (const role of [...allowed, 'admin']) await as(staff(role)).get(`${A}${path}`).expect(200);
        for (const role of refused) await as(staff(role)).get(`${A}${path}`).expect(403);
        await as(CUSTOMER).get(`${A}${path}`).expect(403);
    });
});

describe('money reports', () => {
    test('wallet report balances against the ledger, and says when it does not', async () => {
        const w = (await as(staff('finance')).get(`${A}/reports/wallets`).expect(200)).body.data;
        expect(w.reconciliation).toEqual({ balanced: true, mismatches: [] });
        expect(w.held.reservations).toBe(2);
        expect(w.outstanding.find((o) => o.source === 'purchase').credits).toBeGreaterThan(0);
        await db.query("UPDATE credit_buckets SET remaining = remaining - 7 WHERE user_id = $1 AND source = 'purchase'", [customerId]);
        const broken = (await as(staff('finance')).get(`${A}/reports/wallets`).expect(200)).body.data.reconciliation;
        expect(broken.balanced).toBe(false);
        expect(broken.mismatches[0]).toMatchObject({ userId: customerId });
        expect(broken.mismatches[0].buckets - broken.mismatches[0].ledger).toBe(-7);
        await db.query("UPDATE credit_buckets SET remaining = remaining + 7 WHERE user_id = $1 AND source = 'purchase'", [customerId]);
    });

    test('customer margin stays empty until an exchange rate is entered', async () => {
        const read = async () => (await as(staff('finance')).get(`${A}/reports/customers`).expect(200)).body.data.customers.find((c) => c.userId === customerId);
        expect(await read()).toMatchObject({ revenueInrMinor: 29900, jobs: 2, contributionInrMinor: null });
        await as(staff('admin')).post(`${A}/users/${customerId}/notes`, { body: 'x1' }).expect(201);
        await request(app).patch(`${A}/settings`).set('Authorization', staff('admin')).send({ usd_inr_rate: 90 }).expect(200);
        expect((await read()).contributionInrMinor).toBeLessThanOrEqual(29900);
    });

    test('work is attributed to the product it came from', async () => {
        const p = (await as(staff('finance')).get(`${A}/reports/products`).expect(200)).body.data;
        expect(p.generation.map((g) => g.product).sort()).toEqual(['smart_select', 'studio']);
    });
});

describe('support', () => {
    test('a timeline shows what happened without the customer\'s prompts', async () => {
        const res = await as(staff('support')).get(`${A}/users/${customerId}/timeline`).expect(200);
        expect(res.body.data.events.map((e) => e.kind)).toEqual(expect.arrayContaining(['generation', 'payment', 'credits']));
        expect(JSON.stringify(res.body)).not.toContain('secret prompt text');
    });

    test('notes are kept per customer and go when their data is erased', async () => {
        await as(staff('support')).post(`${A}/users/${customerId}/notes`, { body: 'Asked about invoices.' }).expect(201);
        expect((await as(staff('support')).get(`${A}/users/${customerId}/notes`).expect(200)).body.data[0].body).toBe('Asked about invoices.');
        await db.query("UPDATE generation_jobs SET status = 'canceled' WHERE user_id = $1", [customerId]);
        await as(CUSTOMER).post('/v1/me/erase', { confirm: 'DELETE MY DATA' }).expect(200);
        expect((await db.query('SELECT 1 FROM support_notes WHERE user_id = $1', [customerId])).rows).toHaveLength(0);
    });

    test('audit entries can be searched', async () => {
        const rows = (await as(staff('admin')).get(`${A}/audit?action=support.`).expect(200)).body.data;
        expect(rows.length).toBeGreaterThan(0);
        expect(rows.every((r) => r.action.startsWith('support.'))).toBe(true);
        await as(staff('admin')).get(`${A}/audit?action=%27%3B--`).expect(400);
    });
});
