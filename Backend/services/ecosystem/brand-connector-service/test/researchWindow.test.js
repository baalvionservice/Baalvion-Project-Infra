'use strict';
const test = require('node:test');
const assert = require('node:assert');
process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const { speedWindow } = require('../service/researchExplorer');

const NOW = Date.UTC(2026, 11, 15, 12);
const H = 3_600_000;
const row = (id, hoursOld, views) => ({ id, title: `t${id}`, channel: 'c', channel_id: 'UC', subs: 5000, views, published: new Date(NOW - hoursOld * H).toISOString() });
// Sixteen older videos with a usual 1,000 views over ~40 days: about 1 view an hour.
const older = Array.from({ length: 16 }, (_, i) => row(`o${i}`, 1000 + i * 10, 1000));

test('a recent video pulling far more than the usual one, with few new uploads, is an open window', () => {
  const w = speedWindow([...older, row('hot', 48, 4000), row('a', 30, 20), row('b', 100, 15), row('c', 10, 5)], NOW);
  assert.equal(w.state, 'open');
  assert.equal(w.uploads_7d, 4);
  assert.equal(w.pulling[0].id, 'hot');
  assert.ok(w.pulling[0].views_per_hour >= 80);
});

test('the same pull with many new uploads is a crowded week', () => {
  const many = Array.from({ length: 6 }, (_, i) => row(`n${i}`, 20 + i * 10, 30));
  assert.equal(speedWindow([...older, row('hot', 48, 4000), ...many], NOW).state, 'crowded');
});

test('nothing unusual in the recent videos is quiet, and a thin snapshot is not judged', () => {
  assert.equal(speedWindow([...older, row('a', 50, 60)], NOW).state, 'quiet');
  assert.equal(speedWindow(older.slice(0, 5), NOW).state, 'not_enough');
  assert.equal(speedWindow([...older.slice(0, 6), row('hot', 48, 4000), row('b', 30, 1), row('c', 31, 1), row('d', 32, 1), row('e', 33, 1), row('f', 34, 1), row('g', 35, 1), row('h', 36, 1)], NOW).state, 'not_enough', 'needs 8 older videos');
});

test('very new or low-view videos are not counted as pulling', () => {
  assert.equal(speedWindow([...older, row('new', 5, 900), row('tiny', 48, 900)], NOW).state, 'quiet');
});
