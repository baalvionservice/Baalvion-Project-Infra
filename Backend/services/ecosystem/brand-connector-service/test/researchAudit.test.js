'use strict';
const test = require('node:test');
const assert = require('node:assert');
process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const { analyse } = require('../controller/mediaResearchAuditController');

const rows = (n, f) => Array.from({ length: n }, (_, i) => ({ day: `2026-01-${String(i + 1).padStart(2, '0')}`, views: 100, watch_minutes: 200, subs_gained: 1, subs_lost: 0, ...f(i) }));

test('no data says so and never guesses', () => {
    assert.equal(analyse([], null)[0].id, 'no-data');
});
test('under 20 days is not compared', () => {
    const out = analyse(rows(12, () => ({})), null);
    assert.ok(out.some((f) => f.id === 'little-data'));
    assert.ok(!out.some((f) => f.id === 'views-trend'));
});
test('a views fall is a warning with the numbers in the text', () => {
    const out = analyse(rows(28, (i) => ({ views: i < 14 ? 100 : 40 })), null);
    const v = out.find((f) => f.id === 'views-trend');
    assert.equal(v.tone, 'warn');
    assert.match(v.text, /560/);
    assert.match(v.text, /-60%/);
});
test('many unsubscribes are flagged', () => {
    const out = analyse(rows(28, () => ({ subs_gained: 1, subs_lost: 1 })), null);
    assert.ok(out.some((f) => f.id === 'churn'));
});
test('upload cadence and formats come only from the public map', () => {
    const map = { videos: 5, days_between_uploads: 3, formats: { shorts: 2, long: 3 } };
    const out = analyse([], map);
    assert.equal(out.find((f) => f.id === 'cadence').tone, 'good');
    assert.ok(!analyse([], null).some((f) => f.id === 'cadence'));
});
