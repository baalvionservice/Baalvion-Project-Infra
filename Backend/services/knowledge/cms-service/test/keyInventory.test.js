'use strict';
// The central key inventory is read-only and must never carry a secret or any part of one.
const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'development';
process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const { buildInventory } = require('../service/integrationService');

const NOW = new Date('2026-12-06T00:00:00Z');
const sites = [{ id: 's1', name: 'AI', slug: 'ai', domain: 'ai.baalvion.com' }, { id: 's2', name: 'Law', slug: 'law', domain: 'law.baalvion.com' }];
const row = (over) => ({ id: 'i', websiteId: 's1', provider: 'openai', category: 'ai', label: 'OpenAI', config: {}, secretHints: { apiKey: 'sk-****pu0A' }, enabled: true, status: 'configured', lastTestedAt: '2026-12-01T00:00:00Z', lastTestOk: true, lastTestMessage: 'ok', updatedAt: '2026-12-01T00:00:00Z', ...over });

test('a healthy key has no flags and exposes no secret hint', () => {
    const inv = buildInventory(sites, [row()], NOW);
    assert.equal(inv.items[0].flags.length, 0);
    assert.equal(inv.totals.needAttention, 0);
    assert.equal(JSON.stringify(inv).includes('pu0A'), false);
    assert.equal('secretHints' in inv.items[0], false);
    assert.equal(inv.items[0].fieldsSet, 1);
});

test('missing fields, no test, failed test, old keys and disabled keys are called out', () => {
    const inv = buildInventory(sites, [
        row({ id: 'a', provider: 'razorpay', category: 'payment', secretHints: { keyId: 'rzp_****' } }),
        row({ id: 'b', provider: 'openai', lastTestedAt: null }),
        row({ id: 'c', provider: 'gemini', lastTestOk: false }),
        row({ id: 'd', provider: 'stripe', category: 'payment', secretHints: { secretKey: 'x' }, updatedAt: '2025-01-01T00:00:00Z' }),
        row({ id: 'e', provider: 'twilio', enabled: false, secretHints: { accountSid: 'x', authToken: 'y' } }),
    ], NOW);
    const by = Object.fromEntries(inv.items.map((i) => [i.id, i]));
    assert.deepEqual(by.a.fieldsMissing, ['keySecret']);
    assert.ok(by.a.flags.includes('incomplete'));
    assert.ok(by.b.flags.includes('never_tested'));
    assert.ok(by.c.flags.includes('last_test_failed'));
    assert.ok(by.d.flags.includes('old'));
    assert.deepEqual(by.e.flags, ['disabled']);
    assert.equal(inv.totals.disabled, 1);
    assert.equal(inv.totals.needAttention, 4);
});

test('rows for unknown websites are dropped and the order is stable', () => {
    const inv = buildInventory(sites, [row({ id: 'x', websiteId: 'gone' }), row({ id: 'p', websiteId: 's2', provider: 'stripe', category: 'payment' }), row({ id: 'q' })], NOW);
    assert.deepEqual(inv.items.map((i) => i.id), ['q', 'p']);
    assert.equal(inv.totals.websites, 2);
});

test('only platform staff may read it', async () => {
    const { inventory } = require('../service/integrationService');
    await assert.rejects(() => inventory({ orgId: 'o', isPlatformAdmin: false }), (e) => e.statusCode === 403 || e.status === 403 || /platform staff/.test(e.message));
    await assert.rejects(() => inventory('some-org-id'), /platform staff/);
});

const { describeChange } = require('../service/keyHistory');

test('history: a first save is "created" and names the fields, never their values', () => {
    const c = describeChange({ existing: null, body: { secrets: { keySecret: 'TOPSECRET', keyId: 'rzp_live_x' } } });
    assert.deepEqual(c.actions, ['created']);
    assert.deepEqual(c.fields, ['keyId', 'keySecret']);
    assert.equal(JSON.stringify(c).includes('TOPSECRET'), false);
});

test('history: blank secret fields are not a rotation; real ones are', () => {
    const existing = { enabled: true, config: { mode: 'test' }, label: 'Razorpay' };
    assert.deepEqual(describeChange({ existing, body: { secrets: { keySecret: '' } } }).actions, []);
    assert.deepEqual(describeChange({ existing, body: { secrets: { keySecret: 'new' } } }), { actions: ['rotated'], fields: ['keySecret'] });
});

