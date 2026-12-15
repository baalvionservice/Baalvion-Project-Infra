'use strict';
const test = require('node:test');
const assert = require('node:assert');
const scan = require('../service/nicheScan');

const fakeDb = (done = []) => {
    const saved = [];
    return { saved, MediaResearchExplore: { findAll: async () => done, create: async (row) => { saved.push(row); return row; } } };
};
const plenty = async () => ({ left: 8000, searches_left: 100 });
const explore = async (api, { q }) => ({ taken_at: new Date().toISOString(), score: 50, q });

test('skips topics already checked in the last 30 days and starts with the biggest market', async () => {
    const database = fakeDb([{ q: scan.TOPICS[0], region: 'US' }]);
    const r = await scan.runDue({ database, quota: plenty, explore, count: 2 });
    assert.strictEqual(r.scanned, 2);
    assert.deepStrictEqual(database.saved.map((s) => `${s.q}|${s.region}`), [`${scan.TOPICS[1]}|US`, `${scan.TOPICS[2]}|US`]);
    assert.strictEqual(database.saved[0].created_by, 'auto');
    assert.strictEqual(database.saved[0].kind, 'keyword');
});

test('does nothing when the day is nearly used up, leaving room for people', async () => {
    const database = fakeDb();
    const r1 = await scan.runDue({ database, quota: async () => ({ left: 2000, searches_left: 100 }), explore, count: 2 });
    const r2 = await scan.runDue({ database, quota: async () => ({ left: 8000, searches_left: 50 }), explore, count: 2 });
    assert.deepStrictEqual([r1.scanned, r2.scanned, database.saved.length], [0, 0, 0]);
});

test('a failed search is not saved and a quota error stops the run', async () => {
    const database = fakeDb();
    const boom = async () => { const e = new Error('quota'); e.code = 'QUOTA'; throw e; };
    const r = await scan.runDue({ database, quota: plenty, explore: boom, count: 5 });
    assert.deepStrictEqual([r.scanned, r.failed, database.saved.length], [0, 1, 0]);
});

test('300 topics, each once', () => {
    assert.strictEqual(scan.TOPICS.length, 300);
    assert.strictEqual(new Set(scan.TOPICS).size, 300);
});
