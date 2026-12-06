'use strict';
const request = require('supertest');
const app = require('../../app');
const config = require('../../config/appConfig');
const { pool, query, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const billing = require('../../service/billing');
const sites = require('../../service/sites');
const audits = require('../../service/audits');
const customers = require('../../service/customers');
const workspaces = require('../../service/workspaces');

let a, b;
const me = { userId: '10', email: 'a@example.com' };
beforeAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await migrate({ log: () => {} });
    a = await workspaces.create('Alpha', me);
    b = await workspaces.create('Beta', { userId: '20', email: 'b@example.com' });
});
afterAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await pool.end();
});

let sent;
const paymentService = (ref = 'order_live_1') => async (url, init) => {
    sent = { url, headers: init.headers, body: JSON.parse(init.body) };
    return { ok: true, status: 201, json: async () => ({ id: 'pay-1', providerRef: ref, clientParams: { key: 'pk' } }) };
};
const buy = (input, fetcher = paymentService()) => inWorkspace(a, () => billing.checkout({ plan: 'agency', period: 'month', provider: 'razorpay', ...input }, me, fetcher));
const confirm = (orderId, over = {}) => request(app).post('/v1/billing/fulfill').set('x-internal-secret', 'test-internal-secret')
    .send({ metadata: { orderId }, amountMinor: 4900, currency: 'USD', provider: 'razorpay', providerRef: 'order_live_1', ...over });
const plan = async (w = a) => (await pool.query('SELECT plan, plan_until, max_sites FROM workspaces WHERE id = $1', [w.id])).rows[0];

test('the price comes from our list and goes to the central payment service', async () => {
    const started = await buy({});
    expect(sent.url).toContain('/v1/gateway/payments?site=rankdesk');
    expect(sent.body).toMatchObject({ amount: 4900, currency: 'USD', provider: 'razorpay', metadata: { fulfillTarget: 'rankdesk', orderId: started.orderId } });
    expect((await plan()).plan).toBe('free');
    await expect(buy({ plan: '__proto__' })).rejects.toThrow('does not exist');
    await expect(buy({ provider: 'paypal' })).rejects.toThrow('not switched on');
    // No exchange rate set, so the rupee-only provider is not offered.
    await expect(buy({ provider: 'cashfree' })).rejects.toThrow('not switched on');
    await expect(buy({}, paymentService('order_mock_abc'))).rejects.toThrow('not set up with real keys');
});

test('PayPal gets return addresses, is told apart, and only the workspace\'s own order can be captured', async () => {
    config.email = { serviceUrl: '', appUrl: 'https://seo.example' };
    config.billing.providers = ['razorpay', 'paypal'];
    const started = await buy({ provider: 'paypal' });
    expect(sent.body.provider).toBe('paypal');
    expect(sent.body.metadata.returnUrl).toBe('https://seo.example/billing?paid=check&provider=paypal');
    const calls = [];
    const central = async (url) => { calls.push(url); return { ok: true, status: 200, json: async () => ({}) }; };
    await expect(inWorkspace(b, () => billing.paypalReturn(started.providerOrderId, central))).rejects.toThrow('not one of this workspace');
    await expect(inWorkspace(a, () => billing.paypalReturn('nobody', central))).rejects.toThrow('not one of this workspace');
    await inWorkspace(a, () => billing.paypalReturn(started.providerOrderId, central));
    expect(calls).toEqual([`${config.billing.serviceUrl}/v1/gateway/payments/by-ref/paypal/${started.providerOrderId}/capture?site=rankdesk`]);
    await expect(inWorkspace(a, () => billing.paypalReturn(started.providerOrderId, async () => ({ ok: false, status: 409, json: async () => ({ message: 'The buyer has not approved this PayPal order yet' }) })))).rejects.toThrow('not been approved');
    config.billing.providers = ['razorpay', 'cashfree'];
});

