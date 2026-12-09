import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCaptions, forAi, captionAt, clipProblem, recordingType, frame, clock, MAX_TRANSCRIPT } from './clips.ts';

const SRT = '1\r\n00:00:01,000 --> 00:00:04,500\r\nHello <i>everyone</i>\r\nand welcome\r\n\r\n2\r\n00:01:02,250 --> 00:01:05,000\r\n{\\an8}Second line\r\n';
const VTT = 'WEBVTT\n\nNOTE made by hand\n\n00:03.000 --> 00:06.000 position:50%\nShort times work\n\nbad block\n\n01:00:00.000 --> 00:59:00.000\nbackwards';

test('reads SRT with tags and positions removed', () => {
  assert.deepEqual(parseCaptions(SRT), [{ start: 1, end: 4.5, text: 'Hello everyone and welcome' }, { start: 62.25, end: 65, text: 'Second line' }]);
});

test('reads WebVTT and skips what is not a timed line', () => {
  assert.deepEqual(parseCaptions(VTT), [{ start: 3, end: 6, text: 'Short times work' }]);
  assert.deepEqual(parseCaptions('just some notes'), []);
});

test('sends only as much transcript as one request takes, and says when it cut', () => {
  const long = Array.from({ length: 400 }, (_, i) => ({ start: i, end: i + 1, text: 'x'.repeat(300) }));
  const r = forAi(long);
  assert.equal(r.cut, true);
  assert.ok(r.cues.reduce((n, c) => n + c.t.length, 0) <= MAX_TRANSCRIPT);
  assert.equal(forAi(long.slice(0, 3)).cut, false);
});

test('finds the caption for a moment', () => {
  const cues = parseCaptions(SRT);
  assert.equal(captionAt(cues, 2), 'Hello everyone and welcome');
  assert.equal(captionAt(cues, 4.5), '');
});

test('refuses clips that are backwards, too short, too long or past the end', () => {
  assert.equal(clipProblem(10, 40, 100), '');
  for (const [a, b, d] of [[5, 5, 100], [9, 4, 100], [0, 2, 100], [0, 181, 600], [90, 120, 100], [-1, 10, 100], [0, NaN, 100]]) assert.notEqual(clipProblem(a, b, d), '');
});

test('records MP4 when the browser can, else WebM', () => {
  assert.equal(recordingType(() => true).ext, 'mp4');
  assert.equal(recordingType((t) => t.startsWith('video/webm')).ext, 'webm');
  assert.equal(recordingType(() => false), null);
});

test('a wide video becomes tall by cutting the sides, where asked', () => {
  const mid = frame(1920, 1080, '9:16', 0.5);
  assert.deepEqual([mid.w, mid.h], [1080, 1920]);
  assert.ok(Math.abs(mid.sw - 607.5) < 0.1 && Math.abs(mid.sx - (1920 - 607.5) / 2) < 0.1 && mid.sy === 0);
  assert.equal(frame(1920, 1080, '9:16', 0).sx, 0);
  assert.ok(Math.abs(frame(1920, 1080, '9:16', 7).sx - (1920 - 607.5)) < 0.1);
  assert.deepEqual(frame(3840, 2160, 'original', 0.5), { w: 1920, h: 1080, sx: 0, sy: 0, sw: 3840, sh: 2160 });
});

test('shows time as minutes and seconds', () => assert.equal(clock(125.9), '2:05'));
