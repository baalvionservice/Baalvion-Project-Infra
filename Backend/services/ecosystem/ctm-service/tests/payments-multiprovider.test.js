'use strict';
// Locks in the CTM PayU + Cashfree additions (Node's built-in runner, no DB / no network needed):
//   • PayU request hash + reverse hash use the documented field sequence and round-trip
//   • PayU createCheckout returns the signed form-POST params (hash matches a recompute)
//   • verifyPayuReturn accepts a valid reverse hash and rejects a tampered field (fail-closed)
//   • Cashfree createCheckout creates an order (mocked fetch) and returns the public session id
//   • Cashfree webhook signature = base64(HMAC-SHA256(timestamp + body, clientSecret)) is REQUIRED
//   • configuredProviders / resolveProvider now span stripe/razorpay/payu/cashfree
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const pay = require('../service/payments');

function clearPaymentEnv() {
  for (const k of [
    'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET',
    'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET',
    'PAYU_MERCHANT_KEY', 'PAYU_MERCHANT_SALT', 'PAYU_BASE_URL', 'PAYU_RETURN_URL',
    'CASHFREE_CLIENT_ID', 'CASHFREE_CLIENT_SECRET', 'CASHFREE_BASE_URL', 'CASHFREE_NOTIFY_URL',
    'PAYMENT_PROVIDER', 'CMS_BASE_URL',
    'PAYMENT_SUCCESS_URL', 'PAYMENT_CANCEL_URL', 'CTM_PAYU_RETURN_URL', 'CTM_CASHFREE_NOTIFY_URL',
  ]) delete process.env[k];
}

test('PayU request + reverse hashes use the documented 11-pipe field sequence', () => {
  const { payuRequestHash, payuResponseHash } = pay._internal;
  // request: sha512(key|txnid|amount|productinfo|firstname|email|||||||||||salt)
  const req = payuRequestHash({ key: 'K', txnid: 'T', amount: '29.00', productinfo: 'Pro', firstname: 'Ada', email: 'a@b.com', salt: 'S' });
  assert.equal(req, crypto.createHash('sha512').update('K|T|29.00|Pro|Ada|a@b.com|||||||||||S').digest('hex'));
  // reverse: sha512(salt|status|||||||||||email|firstname|productinfo|amount|txnid|key)
  const rev = payuResponseHash({ salt: 'S', status: 'success', email: 'a@b.com', firstname: 'Ada', productinfo: 'Pro', amount: '29.00', txnid: 'T', key: 'K' });
  assert.equal(rev, crypto.createHash('sha512').update('S|success|||||||||||a@b.com|Ada|Pro|29.00|T|K').digest('hex'));
});

test('configuredProviders / resolveProvider span all four providers (env fallback)', async () => {
  clearPaymentEnv();
  assert.deepEqual(await pay.configuredProviders(), []);
  process.env.PAYU_MERCHANT_KEY = 'k'; process.env.PAYU_MERCHANT_SALT = 's';
  process.env.CASHFREE_CLIENT_ID = 'cid'; process.env.CASHFREE_CLIENT_SECRET = 'csec';
  assert.deepEqual((await pay.configuredProviders()).sort(), ['cashfree', 'payu']);
  assert.equal(await pay.resolveProvider('payu'), 'payu');
  assert.equal(await pay.resolveProvider('cashfree'), 'cashfree');
  clearPaymentEnv();
});

test('PayU createCheckout returns a signed form-POST (hash verifies; only PayU host is targeted)', async () => {
  clearPaymentEnv();
  process.env.PAYU_MERCHANT_KEY = 'merchant_k'; process.env.PAYU_MERCHANT_SALT = 'salt_s';
  const r = await pay.createCheckout({ provider: 'payu', amount: 29, currency: 'INR', planName: 'Pro', invoiceId: 'inv1', customerEmail: 'ada@x.com' });
  assert.equal(r.provider, 'payu');
  assert.match(r.clientParams.action, /^https:\/\/(secure|test)\.payu\.in\/_payment$/);
  const f = r.clientParams.fields;
  assert.equal(f.amount, '29.00');
  assert.ok(f.surl && f.furl && f.phone, 'PayU hosted page requires surl/furl/phone');
  const expected = pay._internal.payuRequestHash({ key: f.key, txnid: f.txnid, amount: f.amount, productinfo: f.productinfo, firstname: f.firstname, email: f.email, salt: 'salt_s' });
  assert.equal(f.hash, expected, 'returned hash matches a recompute over the signed fields');
  clearPaymentEnv();
});

