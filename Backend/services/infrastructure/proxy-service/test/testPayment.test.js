'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

const testPayment = require('../service/testPayment');

test('a test payment is fixed at one rupee and carries nothing that can grant value', () => {
    const order = testPayment.buildOrder({ orgId: 'o1', email: 'a@example.com' }, 'proxy-baalvionstack');
    assert.strictEqual(order.amount, 100);
    assert.strictEqual(order.currency, 'INR');
    assert.strictEqual(order.metadata.kind, 'test');
    assert.strictEqual(order.metadata.orgId, undefined);
    assert.strictEqual(order.metadata.planSlug, undefined);
});

test('the test button closes after its end date', () => {
    assert.strictEqual(testPayment.isOpen(Date.parse('2026-12-04T00:00:00Z')), true);
    assert.strictEqual(testPayment.isOpen(Date.parse('2027-01-01T00:00:00Z')), false);
});

test('the signed webhook for a test payment is recorded and grants nothing', async () => {
    const crypto = require('node:crypto');
    const Module = require('node:module');
    const recorded = [];
    const forbidden = new Proxy({}, { get: (_t, name) => () => { throw new Error(`billingService.${String(name)} must not run`); } });
    const stubs = {
        '../service/billingService': forbidden,
        '../service/logger': { info() {}, warn() {}, error() {} },
        '../service/cmsVault': { getSecret: async () => 'unit-secret' },
        '../service/razorpayOrder': { fetchOrder: async () => ({ amount: 100, currency: 'INR', notes: { websiteSlug: 'proxy-baalvionstack', kind: 'test', testOrgId: 'o1' } }) },
        '../service/webhookDedup': {
            claimEvent: async (...a) => { recorded.push(a); return { fresh: true }; },
            markApplied: async (...a) => { recorded.push(a); },
            releaseEvent: async () => {},
        },
    };
    const load = Module._load;
    Module._load = function (request, ...rest) { return stubs[request] || load.call(this, request, ...rest); };
    let razorpayWebhook;
    try { ({ razorpayWebhook } = require('../controller/billingWebhookController')); } finally { Module._load = load; }

    const body = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_unit000001', order_id: 'order_unit000001', amount: 100, currency: 'INR', notes: [] } } } }));
    const send = async (signature) => {
        const res = { code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
        await razorpayWebhook({ body, headers: { 'x-razorpay-signature': signature } }, res);
        return res;
    };

    assert.strictEqual((await send('wrong')).code, 400);
    assert.strictEqual(recorded.length, 0);
    const ok = await send(crypto.createHmac('sha256', 'unit-secret').update(body).digest('hex'));
    assert.strictEqual(ok.code, 200);
    assert.strictEqual(ok.body.test, true);
    assert.strictEqual(recorded[1][2].status, 'test');
});
