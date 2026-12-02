'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const { allowFresh, normalise } = require('../controller/mediaPublicResearchController');

test('one address may start only a few fresh searches an hour, and another address is not affected', () => {
    const t = Date.parse('2026-12-01T10:00:00Z');
    for (let i = 0; i < 6; i++) assert.strictEqual(allowFresh('1.1.1.1', t + i * 1000), true);
    assert.strictEqual(allowFresh('1.1.1.1', t + 10_000), false, 'the seventh is refused');
    assert.strictEqual(allowFresh('2.2.2.2', t + 10_000), true, 'someone else is not affected');
    assert.strictEqual(allowFresh('1.1.1.1', t + 3_700_000), true, 'an hour later it is allowed again');
});

test('the same words in any case and spacing are one question', () => {
    assert.strictEqual(normalise('  Budget   TIPS '), 'budget tips');
    assert.strictEqual(normalise('how  To\tsave'), 'how to save');
});
