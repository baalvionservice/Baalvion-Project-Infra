'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const express = require('express');

// Placeholder settings so the modules load; nothing here connects anywhere.
for (const name of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'INTERNAL_SERVICE_SECRET']) process.env[name] ||= 'unit-test-only-value-not-a-real-secret-000000';

const cmsVault = require('../service/cmsVault');
const razorpayOrder = require('../service/razorpayOrder');
const dedup = require('../service/webhookDedup');
const billingService = require('../service/billingService');
const schemas = require('../validators/schemas');
const { requireStaffForUnpaidGrant } = require('../middleware/permissionMiddleware');
const { razorpayWebhook } = require('../controller/billingWebhookController');

const SECRET = 'unit-test-webhook-secret';

async function deliver({ paymentNotes, order, currency = 'USD' }) {
  const granted = [];
  cmsVault.getSecret = async () => SECRET;
  razorpayOrder.fetchOrder = async () => order;
  dedup.claimEvent = async () => ({ fresh: true });
  dedup.markApplied = async () => {};
  billingService.activateSubscription = async (auth, planSlug) => { granted.push({ orgId: auth.orgId, planSlug }); return { status: 'active' }; };
  billingService.purchaseCredit = async (auth, amount) => { granted.push({ orgId: auth.orgId, amount }); return { balanceUsd: amount }; };
  const raw = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_unit000001', order_id: 'order_unit000001', amount: 100, currency, notes: paymentNotes } } } }));
  const res = { code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await razorpayWebhook({ body: raw, headers: { 'x-razorpay-signature': crypto.createHmac('sha256', SECRET).update(raw).digest('hex') } }, res);
  return { res, granted };
}

const site = { websiteSlug: 'proxy-baalvionstack', orgId: 'org-a', userId: '1' };

test('what is granted comes from the order, not from notes on the payment', async () => {
  const { granted } = await deliver({
    paymentNotes: { ...site, orgId: 'org-b', planSlug: 'enterprise' },
    order: { amount: 100, currency: 'USD', notes: { ...site, planSlug: 'starter', kind: 'subscription' } },
  });
  assert.deepStrictEqual(granted, [{ orgId: 'org-a', planSlug: 'starter' }]);
});

test('a payment that does not match its order grants nothing', async () => {
  const { granted, res } = await deliver({ paymentNotes: {}, order: { amount: 19900, currency: 'USD', notes: { ...site, planSlug: 'growth' } } });
  assert.deepStrictEqual(granted, []);
  assert.strictEqual(res.body.ignored, 'amount-mismatch');
});

test('a payment without a readable order, or for another site, grants nothing', async () => {
  assert.deepStrictEqual((await deliver({ paymentNotes: { ...site, planSlug: 'growth' }, order: null })).granted, []);
  assert.deepStrictEqual((await deliver({ paymentNotes: {}, order: { amount: 100, currency: 'USD', notes: { orgId: 'org-a', planSlug: 'growth' } } })).granted, []);
});

test('prepaid credit is only added for rupee payments', async () => {
  const { granted, res } = await deliver({ paymentNotes: {}, order: { amount: 100, currency: 'USD', notes: { ...site, planSlug: 'pay-as-you-go', kind: 'credit' } } });
  assert.deepStrictEqual(granted, []);
  assert.strictEqual(res.body.ignored, 'currency');
  const inr = await deliver({ paymentNotes: {}, currency: 'INR', order: { amount: 100, currency: 'INR', notes: { ...site, planSlug: 'pay-as-you-go', kind: 'credit' } } });
  assert.deepStrictEqual(inr.granted, [{ orgId: 'org-a', amount: 1 }]);
  await assert.rejects(require('../service/creditService').addCredit('org-a', 5, 'x', { currency: 'USD' }), /INR/);
});

test('only platform staff may set plans or credit by hand', () => {
  const run = (role) => { let out = 'passed'; requireStaffForUnpaidGrant({ auth: { role, roles: [role] } }, {}, (e) => { if (e) out = e.statusCode || e.status; }); return out; };
  assert.strictEqual(run('owner'), 402);
  assert.strictEqual(run('super_admin'), 'passed');
});

test('platform roles cannot be handed out, and organization updates carry only the name', () => {
  for (const role of ['platform_admin', 'super_admin', ' Platform_Admin ']) {
    assert.strictEqual(schemas.roleSchema.safeParse({ role }).success, false);
    assert.strictEqual(schemas.inviteUserSchema.safeParse({ email: 'a@example.com', role }).success, false);
  }
  assert.strictEqual(schemas.roleSchema.safeParse({ role: 'developer' }).success, true);
  assert.deepStrictEqual(schemas.orgUpdateSchema.parse({ name: 'Acme', planSlug: 'growth', bandwidthLimitGb: 9999, status: 'active' }), { name: 'Acme' });
});

test('retired payment routes answer 410', async () => {
  const app = express();
  app.use('/payment', require('../routes/paymentRoutes'));
  const server = app.listen(0);
  try {
    for (const [method, path] of [['POST', '/payment/razorpay/refund'], ['POST', '/payment/verify'], ['GET', '/payment/razorpay/payment/pay_x'], ['POST', '/payment/orchestrate']]) {
      const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method });
      assert.strictEqual(r.status, 410, path);
    }
  } finally {
    server.close();
  }
});
