'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { splitDateRange } = require('../lib/dateWindows');

// One result per day per `perDay`, so a window's hit count is days × perDay.
const counter = (perDay, calls = []) => async (a, b) => {
    calls.push([a, b]);
    const days = (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000 + 1;
    return days * perDay;
};

test('a range under the cap is one window', async () => {
    const w = await splitDateRange('2024-01-01', '2024-01-31', counter(10), 10000);
    assert.deepEqual(w, [{ from: '2024-01-01', to: '2024-01-31', hits: 310 }]);
});

test('a large range is split into contiguous windows that cover every day once', async () => {
    const w = await splitDateRange('2020-01-01', '2026-12-05', counter(50), 10000);
    assert.ok(w.length > 1);
    assert.ok(w.every((x) => x.hits <= 10000 && !x.truncated));
    assert.equal(w[0].from, '2020-01-01');
    assert.equal(w.at(-1).to, '2026-12-05');
    for (let i = 1; i < w.length; i++) {
        const next = new Date(Date.parse(`${w[i - 1].to}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
        assert.equal(w[i].from, next, `gap or overlap between window ${i - 1} and ${i}`);
    }
    const total = w.reduce((s, x) => s + x.hits, 0);
    const days = (Date.parse('2026-12-05') - Date.parse('2020-01-01')) / 86400000 + 1;
    assert.equal(total, days * 50);
});

test('a single day over the cap is kept and flagged, not dropped', async () => {
    const w = await splitDateRange('2024-03-01', '2024-03-02', counter(20000), 10000);
    assert.deepEqual(w, [
        { from: '2024-03-01', to: '2024-03-01', hits: 20000, truncated: true },
        { from: '2024-03-02', to: '2024-03-02', hits: 20000, truncated: true },
    ]);
});

test('empty windows are skipped and a reversed range yields nothing', async () => {
    assert.deepEqual(await splitDateRange('2024-01-01', '2024-01-31', async () => 0), []);
    assert.deepEqual(await splitDateRange('2024-02-01', '2024-01-01', counter(1)), []);
});
