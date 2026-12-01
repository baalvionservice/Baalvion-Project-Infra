'use strict';
// Payments end to end against a stand-in Razorpay: what happens when notifications go missing,
// prices drift, money is disputed, and when the owner connects plans. Nothing here calls Razorpay.
const crypto = require('node:crypto');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.JWT_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' });
process.env.RAZORPAY_KEY_ID = 'rzp_test_x';
process.env.RAZORPAY_KEY_SECRET = 'rzp_secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_rzp';

const request = require('supertest');
const { db, resetSchema } = require('./helpers');
const app = require('../index');
const billing = require('../billing/service');

function token(sub, { businesses } = {}) {
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const head = enc({ alg: 'RS256', typ: 'JWT' });
    const body = enc({ sub, iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 600, jti: crypto.randomUUID(), sid: 's', org_id: 'o', email_verified: true, roles: [], permissions: [], ...(businesses ? { businesses } : {}) });
    return `Bearer ${head}.${body}.${crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
}
const ADMIN = () => token('pay-admin', { businesses: { ai: 'admin' } });
const as = (t) => ({
    get: (url) => request(app).get(url).set('Authorization', t),
    post: (url, body) => request(app).post(url).set('Authorization', t).send(body),
    patch: (url, body) => request(app).patch(url).set('Authorization', t).send(body),
});

// ---- stand-in Razorpay ---------------------------------------------------------------------
const rzp = { n: 0, orders: {}, payments: {}, plans: {}, subs: {}, invoices: {}, calls: [], badKeys: false };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const list = (items) => json(200, { entity: 'collection', count: items.length, items });
const id = (prefix) => { rzp.n += 1; return `${prefix}_${rzp.n}`; };

function stub(url, init) {
    const path = url.pathname.replace(/^\/v1/, '');
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    rzp.calls.push(`${method} ${path}`);
    if (rzp.badKeys) return json(401, { error: { code: 'BAD_REQUEST_ERROR', description: 'Authentication failed' } });
    let m;
    if (path === '/orders') { const o = { id: id('order'), amount: body.amount, currency: body.currency }; rzp.orders[o.id] = o; return json(200, o); }
    if ((m = path.match(/^\/orders\/([^/]+)\/payments$/))) return list(Object.values(rzp.payments).filter((p) => p.order_id === m[1]));
    if (path === '/payments') return list([]);
    if ((m = path.match(/^\/payments\/([^/]+)\/capture$/))) { rzp.payments[m[1]].status = 'captured'; return json(200, rzp.payments[m[1]]); }
    if ((m = path.match(/^\/payments\/([^/]+)$/))) return json(200, rzp.payments[m[1]]);
    if (path === '/plans' && method === 'POST') { const p = { id: id('plan'), period: body.period, interval: body.interval, item: body.item }; rzp.plans[p.id] = p; return json(200, p); }
    if ((m = path.match(/^\/plans\/([^/]+)$/))) return rzp.plans[m[1]] ? json(200, rzp.plans[m[1]]) : json(400, { error: { description: 'The id provided does not exist' } });
    if (path === '/subscriptions') { const s = { id: id('sub'), plan_id: body.plan_id, status: 'created' }; rzp.subs[s.id] = s; return json(200, s); }
    // Cancelled at the end of the cycle, a subscription stays active until then.
    if ((m = path.match(/^\/subscriptions\/([^/]+)\/cancel$/))) { if (!body.cancel_at_cycle_end) rzp.subs[m[1]].status = 'cancelled'; return json(200, rzp.subs[m[1]]); }
    if ((m = path.match(/^\/subscriptions\/([^/]+)$/))) return json(200, rzp.subs[m[1]]);
    if (path === '/invoices') return list(rzp.invoices[url.searchParams.get('subscription_id')] || []);
    return json(404, { error: { description: `no stub for ${method} ${path}` } });
}

const realFetch = global.fetch;
beforeAll(async () => {
    await resetSchema();
    global.fetch = async (input, init = {}) => {
        const url = new URL(typeof input === 'string' ? input : input.toString());
        return url.hostname === 'api.razorpay.com' ? stub(url, init) : realFetch(input, init);
    };
});
afterAll(async () => { global.fetch = realFetch; await db.pool.end(); });

const userOf = async (t) => (await as(t).get('/v1/me').expect(200)).body.data.userId;
const purchased = async (t) => (await as(t).get('/v1/credits').expect(200)).body.data.bySource.purchase || 0;
// The free monthly allowance is also filed under "subscription", so plan credits are what is above it.
const FREE = 30;
const subCredits = async (t) => ((await as(t).get('/v1/credits').expect(200)).body.data.bySource.subscription || 0) - FREE;
const buy = async (t, pack = 'pack_500') => (await as(t).post('/v1/billing/packs/checkout', { pack }).expect(201)).body.data;
const paid = (orderId, over = {}) => { const p = { id: id('pay'), order_id: orderId, status: 'captured', amount: 29900, currency: 'INR', ...over }; rzp.payments[p.id] = p; return p; };
// Makes a record look old enough to be looked at again.
const age = (table, minutes) => db.query(`UPDATE ${table} SET created_at = created_at - make_interval(mins => $1), updated_at = updated_at - make_interval(mins => $1)`, [minutes]);
const hook = (event, eventId) => {
    const raw = JSON.stringify(event);
    return request(app).post('/v1/webhooks/razorpay').set('Content-Type', 'application/json').set('X-Razorpay-Event-Id', eventId)
        .set('X-Razorpay-Signature', crypto.createHmac('sha256', 'whsec_rzp').update(raw).digest('hex')).send(raw);
};

describe('a payment whose notification never arrives', () => {
    test('is found by asking Razorpay, and credits are added once', async () => {
        const t = token('lost-webhook');
        await userOf(t);
        const { orderId } = await buy(t);
        paid(orderId);
        await age('payments', 5);
        expect((await billing.reconcile()).fulfilled).toBe(1);
        await age('payments', 60);
        await billing.reconcile();
        expect(await purchased(t)).toBe(500);
    });

    test('a payment still only authorised is captured first', async () => {
        const t = token('authorised');
        await userOf(t);
        const { orderId } = await buy(t);
        const p = paid(orderId, { status: 'authorized' });
        await age('payments', 5);
        await billing.reconcile();
        expect(rzp.payments[p.id].status).toBe('captured');
        expect(await purchased(t)).toBe(500);
    });

    test('a failed first attempt followed by a successful one still pays out', async () => {
        const t = token('retry-card');
        await userOf(t);
        const { orderId } = await buy(t);
        await hook({ event: 'payment.failed', payload: { payment: { entity: { order_id: orderId, error_description: 'declined' } } } }, 'ev-fail').expect(200);
        paid(orderId);
        await age('payments', 5);
        await billing.reconcile();
        expect(await purchased(t)).toBe(500);
    });

    test('an abandoned checkout is left alone, and not asked about for ever', async () => {
        const t = token('abandoned');
        await userOf(t);
        await buy(t);
        await age('payments', 5);
        await billing.reconcile();
        const before = rzp.calls.length;
        await billing.reconcile();
        expect(rzp.calls.length).toBe(before);
        expect(await purchased(t)).toBe(0);
    });

    test('the authorised notification alone is enough', async () => {
        const t = token('auth-hook');
        await userOf(t);
        const { orderId } = await buy(t);
        const p = paid(orderId, { status: 'authorized' });
        await hook({ event: 'payment.authorized', payload: { payment: { entity: { ...p } } } }, 'ev-auth').expect(200);
        expect(await purchased(t)).toBe(500);
    });
});

describe('plans', () => {
    test('connecting a plan creates it at Razorpay with our price, once', async () => {
        const res = await as(ADMIN()).post('/v1/admin/plans/creator/connect', {}).expect(200);
        const made = rzp.plans[res.body.data.razorpayPlanId];
        expect(made).toMatchObject({ period: 'monthly', interval: 1, item: { amount: 49900, currency: 'INR' } });
        const again = await as(ADMIN()).post('/v1/admin/plans/creator/connect', {}).expect(200);
        expect(again.body.data).toEqual({ razorpayPlanId: res.body.data.razorpayPlanId, created: false });
        await as(token('someone')).post('/v1/admin/plans/creator/connect', {}).expect(403);
        await as(ADMIN()).post('/v1/admin/plans/free/connect', {}).expect(400);
    });

    test('a plan charging a different amount than we show cannot be bought', async () => {
        const t = token('mismatch');
        await userOf(t);
        const { rows: [plan] } = await db.query("SELECT razorpay_plan_id FROM plans WHERE code = 'creator'");
        rzp.plans[plan.razorpay_plan_id].item.amount = 100;
        const res = await as(t).post('/v1/billing/subscription', { plan: 'creator' }).expect(503);
        expect(res.body.error.code).toBe('PLAN_PRICE_MISMATCH');
        rzp.plans[plan.razorpay_plan_id].item.amount = 49900;
    });

    test('changing a price disconnects the plan until it is connected again', async () => {
        await as(ADMIN()).patch('/v1/admin/plans/pro', { razorpayPlanId: 'plan_old' }).expect(200);
        await as(ADMIN()).patch('/v1/admin/plans/pro', { priceMinor: 159900 }).expect(200);
        expect((await db.query("SELECT razorpay_plan_id FROM plans WHERE code = 'pro'")).rows[0].razorpay_plan_id).toBeNull();
        await as(ADMIN()).patch('/v1/admin/plans/pro', { priceMinor: 149900 }).expect(200);
    });
});

describe('subscriptions', () => {
    const t = token('subscriber');
    let subId;
    const invoice = (start) => {
        const p = { id: id('pay'), status: 'captured', amount: 49900, currency: 'INR' };
        rzp.payments[p.id] = p;
        rzp.invoices[subId] = [...(rzp.invoices[subId] || []), { status: 'paid', payment_id: p.id, amount: 49900, billing_start: start }];
    };
    const now = () => Math.floor(Date.now() / 1000);

    test('a first charge whose notification was lost still starts the plan', async () => {
        await userOf(t);
        subId = (await as(t).post('/v1/billing/subscription', { plan: 'creator' }).expect(201)).body.data.subscriptionId;
        Object.assign(rzp.subs[subId], { status: 'active', current_start: now(), current_end: now() + 30 * 86400 });
        invoice(now());
        await age('subscriptions', 5);
        await billing.reconcile();
        expect(await subCredits(t)).toBe(600);
        await age('subscriptions', 600);
        await billing.reconcile();
        expect(await subCredits(t)).toBe(600);
    });

    test('a missed renewal is picked up when the period has run out', async () => {
        await db.query("UPDATE subscriptions SET current_period_end = now() - interval '1 hour' WHERE provider_subscription_id = $1", [subId]);
        Object.assign(rzp.subs[subId], { current_start: now(), current_end: now() + 30 * 86400 });
        invoice(now() + 10);
        await age('subscriptions', 600);
        await billing.reconcile();
        expect(await subCredits(t)).toBe(1200);
    });

    test('a cancelled plan says when another can be chosen', async () => {
        await as(t).post('/v1/billing/subscription/cancel', {}).expect(200);
        const res = await as(t).post('/v1/billing/subscription', { plan: 'creator' }).expect(409);
        expect(res.body.error.message).toMatch(/after .* ends|when it ends/i);
    });

    test('a plan that stopped taking payments is cancelled before a new one starts', async () => {
        const u = token('halted');
        await userOf(u);
        const first = (await as(u).post('/v1/billing/subscription', { plan: 'creator' }).expect(201)).body.data.subscriptionId;
        rzp.subs[first].status = 'halted';
        await db.query("UPDATE subscriptions SET status = 'halted' WHERE provider_subscription_id = $1", [first]);
        await as(u).post('/v1/billing/subscription', { plan: 'creator' }).expect(201);
        expect(rzp.subs[first].status).toBe('cancelled');
    });
});

describe('disputes', () => {
    test('a dispute that is lost takes the unspent credits back', async () => {
        const t = token('disputer');
        await userOf(t);
        const { orderId } = await buy(t);
        const p = paid(orderId);
        await hook({ event: 'payment.captured', payload: { payment: { entity: p } } }, 'ev-cap').expect(200);
        expect(await purchased(t)).toBe(500);
        const dispute = { id: 'disp_1', payment_id: p.id, amount: 29900 };
        await hook({ event: 'payment.dispute.created', payload: { dispute: { entity: dispute } } }, 'ev-d1').expect(200);
        expect(await purchased(t)).toBe(500);
        await hook({ event: 'payment.dispute.lost', payload: { dispute: { entity: dispute } } }, 'ev-d2').expect(200);
        expect(await purchased(t)).toBe(0);
    });
});

describe('payment setup check', () => {
    const status = async () => (await as(ADMIN()).get('/v1/admin/payments/setup').expect(200)).body.data;
    const state = (s, key) => s.checks.find((c) => c.key === key);

    test('says what is ready and what is not, without showing any secret', async () => {
        const s = await status();
        expect(s.mode).toBe('test');
        expect(state(s, 'keys').state).toBe('ok');
        expect(state(s, 'webhook_secret').state).toBe('ok');
        expect(state(s, 'plan:creator').state).toBe('ok');
        expect(state(s, 'plan:pro').state).toBe('missing');
        expect(s.webhook.url).toMatch(/\/v1\/webhooks\/razorpay$/);
        expect(s.webhook.lastReceivedAt).toBeTruthy();
        expect(JSON.stringify(s)).not.toMatch(/rzp_secret|whsec_rzp/);
    });

    test('wrong keys are reported as wrong', async () => {
        rzp.badKeys = true;
        const s = await status();
        rzp.badKeys = false;
        expect(state(s, 'keys')).toMatchObject({ state: 'problem' });
        expect(state(s, 'keys').detail).toMatch(/Authentication failed/);
    });

    test('only finance staff may see it', async () => {
        await as(token('nobody')).get('/v1/admin/payments/setup').expect(403);
    });
});
