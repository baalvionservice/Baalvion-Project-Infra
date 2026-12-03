'use strict';
// US-dollar credit packs through PayPal, against a stand-in that behaves like its Orders API.
// PayPal has not been called.
const { token } = require('./auth');

process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.PAYPAL_CLIENT_ID = 'client';
process.env.PAYPAL_CLIENT_SECRET = 'secret';
process.env.PAYPAL_WEBHOOK_ID = 'WH-1';

const request = require('supertest');
const { db, resetSchema } = require('./helpers');
const app = require('../index');
const wallet = require('../service/wallet');
const international = require('../billing/international');

const ADMIN = token('intl-admin', { businesses: { ai: 'admin' } });
const BUYER = token('intl-buyer');
const OTHER = token('intl-other');
const as = (t) => ({
    get: (url) => request(app).get(`/v1${url}`).set('Authorization', t),
    post: (url, body) => request(app).post(`/v1${url}`).set('Authorization', t).send(body),
    patch: (url, body) => request(app).patch(`/v1${url}`).set('Authorization', t).send(body),
});

const orders = new Map();
let serial = 0;
let tamper = null;
let genuine = true;
const sent = [];
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const realFetch = global.fetch;

function view(o) {
    const unit = { ...o.unit };
    if (o.status === 'COMPLETED') unit.payments = { captures: [{ id: `CAP-${o.id}`, status: 'COMPLETED', amount: tamper || unit.amount, custom_id: unit.custom_id }] };
    return { id: o.id, status: o.status, purchase_units: [unit], links: [{ rel: 'payer-action', href: `https://www.sandbox.paypal.com/checkoutnow?token=${o.id}` }] };
}

async function fake(input, init = {}) {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (url.hostname !== 'api-m.sandbox.paypal.com') return realFetch(input, init);
    const body = typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : null;
    sent.push({ path: url.pathname, body, headers: init.headers });
    if (url.pathname === '/v1/oauth2/token') return json(200, { access_token: 'at', expires_in: 3600 });
    if (url.pathname === '/v2/checkout/orders') {
        serial += 1;
        const o = { id: `ORDER${serial}`, status: 'CREATED', unit: body.purchase_units[0] };
        orders.set(o.id, o);
        return json(201, view(o));
    }
    if (url.pathname === '/v1/notifications/verify-webhook-signature') return json(200, { verification_status: genuine ? 'SUCCESS' : 'FAILURE' });
    if (url.pathname.startsWith('/v2/payments/captures/')) return json(201, { id: `REF-${url.pathname.split('/')[4]}`, status: 'COMPLETED' });
    const [, , , , id, action] = url.pathname.split('/');
    const o = orders.get(id);
    if (!o) return json(404, { name: 'RESOURCE_NOT_FOUND' });
    if (action === 'capture') {
        if (o.status === 'CREATED') return json(422, { details: [{ issue: 'ORDER_NOT_APPROVED' }] });
        if (o.status === 'COMPLETED') return json(422, { details: [{ issue: 'ORDER_ALREADY_CAPTURED' }] });
        o.status = 'COMPLETED';
    }
    return json(200, view(o));
}

let userId;
const balance = async () => (await wallet.summary(db, userId)).available;
const approve = (id) => { orders.get(id).status = 'APPROVED'; };
const orderFrom = (url) => new URL(url).searchParams.get('token');
const buy = async () => orderFrom((await as(BUYER).post('/billing/paypal/checkout', { pack: 'pack_500' }).expect(201)).body.data.approvalUrl);
const hook = (event) => request(app).post('/v1/webhooks/paypal').set({ 'paypal-auth-algo': 'a', 'paypal-cert-url': 'https://api.paypal.com/c', 'paypal-transmission-id': 't', 'paypal-transmission-sig': 's', 'paypal-transmission-time': 'now' }).send(event);

beforeAll(async () => {
    await resetSchema();
    global.fetch = fake;
    await as(ADMIN).get('/me').expect(200);
    userId = (await as(BUYER).get('/me').expect(200)).body.data.userId;
});
afterAll(async () => { global.fetch = realFetch; await db.pool.end(); });
beforeEach(() => { sent.length = 0; tamper = null; genuine = true; });

