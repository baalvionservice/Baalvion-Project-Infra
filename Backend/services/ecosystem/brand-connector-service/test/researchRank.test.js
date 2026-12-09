'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const r = require('../service/researchRank');

const item = (video, channel) => ({ id: { videoId: video }, snippet: { channelId: channel } });
const list = Array.from({ length: 60 }, (_, i) => item(`v${String(i + 1).padStart(10, '0')}`, `UC${i % 2 ? 'odd' : 'even'}`));

test('locate: a video is found at its 1-based position', () => {
    assert.strictEqual(r.locate(list, { kind: 'video', target_id: 'v0000000003' }), 3);
});

test('locate: a channel is found at its best (first) position', () => {
    assert.strictEqual(r.locate(list, { kind: 'channel', target_id: 'UCodd' }), 2);
    assert.strictEqual(r.locate(list, { kind: 'channel', target_id: 'UCeven' }), 1);
});

test('locate: nothing beyond the first 50, and not found is null', () => {
    assert.strictEqual(r.locate(list, { kind: 'video', target_id: 'v0000000051' }), null);
    assert.strictEqual(r.locate(list, { kind: 'video', target_id: 'nope' }), null);
    assert.strictEqual(r.locate([], { kind: 'channel', target_id: 'UCx' }), null);
    assert.strictEqual(r.locate(undefined, { kind: 'channel', target_id: 'UCx' }), null);
});

test('locate: items without a video id are not counted', () => {
    const mixed = [{ id: { channelId: 'UCx' }, snippet: {} }, item('v0000000001', 'UCa')];
    assert.strictEqual(r.locate(mixed, { kind: 'video', target_id: 'v0000000001' }), 1);
});

test('parseVideoId: ids and common links, nothing else', () => {
    const id = 'dQw4w9WgXcQ';
    for (const input of [id, `https://www.youtube.com/watch?v=${id}&t=5`, `youtu.be/${id}`, `https://m.youtube.com/shorts/${id}`, `https://youtube.com/live/${id}`, `https://www.youtube.com/embed/${id}`]) {
        assert.strictEqual(r.parseVideoId(input), id, input);
    }
    for (const input of ['', 'short', 'https://evil.example/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/@somebody', 'https://www.youtube.com/watch?v=tooshort', null]) {
        assert.strictEqual(r.parseVideoId(input), null, String(input));
    }
});

test('limits: the plan value wins, else a default by plan id, else the free default', () => {
    assert.strictEqual(r.limitFor({ id: 'creator', rankTracks: 7 }), 7);
    assert.strictEqual(r.limitFor({ id: 'creator' }), 20);
    assert.strictEqual(r.limitFor({ id: 'agency' }), 100);
    assert.strictEqual(r.limitFor({ id: 'retired-plan' }), 3);
});

test('normalise: lower case and single spaces', () => {
    assert.strictEqual(r.normalise('  Budget   TRAVEL '), 'budget travel');
});
