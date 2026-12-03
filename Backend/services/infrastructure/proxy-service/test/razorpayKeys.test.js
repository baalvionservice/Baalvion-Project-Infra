'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');

process.env.CMS_BASE_URL = 'http://cms.test:3018';
process.env.PROXY_RAZORPAY_KEY_ID = 'rzp_test_env';
process.env.PROXY_RAZORPAY_KEY_SECRET = 'env-secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'env-webhook';

let entries = [];
const urls = [];
global.fetch = async (url) => { urls.push(String(url)); return { ok: true, json: async () => ({ data: entries }) }; };

const razorpay = require('../service/providers/razorpayService');
const sign = (secret, body) => crypto.createHmac('sha256', secret).update(body).digest('hex');
let clock = Date.now();
const realNow = Date.now;
// Step past the vault cache between cases.
const expireCache = () => { clock += 120000; Date.now = () => clock; };
test.after(() => { Date.now = realNow; });

test('falls back to server settings when the console has no keys', async () => {
    entries = [];
    const c = await razorpay.resolveCreds();
    assert.equal(c.source, 'env');
    assert.equal(c.keyId, 'rzp_test_env');
    assert.equal(urls[0], 'http://cms.test:3018/api/v1/internal/integrations/proxy-baalvionstack');
});

test('uses console keys for charging and signature checks', async () => {
    expireCache();
    entries = [{ provider: 'razorpay', enabled: true, status: 'configured', secrets: { keyId: 'rzp_test_vault', keySecret: 'vault-secret', webhookSecret: 'vault-webhook' } }];
    assert.equal((await razorpay.resolveCreds()).keyId, 'rzp_test_vault');
    assert.equal(await razorpay.verifyPayment({ razorpay_order_id: 'o', razorpay_payment_id: 'p', razorpay_signature: sign('vault-secret', 'o|p') }), true);
    assert.equal(await razorpay.verifyPayment({ razorpay_order_id: 'o', razorpay_payment_id: 'p', razorpay_signature: sign('env-secret', 'o|p') }), false);
    assert.equal(await razorpay.verifyWebhookSignature('{}', sign('vault-webhook', '{}')), true);
});

test('ignores a disabled entry and never mixes a half-filled one', async () => {
    expireCache();
    entries = [{ provider: 'razorpay', enabled: false, secrets: { keyId: 'rzp_test_vault', keySecret: 'vault-secret' } }];
    assert.equal((await razorpay.resolveCreds()).source, 'env');
    expireCache();
    entries = [{ provider: 'razorpay', enabled: true, secrets: { keyId: 'rzp_test_vault' } }];
    const c = await razorpay.resolveCreds();
    assert.deepEqual([c.keyId, c.keySecret], ['rzp_test_env', 'env-secret']);
});
