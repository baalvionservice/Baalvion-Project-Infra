'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { statsFor, clear } = require('../service/youtubeStats');

const ID = 'UC' + 'a'.repeat(22);
const HIDDEN = 'UC' + 'b'.repeat(22);
const reply = (items, calls) => async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ items }) };
};
const item = (id, extra = {}) => ({ id, statistics: { subscriberCount: '1200', viewCount: '34000', videoCount: '56', ...extra } });

test('without a key nothing is asked', async () => {
    delete process.env.MEDIA_YOUTUBE_API_KEY;
    const calls = [];
    assert.deepStrictEqual(await statsFor([ID], { fetcher: reply([item(ID)], calls) }), {});
    assert.strictEqual(calls.length, 0);
});

test('only real channel IDs are sent, the key stays out of the address, and answers are reused', async () => {
    process.env.MEDIA_YOUTUBE_API_KEY = 'secret-key';
    clear();
    const calls = [];
    const fetcher = reply([item(ID), item(HIDDEN, { hiddenSubscriberCount: true })], calls);
    const first = await statsFor([ID, HIDDEN, '@handle', ID], { fetcher, now: 0 });
    assert.deepStrictEqual(first[ID], { subscribers: 1200, views: 34000, videos: 56 });
    assert.strictEqual(first[HIDDEN].subscribers, null);
    assert.ok(!calls[0].url.includes('secret-key') && !calls[0].url.includes('handle'));
    assert.strictEqual(calls[0].options.headers['X-Goog-Api-Key'], 'secret-key');
    await statsFor([ID], { fetcher, now: 60_000 });
    assert.strictEqual(calls.length, 1);
    await statsFor([ID], { fetcher, now: 7 * 60 * 60_000 });
    assert.strictEqual(calls.length, 2);
});

test('a failure leaves a gap instead of breaking the page', async () => {
    process.env.MEDIA_YOUTUBE_API_KEY = 'secret-key';
    clear();
    const log = console.error;
    console.error = () => {};
    assert.deepStrictEqual(await statsFor([ID], { fetcher: async () => ({ ok: false, status: 403 }) }), {});
    console.error = log;
    delete process.env.MEDIA_YOUTUBE_API_KEY;
});
