'use strict';
const test = require('node:test');
const assert = require('node:assert');
const weekly = require('../service/trendingWeekly');

const HOUR = 3_600_000;
const t0 = Date.parse('2026-12-10T00:00:00Z');
const row = (region, hours, items) => ({ region, explored_at: new Date(t0 + hours * HOUR).toISOString(), result: { items } });
const v = (id, views) => ({ id, title: `T ${id}`, channel: `C ${id}`, views });

test('ranks by views gained per hour between the first and last list', () => {
    const rows = [
        row('GB', 0, [v('a', 1000), v('b', 1000)]), row('GB', 24, [v('a', 5000), v('b', 25_000)]),
        row('US', 6, [v('a', 2000)]),
    ];
    const r = weekly.summarise(rows, t0 + 48 * HOUR);
    assert.deepStrictEqual(r.world.map((x) => [x.id, x.per_hour, x.gained, x.hours]), [['b', 1000, 24000, 24], ['a', 167, 4000, 24]]);
    assert.deepStrictEqual(r.world[1].regions, ['GB', 'US']);
    assert.strictEqual(r.regions.GB.length, 2);
    assert.strictEqual(r.regions.US.length, 1);
});

test('leaves out a video seen once, or seen less than 12 hours apart, or not growing', () => {
    const rows = [row('GB', 0, [v('once', 10), v('short', 10), v('flat', 100)]), row('GB', 6, [v('short', 99_999)]), row('GB', 20, [v('flat', 100)])];
    const r = weekly.summarise(rows, t0 + 30 * HOUR);
    assert.strictEqual(r.world.length, 0);
    assert.strictEqual(r.videos_seen, 3);
    assert.strictEqual(r.videos_with_growth, 0);
});

test('empty input gives an empty page, not an error', () => {
    const r = weekly.summarise([], t0);
    assert.deepStrictEqual([r.lists, r.world.length, r.from], [0, 0, null]);
});

test('builds once a day: skips when one was saved lately', async () => {
    const made = [];
    const database = { MediaResearchExplore: { findOne: async () => ({ id: 1 }), create: async (r) => made.push(r) } };
    assert.deepStrictEqual(await weekly.maybeBuild({ database }), { skipped: 'already built today' });
    assert.strictEqual(made.length, 0);
});
