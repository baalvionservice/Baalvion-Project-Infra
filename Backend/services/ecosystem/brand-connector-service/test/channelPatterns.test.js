'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { patterns } = require('../service/channelPatterns');

const NOW = Date.UTC(2026, 11, 15, 12);
const DAY = 86_400_000;
// Tuesdays and Fridays at 09:00 UTC, newest first; videos with a number in the title get more views.
const make = (n) => Array.from({ length: n }, (_, i) => {
    const when = new Date(NOW - (i * 3.5 + 1) * DAY); when.setUTCHours(9, 0, 0, 0);
    const numbered = i % 2 === 0;
    return { title: numbered ? `${i + 3} ways to save` : 'How I save money', published: when.toISOString(), seconds: i % 5 === 0 ? 45 : 600, views: numbered ? 20000 : 8000 };
});

test('too few videos gives no pattern and says why', () => {
  const p = patterns(make(5), NOW);
  assert.equal(p.enough, false);
  assert.match(p.note, /at least 8/);
});

test('posting rhythm, format and title habits are read from the videos', () => {
  const p = patterns(make(20), NOW);
  assert.equal(p.enough, true);
  assert.equal(p.sample, 20);
  assert.ok(p.per_week >= 1.8 && p.per_week <= 2.3, `per week ${p.per_week}`);
  assert.equal(p.hours_utc[0].hour, 9);
  assert.equal(p.shorts.count, 4);
  assert.equal(p.shorts_share, 20);
  assert.equal(p.long.median_minutes, 10);
  const number = p.shapes.find((s) => s.key === 'number');
  assert.ok(number && number.times === 2.5, 'numbered titles get 2.5x the middle views');
  assert.equal(p.best_hours_utc[0].hour, 9);
});

test('a habit with too few videos on either side is not reported', () => {
  const few = make(20).map((v, i) => ({ ...v, title: i < 2 ? '5 ways to save' : 'How I save money' }));
  assert.equal(patterns(few, NOW).shapes.find((s) => s.key === 'number'), undefined);
});

test('bad rows are ignored', () => {
  const p = patterns([null, { title: 'x', published: 'nope', seconds: 1, views: 1 }, ...make(9)], NOW);
  assert.equal(p.sample, 9);
});
