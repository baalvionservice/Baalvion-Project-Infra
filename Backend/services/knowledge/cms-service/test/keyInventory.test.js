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
