'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const counters = new Map();
const stub = (rel, exports) => {
    const file = require.resolve(path.join(__dirname, '..', rel));
    require.cache[file] = { id: file, filename: file, loaded: true, exports };
};
stub('config/appConfig', { quota: { freeDailyLimit: 3 } });
stub('config/redisClient', {
    incr: async (k) => { counters.set(k, (counters.get(k) || 0) + 1); return counters.get(k); },
    expire: async () => {},
});
const { quota } = require('../middleware/quota');

const request = async (apiKey) => {
    const headers = {};
    let error;
    await quota({ apiKey }, { set: (k, v) => { headers[k] = v; } }, (e) => { error = e; });
    return { status: error ? error.statusCode : 200, remaining: Number(headers['X-RateLimit-Remaining']) };
};
const key = (keyId, orgId, scopes = []) => ({ keyId, orgId, scopes });

test('a second key does not give an organization a second allowance', async () => {
    counters.clear();
    for (let i = 0; i < 3; i += 1) assert.strictEqual((await request(key('k1', 'org-a'))).status, 200);
    assert.strictEqual((await request(key('k1', 'org-a'))).status, 429);
    assert.strictEqual((await request(key('k2', 'org-a'))).status, 429);
});

test('organizations do not share an allowance, and keys without one count alone', async () => {
    counters.clear();
    for (let i = 0; i < 3; i += 1) await request(key('k1', 'org-a'));
    assert.strictEqual((await request(key('k3', 'org-b'))).status, 200);
    assert.strictEqual((await request(key('site', null))).status, 200);
    assert.strictEqual((await request(key('site2', null))).remaining, 2);
});

test('each key still has its own count for the usage page', async () => {
    counters.clear();
    await request(key('k1', 'org-a'));
    await request(key('k2', 'org-a'));
    await request(key('k2', 'org-a'));
    const day = new Date().toISOString().slice(0, 10);
    assert.strictEqual(counters.get(`news:quota:k1:${day}`), 1);
    assert.strictEqual(counters.get(`news:quota:k2:${day}`), 2);
    assert.strictEqual(counters.get(`news:quota:org:org-a:${day}`), 3);
});

test('a key without an organization is counted once per request', async () => {
    counters.clear();
    assert.strictEqual((await request(key('site', null, ['quota:50']))).remaining, 49);
    assert.strictEqual((await request(key('site', null, ['quota:50']))).remaining, 48);
});