test('history: switching on or off and changing config are recorded separately', () => {
    const existing = { enabled: false, config: { mode: 'test' }, label: 'Razorpay' };
    const c = describeChange({ existing, body: { enabled: true, config: { mode: 'live' } } });
    assert.deepEqual(c.actions, ['enabled', 'updated']);
    assert.deepEqual(c.fields, ['config.mode']);
    assert.deepEqual(describeChange({ existing: { ...existing, enabled: true }, body: { enabled: false } }).actions, ['disabled']);
    assert.deepEqual(describeChange({ existing, body: { enabled: false, config: { mode: 'test' } } }).actions, []);
});

const { liveCheck, hasLiveCheck } = require('../service/liveChecks');
const httpStub = (resp, seen = {}) => ({ get: async (url, opts) => { seen.url = url; seen.opts = opts; if (resp instanceof Error) throw resp; return resp; } });

test('live checks: only the providers with a free read-only call have one', () => {
    for (const p of ['openai', 'anthropic', 'fal', 'dataforseo']) assert.equal(hasLiveCheck(p), true, p);
    for (const p of ['razorpay', 'stripe', 'payu', 'twilio']) assert.equal(hasLiveCheck(p), false, p);
    return liveCheck('razorpay', { secrets: {} }, httpStub({ ok: true })).then((r) => assert.equal(r, null));
});

test('live checks: an accepted key passes and the message never contains the key', async () => {
    const seen = {};
    const r = await liveCheck('openai', { secrets: { apiKey: 'sk-SECRET-123' } }, httpStub({ ok: true, status: 200, body: { data: [1, 2, 3] } }, seen));
    assert.deepEqual(r, { ok: true, message: 'Key accepted; 3 models visible' });
    assert.equal(seen.url, 'https://api.openai.com/v1/models');
    assert.equal(JSON.stringify(r).includes('SECRET'), false);
});

test('live checks: rejected, unreachable, missing and wrong-answer cases fail honestly', async () => {
    assert.equal((await liveCheck('openai', { secrets: { apiKey: 'k' } }, httpStub({ ok: false, status: 401 }))).message, 'The provider rejected this key');
    assert.equal((await liveCheck('fal', { secrets: { apiKey: 'k' } }, httpStub({ ok: false, status: 500 }))).message, 'The provider answered HTTP 500');
    assert.equal((await liveCheck('anthropic', { secrets: { apiKey: 'k' } }, httpStub(new Error('boom')))).message, 'Could not reach the provider');
    assert.equal((await liveCheck('dataforseo', { secrets: { login: 'l' } }, httpStub({ ok: true }))).message, 'Missing: password');
    assert.equal((await liveCheck('dataforseo', { secrets: { login: 'l', password: 'p' } }, httpStub({ ok: true, status: 200, body: { status_code: 40100 } }))).ok, false);
    const good = await liveCheck('dataforseo', { secrets: { login: 'l', password: 'p' }, config: {} }, httpStub({ ok: true, status: 200, body: { status_code: 20000, tasks: [{ result: [{ money: { balance: 12.5 } }] }] } }));
    assert.deepEqual(good, { ok: true, message: 'Login accepted; balance 12.50 USD' });
});

const { presenceCheck, nextStatus } = require('../service/integrationService');

test('a failed test never takes a working key away', () => {
    assert.equal(nextStatus('configured', false), 'configured');
    assert.equal(nextStatus('error', true), 'configured');
    assert.equal(nextStatus('unconfigured', false), 'unconfigured');
});

test('presence check: known providers need their fields, an unknown one just needs a key', () => {
    assert.equal(presenceCheck('razorpay', { keyId: 'a' }, {}).message, 'Missing: keySecret');
    assert.equal(presenceCheck('razorpay', { keyId: 'a', keySecret: 'b' }, {}).ok, true);
    assert.equal(presenceCheck('resend', { apiKey: 'x' }, {}).ok, true);
    assert.equal(presenceCheck('resend', {}, {}).ok, false);
});
