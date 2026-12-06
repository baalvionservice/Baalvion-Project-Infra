'use strict';
const test = require('node:test');
const assert = require('node:assert');
const t = require('../service/researchTrends');

const NOW = Date.parse('2026-12-06T12:00:00Z');
const weeks = (values) => values.map((value, i) => {
    const to = new Date(Date.parse('2026-12-05T00:00:00Z') - (values.length - 1 - i) * 7 * 86_400_000).toISOString().slice(0, 10);
    return { from: to, to, value };
});
const flat = (n, v) => Array.from({ length: n }, () => v);

test('direction: rising, declining and steady need a clear change in the last 8 full weeks', () => {
    assert.strictEqual(t.direction(weeks([...flat(44, 30), ...flat(8, 20), ...flat(8, 40)]), NOW).trend, 'rising');
    assert.strictEqual(t.direction(weeks([...flat(44, 30), ...flat(8, 40), ...flat(8, 20)]), NOW).trend, 'declining');
    assert.strictEqual(t.direction(weeks(flat(52, 30)), NOW).trend, 'steady');
    assert.strictEqual(t.direction(weeks([...flat(44, 30), ...flat(8, 30), ...flat(8, 32)]), NOW).trend, 'steady', 'a 7% move is not a trend');
});

test('direction: says unclear instead of guessing', () => {
    assert.strictEqual(t.direction(weeks(flat(10, 40)), NOW).trend, 'unclear', 'too few weeks');
    assert.strictEqual(t.direction(weeks(flat(52, 2)), NOW).trend, 'unclear', 'almost no interest');
    assert.strictEqual(t.direction(weeks([...flat(44, 30), ...flat(8, null), ...flat(8, 40)]), NOW).trend, 'unclear', 'a gap before the recent weeks');
    assert.strictEqual(t.direction([], NOW).trend, 'unclear');
});

test('direction: a week still in progress is left out', () => {
    const pts = weeks([...flat(51, 30), 0]);
    pts[51].to = '2026-12-12';
    assert.strictEqual(t.direction(pts, NOW).trend, 'steady', 'the unfinished final week of 0 does not make it decline');
});

test('keywords in any order and case are one saved answer', () => {
    assert.strictEqual(t.cacheKey(['Budget  Tips', 'save money']), t.cacheKey(['SAVE MONEY', 'budget tips', 'budget tips']));
    assert.notStrictEqual(t.cacheKey(['a b']), t.cacheKey(['a', 'b']));
});

test('locations: real countries map, unknown ones do not', () => {
    assert.strictEqual(t.locationFor('us'), 2840);
    assert.ok(t.locationFor('IN') > 0);
    assert.strictEqual(t.locationFor('ZZ'), null);
});

test('parse: one series per keyword in order, gaps stay empty, cost is kept', () => {
    const body = { status_code: 20000, cost: 0.011, tasks: [{ status_code: 20000, result: [{ items: [{ type: 'google_trends_graph', data: [
        { date_from: '2026-01-04', date_to: '2026-01-10', missing_data: false, values: [10, 50] },
        { date_from: '2026-01-11', date_to: '2026-01-17', missing_data: false, values: [null, 70] },
        { date_from: '2026-01-18', date_to: '2026-01-24', missing_data: true, values: [null, null] },
    ] }] }] }] };
    const out = t.parse(body, ['one', 'two'], NOW);
    assert.deepStrictEqual(out.series.map((s) => [s.keyword, s.peak, s.weeks_with_data]), [['one', 10, 1], ['two', 70, 2]]);
    assert.strictEqual(out.series[0].points[1].value, null);
    assert.strictEqual(out.cost_usd, 0.011);
});

test('parse: an error or empty answer throws and never fakes a graph', () => {
    assert.throws(() => t.parse({ status_code: 40100 }, ['a']), /did not accept/);
    assert.throws(() => t.parse({ status_code: 20000, tasks: [{ status_code: 40501 }] }, ['a']), /could not answer/);
    assert.throws(() => t.parse({ status_code: 20000, tasks: [{ status_code: 20000, result: [{ items: [] }] }] }, ['a']), /No trend data/);
});

test('fetch: refuses without keys, with an unknown country, or with too many keywords, and spends nothing', async () => {
    let calls = 0;
    const fetchImpl = async () => { calls++; return { ok: true, json: async () => ({}) }; };
    delete process.env.DATAFORSEO_LOGIN; delete process.env.DATAFORSEO_PASSWORD;
    await assert.rejects(t.fetchTrends({ keywords: ['a b'], region: 'US', fetchImpl }), /not connected/);
    process.env.DATAFORSEO_LOGIN = 'x'; process.env.DATAFORSEO_PASSWORD = 'y';
    await assert.rejects(t.fetchTrends({ keywords: ['a b'], region: 'ZZ', fetchImpl }), /not available for that country/);
    await assert.rejects(t.fetchTrends({ keywords: ['a', 'b', 'c', 'd', 'e', 'f'], region: 'US', fetchImpl }), /1 to 5/);
    assert.strictEqual(calls, 0);
    delete process.env.DATAFORSEO_LOGIN; delete process.env.DATAFORSEO_PASSWORD;
});

test('fetch: one request, the right body, keys only in the header, a provider failure is not retried', async () => {
    process.env.DATAFORSEO_LOGIN = 'login'; process.env.DATAFORSEO_PASSWORD = 'secret';
    const seen = [];
    const fetchImpl = async (url, init) => { seen.push({ url, init }); return { ok: false, status: 500 }; };
    await assert.rejects(t.fetchTrends({ keywords: ['budget tips'], region: 'US', language: 'en', fetchImpl }), /not available right now/);
    assert.strictEqual(seen.length, 1, 'no retry');
    const body = JSON.parse(seen[0].init.body)[0];
    assert.deepStrictEqual([body.type, body.time_range, body.location_code, body.keywords], ['youtube', 'past_12_months', 2840, ['budget tips']]);
    assert.ok(!seen[0].init.body.includes('secret') && !seen[0].url.includes('secret'));
    assert.match(seen[0].init.headers.Authorization, /^Basic /);
    delete process.env.DATAFORSEO_LOGIN; delete process.env.DATAFORSEO_PASSWORD;
});