test('only a matching confirmation from the payment service starts the plan', async () => {
    const { orderId } = await buy({});
    await request(app).post('/v1/billing/fulfill').send({ metadata: { orderId } }).expect(401);
    await request(app).post('/v1/billing/fulfill').set('x-internal-secret', 'guess').send({ metadata: { orderId } }).expect(401);
    await confirm('not-an-order').expect(400);
    const short = (await buy({})).orderId;
    await confirm(short, { amountMinor: 100 }).expect(400);
    await confirm(short, { amountMinor: 100 }).expect(400);
    expect((await plan()).plan).toBe('free');
    await confirm(orderId).expect(200);
    const first = await plan();
    expect(first).toMatchObject({ plan: 'agency', max_sites: 15 });
    // Delivered twice, applied once.
    expect((await confirm(orderId).expect(200)).body.duplicate).toBe(true);
    expect((await plan()).plan_until).toEqual(first.plan_until);
});

test('renewing adds time, and a smaller plan waits for the term to end', async () => {
    const before = (await plan()).plan_until;
    const { orderId } = await buy({});
    await confirm(orderId).expect(200);
    expect(Math.round(((await plan()).plan_until - before) / 86_400_000)).toBe(30);
    await expect(buy({ plan: 'owner' })).rejects.toThrow('smaller plan');
    const now = new Date('2027-01-01T00:00:00Z');
    // 30 unused Business days are worth 30 * 19/99 Agency Pro days.
    const end = billing.termEnd({ plan: 'owner', until: new Date('2027-01-31T00:00:00Z') }, 'agencyPro', 'month', now);
    expect((end - now) / 86_400_000).toBeCloseTo(30 + 30 * 19 / 99, 3);
});

test('a customer sees only their own orders and cannot write them', async () => {
    await inWorkspace(b, async () => {
        expect((await billing.overview()).orders).toEqual([]);
        await expect(query("UPDATE billing_orders SET status = 'paid'")).rejects.toThrow('permission denied');
        await expect(query("UPDATE workspaces SET plan = 'agencyPro'")).rejects.toThrow('permission denied');
    });
    expect((await inWorkspace(a, () => billing.overview())).orders.length).toBeGreaterThan(1);
});

test('a refund goes through the central service once and takes the time back', async () => {
    const { orderId } = await buy({});
    await confirm(orderId).expect(200);
    const before = (await plan()).plan_until;
    const calls = [];
    const refused = async () => ({ ok: false, status: 422 });
    await expect(customers.refund(orderId, '1', refused)).rejects.toThrow('refused');
    expect((await plan()).plan_until).toEqual(before);
    const accepted = async (url, init) => { calls.push({ url, key: init.headers['idempotency-key'] }); return { ok: true, status: 200 }; };
    const results = await Promise.allSettled([customers.refund(orderId, '1', accepted), customers.refund(orderId, '1', accepted)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain('/v1/gateway/payments/pay-1/refund?site=rankdesk');
    expect(Math.round((before - (await plan()).plan_until) / 86_400_000)).toBe(30);
    expect((await confirm(orderId).expect(200)).body.duplicate).toBe(true);
    const lost = (await buy({})).orderId;
    await confirm(lost).expect(200);
    await expect(customers.refund(lost, '1', async () => { throw new Error('timeout'); })).rejects.toThrow('No answer');
    await expect(customers.refund(lost, '1', accepted)).rejects.toThrow('refunding');
    const seen = await customers.list();
    expect(seen.workspaces.map((w) => w.name).sort()).toEqual(['Alpha', 'Beta']);
    expect(seen.orders.find((o) => o.id === orderId).status).toBe('refunded');
});

test('only the company sees the customer list', async () => {
    const outsider = await request(app).get('/v1/customers').expect(401);
    expect(outsider.body.success).toBe(false);
});

test('a finished plan returns to free without deleting anything', async () => {
    const first = await inWorkspace(a, () => sites.create({ name: 'One', url: 'one.example.com' }));
    const second = await inWorkspace(a, () => sites.create({ name: 'Two', url: 'two.example.com' }));
    await pool.query('UPDATE sites SET verified_at = now()');
    await pool.query("UPDATE workspaces SET plan_until = now() - interval '1 minute' WHERE id = $1", [a.id]);
    await billing.expire();
    expect(await plan()).toMatchObject({ plan: 'free', max_sites: config.signup.sites });
    await inWorkspace(a, async () => {
        expect(await sites.list()).toHaveLength(2);
        await audits.request(first.id, '10');
        await expect(audits.request(second.id, '10')).rejects.toThrow('does not cover');
    });
});