test('a pack is not sold abroad until finance sets a price', async () => {
    const pack = (await request(app).get('/v1/billing/catalogue').expect(200)).body.data.packs.find((p) => p.code === 'pack_500');
    expect(pack.usdPriceMinor).toBeNull();
    await as(BUYER).post('/billing/paypal/checkout', { pack: 'pack_500' }).expect(404);
    await as(ADMIN).patch('/admin/packs/pack_500', { usdPriceMinor: 50 }).expect(400);
    await as(ADMIN).patch('/admin/packs/pack_500', { usdPriceMinor: 499 }).expect(200);
});

test('buy, approve, return: credits are granted once, for the right amount', async () => {
    const before = await balance();
    const order = await buy();
    const created = sent.find((s) => s.path === '/v2/checkout/orders').body;
    expect(created.purchase_units[0].amount).toEqual({ currency_code: 'USD', value: '4.99' });
    await as(BUYER).post('/billing/paypal/confirm', { orderId: order }).expect(400);
    approve(order);
    await as(OTHER).post('/billing/paypal/confirm', { orderId: order }).expect(404);
    expect((await as(BUYER).post('/billing/paypal/confirm', { orderId: order }).expect(200)).body.data).toEqual({ status: 'captured', creditsGranted: 500 });
    await as(BUYER).post('/billing/paypal/confirm', { orderId: order }).expect(200);
    await hook({ id: 'EVT-1', event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { supplementary_data: { related_ids: { order_id: order } } } }).expect(200);
    expect(await balance()).toBe(before + 500);
});

test('money that does not match the quote grants nothing', async () => {
    const before = await balance();
    const order = await buy();
    approve(order);
    tamper = { currency_code: 'USD', value: '0.01' };
    await as(BUYER).post('/billing/paypal/confirm', { orderId: order }).expect(409);
    expect(await balance()).toBe(before);
});

test('a forged webhook is refused', async () => {
    genuine = false;
    await hook({ id: 'EVT-2', event_type: 'CHECKOUT.ORDER.APPROVED', resource: { id: 'ORDER1' } }).expect(401);
    await request(app).post('/v1/webhooks/paypal').send({ id: 'EVT-3' }).expect(401);
});

test('approved but never returned: the notification, or the worker, finishes it', async () => {
    const before = await balance();
    const first = await buy();
    approve(first);
    await hook({ id: 'EVT-4', event_type: 'CHECKOUT.ORDER.APPROVED', resource: { id: first } }).expect(200);
    expect(await balance()).toBe(before + 500);
    const second = await buy();
    approve(second);
    await db.query("UPDATE payments SET created_at = now() - interval '10 minutes', updated_at = now() - interval '10 minutes' WHERE provider_order_id = $1", [second]);
    expect(await international.reconcile()).toMatchObject({ fulfilled: 1, errors: 0 });
    expect(await balance()).toBe(before + 1000);
});

test('a refund from the console goes to PayPal and takes the unspent credits back', async () => {
    const order = await buy();
    approve(order);
    await as(BUYER).post('/billing/paypal/confirm', { orderId: order }).expect(200);
    const { rows: [p] } = await db.query('SELECT id FROM payments WHERE provider_order_id = $1', [order]);
    const before = await balance();
    await as(ADMIN).post(`/admin/payments/${p.id}/refund`, { amountMinor: 499, reason: 'customer asked' }).expect(200);
    expect(sent.find((s) => s.path.endsWith('/refund')).body.amount).toEqual({ currency_code: 'USD', value: '4.99' });
    expect(await balance()).toBe(before - 500);
    const receipt = await as(BUYER).get(`/billing/payments/${p.id}/receipt`).expect(200);
    expect(receipt.headers['content-type']).toContain('pdf');
});

test('dollar sales are kept out of the rupee totals', async () => {
    const { rows: [r] } = await db.query("SELECT COUNT(*)::int AS n FROM payments WHERE currency = 'USD' AND status = 'captured'");
    expect(r.n).toBeGreaterThan(0);
    const overview = (await as(ADMIN).get('/admin/usage-report').expect(200)).body.data;
    expect(JSON.stringify(overview)).not.toContain('"currency":"USD"');
});
