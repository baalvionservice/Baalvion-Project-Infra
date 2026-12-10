'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { pool, formats } = require('../service/discover');

const video = (id, over = {}) => ({ id, title: 'A plain title', channel: 'c', subs: 1000, views: 9000, times_channel_size: 9, seconds: 600, published: '2026-12-01', ...over });
const row = (region, ranking) => ({ q: 'topic', region, result: { ranking } });

test('pool keeps small channels that beat their size, once each, best first', () => {
    const rows = [
        row('US', [video('a'), video('big', { subs: 500000 }), video('weak', { times_channel_size: 2 }), video('short', { seconds: 30 })]),
        row('IN', [video('a', { times_channel_size: 12 }), video('b', { times_channel_size: 20 })]),
    ];
    assert.deepStrictEqual(pool(rows).map((v) => [v.id, v.region]), [['b', 'IN'], ['a', 'IN']]);
    assert.ok(pool(rows, { shorts: true }).some((v) => v.id === 'short'));
});

test('formats counts title shapes and drops rare ones', () => {
    const list = ['5 ways to save', 'I made $100 today', 'Top 10 tools', 'Why is it so?', 'Goa in 2026'].map((title, i) => video(String(i), { title }));
    const found = formats(list);
    assert.deepStrictEqual(found.map((f) => f.key), ['number']);
    assert.strictEqual(found[0].videos, 3);
    assert.strictEqual(found[0].share, 60);
});
