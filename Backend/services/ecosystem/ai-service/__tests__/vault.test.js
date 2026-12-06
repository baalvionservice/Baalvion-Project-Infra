'use strict';
// Payment keys from the central vault (admin.baalvion.com) with the server's settings as the fallback.
// A stand-in vault server is used; nothing here calls Razorpay or the real CMS.
const http = require('node:http');

process.env.JWT_PUBLIC_KEY = 'test-public-key';

let entry;
let status;
let seen;
let server;
let url;

beforeAll(async () => {
    server = http.createServer((req, res) => {
        seen = { path: req.url, secret: req.headers['x-internal-secret'], service: req.headers['x-internal-service'] };
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ data: entry ? [entry] : [] }));
    });
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
    url = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => new Promise((ok) => server.close(ok)));

// Settings are read when the module loads, so each test loads a fresh copy.
const load = (vaultUrl = url) => {
    jest.resetModules();
    Object.assign(process.env, {
        RAZORPAY_KEY_ID: 'rzp_test_from_settings', RAZORPAY_KEY_SECRET: 'secret_from_settings', RAZORPAY_WEBHOOK_SECRET: 'whsec_from_settings',
        CMS_INTERNAL_URL: vaultUrl, INTERNAL_SERVICE_SECRET: 'shared-internal-secret', PAYMENT_SITE_SLUG: 'ai',
    });
    return require('../billing/razorpay');
};
const good = (over = {}) => ({
    provider: 'razorpay', category: 'payment', enabled: true, status: 'configured', config: { mode: 'test' },
    secrets: { keyId: 'rzp_test_from_vault', keySecret: 'secret_from_vault', webhookSecret: 'whsec_from_vault' }, ...over,
});
beforeEach(() => { entry = null; status = 200; seen = null; });

describe('Razorpay keys from the central vault', () => {
    test('with no vault entry the server settings are used', async () => {
        const razorpay = load();
        expect(await razorpay.refreshFromVault()).toBe('env');
        expect(razorpay.keyId()).toBe('rzp_test_from_settings');
        expect(razorpay.keySource()).toBe('env');
    });

    test('an enabled entry from the vault replaces the settings, and the vault is asked correctly', async () => {
        entry = good();
        const razorpay = load();
        expect(await razorpay.refreshFromVault()).toBe('vault');
        expect(razorpay.keyId()).toBe('rzp_test_from_vault');
        expect(razorpay.isConfigured()).toBe(true);
        expect(seen.path).toBe('/api/v1/internal/integrations/ai?category=payment&provider=razorpay');
        expect(seen.secret).toBe('shared-internal-secret');
        expect(seen.service).toBe('ai-service');
    });

    test('the webhook secret from the vault is the one that verifies webhooks', async () => {
        entry = good();
        const razorpay = load();
        await razorpay.refreshFromVault();
        const crypto = require('node:crypto');
        const body = '{"event":"payment.captured"}';
        const sign = (s) => crypto.createHmac('sha256', s).update(body).digest('hex');
        expect(razorpay.verifyWebhook(body, sign('whsec_from_vault'))).toBe(true);
        expect(razorpay.verifyWebhook(body, sign('whsec_from_settings'))).toBe(false);
    });

    test('a disabled or incomplete entry is ignored', async () => {
        for (const bad of [good({ enabled: false }), good({ status: 'unconfigured' }), good({ secrets: { keyId: 'rzp_test_only_id' } }), good({ provider: 'stripe' })]) {
            entry = bad;
            const razorpay = load();
            expect(await razorpay.refreshFromVault()).toBe('env');
            expect(razorpay.keyId()).toBe('rzp_test_from_settings');
        }
    });

    test('a vault outage keeps the last good keys instead of stopping payments', async () => {
        entry = good();
        const razorpay = load();
        await razorpay.refreshFromVault();
        status = 500;
        expect(await razorpay.refreshFromVault()).toBe('vault');
        expect(razorpay.keyId()).toBe('rzp_test_from_vault');
    });

    test('an unreachable vault at start leaves the settings in place', async () => {
        const razorpay = load('http://127.0.0.1:1');
        expect(await razorpay.refreshFromVault()).toBe('env');
        expect(razorpay.isConfigured()).toBe(true);
        expect(razorpay.keyId()).toBe('rzp_test_from_settings');
    });

    test('without the vault settings nothing is asked at all', async () => {
        const razorpay = load('');
        seen = null;
        expect(await razorpay.refreshFromVault()).toBe('env');
        expect(seen).toBe(null);
    });

    test('a rotated key in the console is picked up on the next refresh', async () => {
        entry = good();
        const razorpay = load();
        await razorpay.refreshFromVault();
        entry = good({ secrets: { keyId: 'rzp_test_rotated', keySecret: 'secret_rotated' } });
        await razorpay.refreshFromVault();
        expect(razorpay.keyId()).toBe('rzp_test_rotated');
    });
});

describe('Provider keys from the central vault', () => {
    const openaiEntry = (over = {}) => ({ provider: 'openai', category: 'ai', enabled: true, status: 'configured', config: {}, secrets: { apiKey: 'sk-from-vault' }, ...over });

    test('an enabled "ai" entry is used, and is asked for correctly', async () => {
        entry = openaiEntry();
        load();
        const vault = require('../billing/vault');
        vault.forget();
        const got = await vault.integration('ai', 'openai');
        expect(got.secrets.apiKey).toBe('sk-from-vault');
        expect(seen.path).toBe('/api/v1/internal/integrations/ai?category=ai&provider=openai');
        expect(seen.secret).toBe('shared-internal-secret');
    });

    test('disabled, unconfigured, wrong-category or unreachable entries fall through to the next source', async () => {
        for (const bad of [openaiEntry({ enabled: false }), openaiEntry({ status: 'unconfigured' }), openaiEntry({ category: 'payment' }), openaiEntry({ provider: 'fal' }), openaiEntry({ secrets: {} })]) {
            entry = bad;
            load();
            const vault = require('../billing/vault');
            vault.forget();
            expect(await vault.integration('ai', 'openai')).toBeNull();
        }
        entry = openaiEntry(); status = 500;
        load();
        const vault = require('../billing/vault');
        vault.forget();
        expect(await vault.integration('ai', 'openai')).toBeNull();
        expect(await vault.integration('ai', 'openai', { fetcher: async () => { throw new Error('down'); } })).toBeNull();
    });

    test('the answer is kept briefly, so generation does not ask the console every time', async () => {
        entry = openaiEntry();
        load();
        const vault = require('../billing/vault');
        vault.forget();
        let calls = 0;
        const fetcher = async () => { calls += 1; return { ok: true, json: async () => ({ data: [openaiEntry()] }) }; };
        await vault.integration('ai', 'openai', { fetcher });
        await vault.integration('ai', 'openai', { fetcher });
        expect(calls).toBe(1);
    });

    test('a central key outranks the key saved in the AI console and the environment', async () => {
        entry = openaiEntry();
        load();
        const vault = require('../billing/vault');
        vault.forget();
        const providers = require('../service/providers');
        const { values, sources } = await providers.credentials('openai');
        expect(values.api_key).toBe('sk-from-vault');
        expect(sources.api_key).toBe('central');
        entry = null; vault.forget();
        const fallback = await providers.credentials('openai');
        expect(fallback.sources.api_key).not.toBe('central');
    });
});
