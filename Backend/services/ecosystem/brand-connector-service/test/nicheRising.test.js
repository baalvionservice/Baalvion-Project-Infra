'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { rising } = require('../service/nicheRising');

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 15);
const row = (q, daysAgo, score, wins, over = {}) => ({ q, region: 'US', language: 'en', explored_at: new Date(NOW - daysAgo * DAY), result: { score, small_wins: wins, verdict: { verdict: 'wait', checks: [{ id: 'sample', ok: true }] }, ...over } });

test('a niche checked twice a week apart whose score rose is listed with both readings', () => {
  const out = rising([row('meal prep', 0, 62, 4), row('meal prep', 9, 50, 2)]);
  assert.equal(out.length, 1);
  assert.equal(out[0].score_change, 12);
  assert.equal(out[0].wins_change, 2);
  assert.equal(out[0].days, 9);
  assert.equal(out[0].from.score, 50);
  assert.equal(out[0].to.score, 62);
});

test('one check, checks too close together, or too small a move are not blooming', () => {
  assert.deepEqual(rising([row('a', 0, 70, 5)]), []);
  assert.deepEqual(rising([row('a', 0, 70, 5), row('a', 3, 50, 1)]), [], 'under six days apart');
  assert.deepEqual(rising([row('a', 0, 55, 4), row('a', 9, 52, 3)]), [], 'a small rise is noise');
  assert.deepEqual(rising([row('a', 0, 70, 1), row('a', 9, 40, 0)]), [], 'needs two small-channel wins now');
});

test('a falling score is never listed even if wins rose', () => {
  assert.deepEqual(rising([row('a', 0, 45, 5), row('a', 9, 50, 2)]), []);
});

test('unjudged answers are ignored and the order is biggest rise first', () => {
  const bad = row('b', 9, 10, 0, { verdict: { verdict: 'unclear', checks: [{ id: 'sample', ok: false }] } });
  const out = rising([row('b', 0, 80, 6), bad, row('c', 0, 66, 3), row('c', 8, 50, 1), row('d', 0, 70, 3), row('d', 8, 60, 1)]);
  assert.deepEqual(out.map((x) => x.q), ['c', 'd']);
});

test('the same keyword in two countries is kept apart', () => {
  const uk = { ...row('meal prep', 0, 70, 4), region: 'GB' };
  const ukOld = { ...row('meal prep', 9, 50, 1), region: 'GB' };
  const out = rising([row('meal prep', 0, 40, 3), uk, ukOld]);
  assert.equal(out.length, 1);
  assert.equal(out[0].region, 'GB');
});
