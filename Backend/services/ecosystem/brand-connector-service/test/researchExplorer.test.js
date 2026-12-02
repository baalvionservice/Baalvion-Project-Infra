'use strict';
const test = require('node:test');
const assert = require('node:assert');
const x = require('../service/researchExplorer');

const row = (over) => ({ rank: 1, id: 'v', title: 't', subs: 5000, views: 20000, seconds: 600, published: '2026-11-03T10:00:00Z', tags: [], hashtags: [], ...over });

test('tags and hashtags that repeat are listed with how the videos did; one-offs are not', () => {
    const rows = [
        row({ tags: ['Budget', 'saving'], hashtags: ['money'], views: 1000 }),
        row({ tags: ['budget'], hashtags: ['money'], views: 3000 }),
        row({ tags: ['#budget'], views: 5000 }),
        row({ tags: ['loneliness'], views: 9999 }),
    ];
    const tags = x.tagUse(rows);
    assert.deepStrictEqual(tags.map((t) => t.tag), ['budget', 'money']);
    assert.strictEqual(tags[0].videos, 3);
    assert.strictEqual(tags[0].avg_views, 3000);
});

test('best posting times need enough winners, and are read in the country\'s own time', () => {
    // 8 winners: videos published on Mondays at 10:00 UTC, which is 15:30 in India.
    const winners = Array.from({ length: 8 }, () => row({ published: '2026-11-02T10:00:00Z', views: 50000, subs: 5000 }));
    const times = x.postingTimes(winners, 'IN');
    assert.strictEqual(times.enough, true);
    assert.deepStrictEqual(times.days, [{ day: 'Monday', videos: 8 }]);
    assert.deepStrictEqual(times.hours, [{ hour: 15, videos: 8 }]);
    assert.match(times.note, /local time/);
    assert.match(x.postingTimes(winners, 'ZZ').note, /UTC/);
    // Seven winners is not enough to say anything.
    const few = x.postingTimes(winners.slice(0, 7), 'IN');
    assert.strictEqual(few.enough, false);
    assert.strictEqual(few.days, undefined);
    // Videos that did not beat their channel's size are not winners.
    assert.strictEqual(x.postingTimes(winners.map((r) => ({ ...r, views: 100 })), 'IN').enough, false);
});

test('the opportunity score rises when small channels win and falls when giants own the top', () => {
    const open = Array.from({ length: 10 }, () => row({ subs: 4000, views: 30000 }));
    const giants = Array.from({ length: 10 }, () => row({ subs: 5_000_000, views: 900000 }));
    assert.ok(x.opportunityScore(open) > 70, String(x.opportunityScore(open)));
    assert.ok(x.opportunityScore(giants) < 30, String(x.opportunityScore(giants)));
    assert.strictEqual(x.opportunityScore([]), 0);
    assert.strictEqual(x.opportunityScore([row({ seconds: 30 })]), 0, 'Shorts alone do not count');
});

test('exploring a phrase keeps YouTube\'s order and reports the whole picture', async () => {
    const calls = [];
    const api = async (endpoint, params) => {
        calls.push(endpoint);
        if (endpoint === 'search') return { items: [{ id: { videoId: 'b' } }, { id: { videoId: 'a' } }] };
        if (endpoint === 'videos') {
            return { items: [
                { id: 'a', snippet: { title: 'First #budget', description: 'about #money', channelId: 'c1', channelTitle: 'Tiny', publishedAt: '2026-11-03T10:00:00Z', tags: ['budget'] }, statistics: { viewCount: '40000' }, contentDetails: { duration: 'PT10M' } },
                { id: 'b', snippet: { title: 'Second #budget', description: '', channelId: 'c2', channelTitle: 'Giant', publishedAt: '2026-10-01T10:00:00Z', tags: ['budget'] }, statistics: { viewCount: '900000' }, contentDetails: { duration: 'PT12M' } },
            ] };
        }
        if (endpoint === 'channels') return { items: [{ id: 'c1', statistics: { subscriberCount: '4000' } }, { id: 'c2', statistics: { subscriberCount: '2000000' } }] };
        throw new Error(endpoint);
    };
    const out = await x.exploreKeyword(api, { q: 'budget tips', region: 'US', language: 'en', now: Date.parse('2026-11-10T00:00:00Z') });
    assert.deepStrictEqual(calls, ['search', 'videos', 'channels'], 'one search, one details call, one channels call');
    assert.deepStrictEqual(out.ranking.map((r) => r.id), ['b', 'a'], 'the order YouTube gave');
    assert.strictEqual(out.small_wins, 1);
    assert.strictEqual(out.opening, 'possible');
    assert.strictEqual(out.fresh_share, 50);
    assert.deepStrictEqual(out.tags.map((t) => t.tag), ['budget']);
    assert.strictEqual(out.times.enough, false);
    assert.strictEqual(out.ranking[1].times_channel_size, 10);
    assert.match(out.note, /no rank is guaranteed/);
    assert.ok(!('tags' in out.ranking[0]), 'raw tag lists are not repeated per video');
});

test('trending is one call and carries the country', async () => {
    let seen;
    const api = async (endpoint, params) => {
        seen = { endpoint, params };
        return { items: [{ id: 'a', snippet: { title: 'Hot #news', description: '', channelId: 'c', channelTitle: 'C', publishedAt: '2026-11-09T00:00:00Z' }, statistics: { viewCount: '5' }, contentDetails: { duration: 'PT5M' } }] };
    };
    const out = await x.trending(api, { region: 'IN', category: '25' });
    assert.strictEqual(seen.endpoint, 'videos');
    assert.strictEqual(seen.params.chart, 'mostPopular');
    assert.strictEqual(seen.params.regionCode, 'IN');
    assert.strictEqual(seen.params.videoCategoryId, '25');
    assert.strictEqual(out.q, 'trending:25');
    assert.deepStrictEqual(out.items[0].hashtags, ['news']);
});

test('the same tag written three ways is counted once', () => {
    const rows = [
        row({ tags: ['personal finance'], views: 100 }),
        row({ hashtags: ['personalfinance'], views: 300 }),
        row({ tags: ['#PersonalFinance'], views: 200 }),
    ];
    const tags = x.tagUse(rows);
    assert.strictEqual(tags.length, 1);
    assert.strictEqual(tags[0].tag, 'personal finance');
    assert.strictEqual(tags[0].videos, 3);
    assert.strictEqual(tags[0].avg_views, 200);
});

test('related keywords come only from the real videos, need two videos, and leave out the searched words themselves', () => {
    const v = (title, tags = [], views = 1000) => ({ title, tags, views });
    const rows = [
        v('Budget tips for students on a tight budget', ['student budget']),
        v('Student budget hacks that work', ['student budget']),
        v('Budget tips for families', ['family savings']),
        v('One off topic about cats', []),
    ];
    const related = x.relatedPhrases(rows, 'budget tips').map((r) => r.phrase);
    assert.ok(related.includes('student budget'), related.join(', '));
    assert.ok(!related.some((p) => p === 'budget tips'), 'the searched phrase is not its own related keyword');
    assert.ok(!related.some((p) => p.includes('cats')), 'a phrase used by one video is left out');
    assert.deepStrictEqual(x.relatedPhrases([], 'budget tips'), []);
});
