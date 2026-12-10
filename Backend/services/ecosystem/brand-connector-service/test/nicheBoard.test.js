'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { board } = require('../service/nicheBoard');

const row = (q, verdict, score, extra = {}) => ({
    q, region: 'US', language: 'en', explored_at: new Date(),
    result: { score, verdict: { verdict, checks: [{ id: 'sample', ok: verdict !== 'unclear', title: 'a', detail: 'b' }] }, ranking: [{ id: '1', title: 't', channel: 'c', times_channel_size: 2 }, { id: '2', title: 'u', channel: 'c', times_channel_size: 9 }], ...extra },
});

test('one card per keyword and country, newest wins, best score first', () => {
    const out = board([row('a', 'wait', 40), row('a', 'enter', 90), row('b', 'enter', 70)]);
    assert.deepStrictEqual(out.map((c) => [c.q, c.score]), [['b', 70], ['a', 40]]);
    assert.strictEqual(out[0].channels, 1);
    assert.strictEqual(out[0].videos[0].id, '2');
});

test('keywords with too few videos to judge, or older answers without a verdict, are left off', () => {
    assert.deepStrictEqual(board([row('a', 'unclear', 40), { q: 'old', region: 'US', result: { score: 50 } }]), []);
});
