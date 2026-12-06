'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const load = (env) => {
    for (const k of ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'CMS_INTERNAL_URL', 'CMS_BASE_URL', 'INTERNAL_SERVICE_SECRET']) delete process.env[k];
    Object.assign(process.env, env);
    delete require.cache[require.resolve('../service/researchBilling')];
    return require('../service/researchBilling');
};
const vaultReply = (entry) => async () => ({ ok: true, json: async () => ({ data: entry ? [entry] : [] }) });

test('no keys anywhere reports none', async () => {
    const b = load({});
    assert.equal(await b.keySource(), 'none');
});

test('keys in settings report settings', async () => {
    const b = load({ RAZORPAY_KEY_ID: 'id', RAZORPAY_KEY_SECRET: 'secret' });
    assert.equal(await b.keySource(), 'settings');
});

test('a configured vault entry wins and reports vault', async () => {
    const b = load({ CMS_INTERNAL_URL: 'http://cms', INTERNAL_SERVICE_SECRET: 's', RAZORPAY_KEY_ID: 'old', RAZORPAY_KEY_SECRET: 'old' });
    const entry = { provider: 'razorpay', enabled: true, status: 'configured', secrets: { keyId: 'k', keySecret: 'v' } };
    assert.equal(await b.keySource(vaultReply(entry)), 'vault');
});

test('an unreachable vault falls back to settings', async () => {
    const b = load({ CMS_INTERNAL_URL: 'http://cms', INTERNAL_SERVICE_SECRET: 's', RAZORPAY_KEY_ID: 'id', RAZORPAY_KEY_SECRET: 'secret' });
    assert.equal(await b.keySource(async () => { throw new Error('down'); }), 'settings');
});

test('the source report never contains key material', async () => {
    const b = load({ RAZORPAY_KEY_ID: 'id-123', RAZORPAY_KEY_SECRET: 'secret-456' });
    assert.ok(!JSON.stringify(await b.keySource()).includes('456'));
});
