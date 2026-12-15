'use strict';
const test = require('node:test');
const assert = require('node:assert');
const sync = require('../service/trendingSync');

const fakeDb = (freshRegions = []) => {
    const saved = [];
    return { saved, MediaResearchExplore: { findAll: async () => freshRegions.map((region) => ({ region })), create: async (row) => { saved.push(row); return row; } } };
};
const item = { id: 'v1', snippet: { title: 'T', channelTitle: 'C', channelId: 'c', publishedAt: new Date(Date.now() - 3_600_000).toISOString(), description: '' }, statistics: { viewCount: '1000' }, contentDetails: { duration: 'PT5M' } };
const api = async () => ({ items: [item] });

test('refreshes only the countries whose saved list is older than 50 minutes', async () => {
    const database = fakeDb(['US']);
    const r = await sync.runDue({ api, database, regions: ['US', 'GB', 'IN'], units: async () => 100 });
    assert.deepStrictEqual([r.refreshed, r.skipped, r.failed], [2, 1, 0]);
    assert.deepStrictEqual(database.saved.map((s) => s.region), ['GB', 'IN']);
    assert.strictEqual(database.saved[0].created_by, 'system');
    assert.strictEqual(database.saved[0].kind, 'trending');
});

test('stops when the allowance is used up, and does not save a failed country', async () => {
    const database = fakeDb();
    let n = 0;
    const r = await sync.runDue({ api, database, regions: ['US', 'GB', 'IN'], units: async () => (n++ < 1 ? 5 : 0) });
    assert.strictEqual(r.refreshed, 1);
    const boom = async () => { const e = new Error('quota'); e.code = 'QUOTA'; throw e; };
    const d2 = fakeDb();
    const r2 = await sync.runDue({ api: boom, database: d2, regions: ['US', 'GB'], units: async () => 100 });
    assert.deepStrictEqual([r2.refreshed, r2.failed, d2.saved.length], [0, 1, 0]);
});

test('lists 100+ countries and each code once', () => {
    assert.ok(sync.REGIONS.length > 100);
    assert.strictEqual(new Set(sync.REGIONS).size, sync.REGIONS.length);
});
