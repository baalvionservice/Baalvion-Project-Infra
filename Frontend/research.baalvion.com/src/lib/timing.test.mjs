import { test } from 'node:test';
import assert from 'node:assert/strict';
import { postedLine, windowView, gapPhrases, bestTimeAdvice, patternLines, zoneOffsetMinutes } from './timing.ts';

// Tue 2026-03-10 14:00 UTC: 9:00 AM in New York (EDT, UTC-4 → 10:00) — use a winter date to keep the sum plain.
const WINTER = Date.UTC(2026, 0, 13, 14, 0); // Tue 13 Jan 2026 14:00 UTC = 9:00 AM New York = 7:30 PM India

test('zone offsets follow daylight saving', () => {
  assert.equal(zoneOffsetMinutes('Asia/Kolkata', WINTER), 330);
  assert.equal(zoneOffsetMinutes('America/New_York', WINTER), -300);
  assert.equal(zoneOffsetMinutes('America/New_York', Date.UTC(2026, 6, 13, 14, 0)), -240);
});

test('a video is shown in its country time and the reader time', () => {
  const line = postedLine({ published: new Date(WINTER).toISOString(), country: 'US' }, 'Asia/Kolkata');
  assert.equal(line, 'Posted Tue 9:00 AM (morning) in the US (Eastern time) = Tue 7:30 PM your time.');
  assert.equal(postedLine({ published: new Date(WINTER).toISOString(), country: null }, 'Asia/Kolkata'), 'Posted Tue 7:30 PM your time (evening).');
  assert.equal(postedLine({ published: 'nonsense' }, 'UTC'), '');
});

test('speed window says only what the counts say', () => {
  const open = windowView({ state: 'open', uploads_7d: 3, pulling: [{ id: 'abcdefghijk', title: 'T', channel: 'C', subs: 10, views: 5000, published: new Date(WINTER).toISOString(), views_per_hour: 90 }] }, 'UTC');
  assert.equal(open.headline, 'Speed window: open');
  assert.match(open.lines[1], /about 4 new ones this week/);
  assert.equal(open.videos.length, 1);
  assert.equal(windowView({ state: 'quiet', uploads_7d: 1, pulling: [] }, 'UTC').videos.length, 0);
  assert.equal(windowView(undefined, 'UTC'), null);
  assert.equal(windowView({ state: 'open', uploads_7d: 1, pulling: [{ id: '../bad', title: 'x', channel: 'c', subs: 1, views: 1, published: '', views_per_hour: 1 }] }, 'UTC').videos.length, 0);
});

test('gaps keep open phrases with at least 3 videos, best first', () => {
  const g = gapPhrases([
    { phrase: 'a', videos: 5, small_wins: 1, median_views: 10, opening: 'open' },
    { phrase: 'b', videos: 4, small_wins: 3, median_views: 10, opening: 'open' },
    { phrase: 'c', videos: 2, small_wins: 9, median_views: 10, opening: 'open' },
    { phrase: 'd', videos: 9, small_wins: 9, median_views: 10, opening: 'crowded' },
  ]);
  assert.deepEqual(g.map((x) => x.phrase), ['b', 'a']);
});

test('best time advice needs enough winners and a known country', () => {
  const t = { enough: true, local_offset_hours: 5.5, days: [{ day: 'Saturday' }], hours: [{ hour: 19 }] };
  const a = bestTimeAdvice(t, 'IN', 'America/New_York', WINTER);
  assert.match(a.lines[0], /India most often posted on Sat around 7:00 PM their time/);
  assert.match(a.nudge, /does not guarantee views/);
  assert.equal(bestTimeAdvice({ enough: false }, 'IN', 'UTC', WINTER), null);
  assert.equal(bestTimeAdvice(t, 'ZZ', 'UTC', WINTER), null);
});

test('channel pattern lines', () => {
  const p = { channel: 'X', country: 'IN', subs: 1, enough: true, sample: 20, span_days: 70, per_week: 2, days_utc: [{ day: 6, videos: 8 }], hours_utc: [{ hour: 13, videos: 6 }], shorts_share: 25, long: { count: 15, median_minutes: 11, median_views: 1 }, shapes: [{ label: 'Question titles', times: 1.8, videos: 5 }] };
  const l = patternLines(p, 'UTC', WINTER);
  assert.match(l[1], /Mostly on Sat, around 6:30 PM in India = 1:00 PM your time/);
  assert.equal(l[2], '75% long videos, usually about 11 min; 25% Shorts.');
  assert.match(l[3], /Question titles: 1.8×/);
  assert.deepEqual(patternLines({ enough: false, note: 'Too few.' }, 'UTC', WINTER), ['Too few.']);
});