test('verifyPayuReturn accepts a valid reverse hash and rejects a tampered amount', async () => {
  clearPaymentEnv();
  process.env.PAYU_MERCHANT_KEY = 'merchant_k'; process.env.PAYU_MERCHANT_SALT = 'salt_s';
  const body = { status: 'success', email: 'ada@x.com', firstname: 'ada', productinfo: 'Pro', amount: '29.00', txnid: 'txn_1', mihpayid: 'm1' };
  body.hash = pay._internal.payuResponseHash({ salt: 'salt_s', status: body.status, email: body.email, firstname: body.firstname, productinfo: body.productinfo, amount: body.amount, txnid: body.txnid, key: 'merchant_k' });
  assert.equal(await pay.verifyPayuReturn(body), true);
  assert.equal(pay.parsePayuReturn(body).status, 'succeeded');
  // Tamper the amount AFTER signing — the reverse hash must no longer match.
  assert.equal(await pay.verifyPayuReturn({ ...body, amount: '1.00' }), false);
  // Missing hash → fail closed.
  assert.equal(await pay.verifyPayuReturn({ ...body, hash: undefined }), false);
  clearPaymentEnv();
});

test('Cashfree createCheckout creates an order and returns the public payment_session_id', async () => {
  clearPaymentEnv();
  process.env.CASHFREE_CLIENT_ID = 'cid'; process.env.CASHFREE_CLIENT_SECRET = 'csec';
  const realFetch = global.fetch;
  let captured = null;
  global.fetch = async (url, opts) => {
    captured = { url, opts };
    return { ok: true, status: 200, text: async () => JSON.stringify({ order_id: 'cfo_srv', payment_session_id: 'session_abc' }) };
  };
  try {
    const r = await pay.createCheckout({ provider: 'cashfree', amount: 29, currency: 'USD', planName: 'Pro', companyId: 'org1', invoiceId: 'inv1', customerEmail: 'ada@x.com', successUrl: 'https://controlthemarket.com/company/billing?paid=1' });
    assert.equal(r.provider, 'cashfree');
    assert.equal(r.ref, 'cfo_srv');
    assert.equal(r.clientParams.paymentSessionId, 'session_abc');
    assert.match(String(captured.url), /\/pg\/orders$/);
    assert.equal(captured.opts.headers['x-client-id'], 'cid');
    assert.equal(captured.opts.headers['x-client-secret'], 'csec');
    assert.ok(captured.opts.headers['x-api-version'], 'sends the pinned Cashfree API version');
    const sent = JSON.parse(captured.opts.body);
    assert.equal(sent.order_amount, 29, 'Cashfree order_amount is MAJOR units');
    assert.equal(sent.order_meta.notify_url.length > 0, true);
  } finally {
    global.fetch = realFetch;
    clearPaymentEnv();
  }
});

test('Cashfree webhook REQUIRES base64(HMAC-SHA256(timestamp+body, clientSecret))', async () => {
  clearPaymentEnv();
  process.env.CASHFREE_CLIENT_ID = 'cid'; process.env.CASHFREE_CLIENT_SECRET = 'csec';
  const raw = Buffer.from(JSON.stringify({ type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: 'cfo_9', order_amount: 29.0, order_currency: 'USD' }, payment: { cf_payment_id: 'p1' } } }));
  const ts = String(Math.floor(Date.now() / 1000)); // fresh timestamp (staleness window is ±5min)
  const sign = (t) => crypto.createHmac('sha256', 'csec').update(t + raw.toString('utf8')).digest('base64');
  const evt = await pay.verifyWebhook({ rawBody: raw, headers: { 'x-webhook-signature': sign(ts), 'x-webhook-timestamp': ts } });
  assert.equal(evt.provider, 'cashfree');
  assert.equal(evt.status, 'succeeded');
  assert.equal(evt.ref, 'cfo_9');
  assert.equal(evt.amountMinor, 2900, 'MAJOR order_amount converted to MINOR');
  assert.equal(evt.eventId, 'p1');
  // A forged signature must NOT verify.
  await assert.rejects(() => pay.verifyWebhook({ rawBody: raw, headers: { 'x-webhook-signature': 'AAAA', 'x-webhook-timestamp': ts } }), /Invalid Cashfree signature/);
  // A stale timestamp must be rejected even with an otherwise-valid signature (replay bound).
  const staleTs = String(Math.floor(Date.now() / 1000) - 3600);
  await assert.rejects(() => pay.verifyWebhook({ rawBody: raw, headers: { 'x-webhook-signature': sign(staleTs), 'x-webhook-timestamp': staleTs } }), /stale/);
  clearPaymentEnv();
});

test('return addresses default to the live site and ignore unfilled or shared settings', async () => {
  clearPaymentEnv();
  // The values found on the server: a template placeholder under the shared name.
  process.env.PAYU_RETURN_URL = '__FILL_ME__http://203.0.113.1/checkout/return';
  process.env.PAYMENT_SUCCESS_URL = '__FILL_ME__';
  const u = pay.returnUrls();
  assert.equal(u.success, 'https://newaiskillsteam.baalvion.com/company/billing?paid=1');
  assert.equal(u.cancel, 'https://newaiskillsteam.baalvion.com/company/billing?canceled=1');
  assert.equal(u.payuReturn, 'https://api.baalvion.com/api/v1/ecosystem/ctm/api/v1/payments/return/payu');
  assert.equal(u.cashfreeNotify, 'https://api.baalvion.com/api/v1/ecosystem/ctm/api/v1/payments/webhook');

  process.env.PAYU_MERCHANT_KEY = 'k'; process.env.PAYU_MERCHANT_SALT = 's';
  const payu = await pay.createCheckout({ provider: 'payu', amount: 29, currency: 'INR', planName: 'Pro' });
  assert.equal(payu.clientParams.fields.surl, u.payuReturn);
  assert.equal(payu.clientParams.fields.furl, u.payuReturn);

  process.env.CASHFREE_CLIENT_ID = 'cid'; process.env.CASHFREE_CLIENT_SECRET = 'csec';
  const realFetch = global.fetch;
  let sent = null;
  global.fetch = async (_url, opts) => { sent = JSON.parse(opts.body); return { ok: true, status: 200, text: async () => '{"payment_session_id":"s"}' }; };
  try {
    await pay.createCheckout({ provider: 'cashfree', amount: 29, currency: 'USD', planName: 'Pro', successUrl: u.success });
    assert.equal(sent.order_meta.notify_url, u.cashfreeNotify);
    assert.equal(sent.order_meta.return_url, 'https://newaiskillsteam.baalvion.com/company/billing?returned=1');
  } finally {
    global.fetch = realFetch;
    clearPaymentEnv();
  }
});

test('PayU is never used for a US dollar price', async () => {
  clearPaymentEnv();
  process.env.PAYU_MERCHANT_KEY = 'k'; process.env.PAYU_MERCHANT_SALT = 's';
  await assert.rejects(pay.createCheckout({ provider: 'payu', amount: 29, currency: 'USD', planName: 'Pro' }), /rupee/);
  // Not picked by default either, when the buyer did not ask for it.
  assert.equal(await pay.resolveProvider(undefined, 'USD'), 'manual');
  assert.equal(await pay.resolveProvider(undefined, 'INR'), 'payu');
  process.env.CASHFREE_CLIENT_ID = 'cid'; process.env.CASHFREE_CLIENT_SECRET = 'csec';
  assert.equal(await pay.resolveProvider(undefined, 'USD'), 'cashfree');

  // A throwaway key so the auth library can load, and stand-in models so no database is needed.
  process.env.JWT_PUBLIC_KEY = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'pem' });
  const db = { plans: {}, invoices: {} };
  const modelsId = require.resolve('../models');
  require.cache[modelsId] = { id: modelsId, filename: modelsId, loaded: true, exports: db };
  const controller = require('../controller/paymentsController');
  let invoices = 0;
  db.plans.findByPk = async () => ({ name: 'Basic', monthly_price: 29, currency: 'USD', is_active: true });
  db.invoices.create = async () => { invoices += 1; return { id: 'inv' }; };
  try {
    const err = await new Promise((resolve) => {
      const res = { status() { return this; }, json() { resolve(null); } };
      controller.createCheckout({ body: { plan_id: 'p', provider: 'payu' }, auth: { orgId: 'o', roles: [] } }, res, resolve);
    });
    assert.equal(err && err.code, 'PAYMENT_METHOD_UNSUPPORTED');
    assert.equal(invoices, 0, 'no invoice is left behind');
    let listed = null;
    await new Promise((resolve) => {
      const res = { status() { return this; }, json(b) { listed = b.data.providers; resolve(); } };
      controller.providerStatus({ query: {} }, res, resolve);
    });
    assert.deepEqual(listed, ['cashfree']);
  } finally {
    delete require.cache[modelsId];
    delete process.env.JWT_PUBLIC_KEY;
    clearPaymentEnv();
  }
});
