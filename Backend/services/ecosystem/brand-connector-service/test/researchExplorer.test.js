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

// ---- niche verdict ----
const crowd = (n, over) => Array.from({ length: n }, (_, i) => row({ rank: i + 1, id: `v${i}`, ...over }));

test('a niche passes all six checks and gets Enter now', () => {
    const rows = [...crowd(8, { subs: 5000, views: 40000 }), ...crowd(10, { subs: 80000, views: 3000 })];
    const out = x.verdictOf(rows, x.opportunityScore(rows));
    assert.strictEqual(out.verdict, 'enter', JSON.stringify(out.checks.filter((c) => !c.ok)));
    assert.strictEqual(out.checks.length, 6);
    assert.ok(out.checks.every((c) => c.detail.length > 10), 'every check says what it found');
    assert.match(out.note, /does not promise/);
});

test('a niche owned by giants gets Avoid, and one with a few wins gets Wait', () => {
    const giants = crowd(20, { subs: 5_000_000, views: 900000 });
    assert.strictEqual(x.verdictOf(giants, x.opportunityScore(giants)).verdict, 'avoid');
    const mixed = [...crowd(3, { subs: 8000, views: 30000 }), ...crowd(14, { subs: 600000, views: 40000 }), ...crowd(3, { subs: 2_000_000, views: 500000 })];
    const out = x.verdictOf(mixed, 45);
    assert.strictEqual(out.verdict, 'wait', JSON.stringify(out.checks));
});

test('with too few videos there is no verdict at all', () => {
    const few = crowd(6, { subs: 5000, views: 40000 });
    assert.strictEqual(x.verdictOf(few, 90).verdict, 'unclear');
    assert.strictEqual(x.verdictOf([], 0).verdict, 'unclear');
    assert.strictEqual(x.verdictOf(crowd(30, { seconds: 40, subs: 5000, views: 90000 }), 90).verdict, 'unclear', 'Shorts alone are not enough to judge');
});

// ---- usual views of the same channel ----
test('a video is compared with the same channel\'s other uploads of the same kind, and only with enough of them', async () => {
    const day = (n, views, secs = 600) => ({ id: `u${n}`, views, secs });
    const uploads = [...Array.from({ length: 6 }, (_, i) => day(i, 10000 + i * 1000)), day(9, 500, 40), day(10, 500, 40)];
    const calls = [];
    const api = async (endpoint, params) => {
        calls.push(endpoint);
        if (endpoint === 'playlistItems') return { items: [{ contentDetails: { videoId: 'hit' } }, ...uploads.map((u) => ({ contentDetails: { videoId: u.id } }))] };
        if (endpoint === 'videos') return { items: [{ id: 'hit', statistics: { viewCount: '99999' }, contentDetails: { duration: 'PT10M' } }, ...uploads.map((u) => ({ id: u.id, statistics: { viewCount: String(u.views) }, contentDetails: { duration: `PT${Math.floor(u.secs / 60)}M${u.secs % 60}S` } }))] };
        throw new Error(endpoint);
    };
    const rows = [row({ id: 'hit', channel_id: 'c1', views: 99999 }), row({ id: 'other', channel_id: 'c9' })];
    const got = await x.baselines(api, rows, new Map([['c1', 'UU1']]));
    assert.strictEqual(got.size, 1, 'a channel with no uploads playlist is skipped');
    assert.strictEqual(got.get('hit').n, 6, 'its own video and the Shorts are left out');
    assert.strictEqual(got.get('hit').median, 13000);
    assert.deepStrictEqual(calls, ['playlistItems', 'videos']);
    // Too few other uploads: no baseline rather than a shaky one.
    const thin = async (e) => (e === 'playlistItems' ? { items: [{ contentDetails: { videoId: 'u1' } }] } : { items: [{ id: 'u1', statistics: { viewCount: '5' }, contentDetails: { duration: 'PT10M' } }] });
    assert.strictEqual((await x.baselines(thin, rows, new Map([['c1', 'UU1']]))).size, 0);
});

test('running out of allowance or a refusal keeps what was read and never breaks the search', async () => {
    const quota = Object.assign(new Error('q'), { code: 'QUOTA' });
    const rows = [row({ id: 'a', channel_id: 'c1' }), row({ id: 'b', channel_id: 'c2' })];
    const ups = new Map([['c1', 'U1'], ['c2', 'U2']]);
    assert.strictEqual((await x.baselines(async () => { throw quota; }, rows, ups)).size, 0);
    assert.strictEqual((await x.baselines(async () => { throw new Error('refused'); }, rows, ups)).size, 0);
});

test('views per hour is always shown, and the usual-views figures appear only when the baseline is on', async () => {
    const api = async (endpoint, params) => {
        if (endpoint === 'search') return { items: [{ id: { videoId: 'a' } }] };
        if (endpoint === 'videos' && params.part.startsWith('snippet')) return { items: [{ id: 'a', snippet: { title: 'T', description: '', channelId: 'c1', channelTitle: 'Tiny', publishedAt: '2026-11-09T00:00:00Z', tags: [] }, statistics: { viewCount: '2400' }, contentDetails: { duration: 'PT10M' } }] };
        if (endpoint === 'channels') return { items: [{ id: 'c1', statistics: { subscriberCount: '4000' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] };
        if (endpoint === 'playlistItems') return { items: Array.from({ length: 6 }, (_, i) => ({ contentDetails: { videoId: `p${i}` } })) };
        if (endpoint === 'videos') return { items: Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, statistics: { viewCount: '600' }, contentDetails: { duration: 'PT8M' } })) };
        throw new Error(endpoint);
    };
    const now = Date.parse('2026-11-10T00:00:00Z');
    const off = await x.exploreKeyword(api, { q: 'q', now, baseline: false });
    assert.strictEqual(off.ranking[0].views_per_hour, 100, '2,400 views in 24 hours');
    assert.ok(!('times_usual' in off.ranking[0]));
    const on = await x.exploreKeyword(api, { q: 'q', now, baseline: true });
    assert.strictEqual(on.ranking[0].usual_views, 600);
    assert.strictEqual(on.ranking[0].times_usual, 4);
    assert.strictEqual(on.ranking[0].usual_from, 6);
    assert.strictEqual(on.verdict.verdict, 'unclear');
});

test('the score breakdown shows its parts, needs audience interest for Good, and never invents search demand', () => {
    const strong = [...crowd(8, { subs: 5000, views: 40000 }), ...crowd(10, { subs: 80000, views: 6000 })].map((r) => ({ ...r, fresh: true }));
    const b = x.breakdown(strong, 80);
    assert.strictEqual(b.parts.length, 4);
    assert.ok(b.parts.every((p) => p.score >= 0 && p.score <= 100 && p.basis.length > 10));
    assert.strictEqual(b.rating, 'excellent');
    assert.strictEqual(b.confidence, 'medium');
    assert.strictEqual(b.demand.measured, false);
    const quiet = crowd(20, { subs: 5000, views: 300 });
    assert.notStrictEqual(x.breakdown(quiet, 90).rating, 'good', 'low competition alone is not enough');
    assert.strictEqual(x.breakdown(quiet, 90).rating, 'moderate');
    assert.strictEqual(x.breakdown(crowd(3, {}), 90).rating, 'unclear');
    assert.strictEqual(x.breakdown([], 0).confidence, 'low');
    assert.strictEqual(x.breakdown(crowd(20, { subs: 5_000_000, views: 900000 }), 10).rating, 'avoid');
});

test('shorts and long videos are summarised separately', () => {
    const m = x.modesOf([row({ seconds: 30, views: 1000 }), row({ seconds: 40, views: 3000 }), row({ seconds: 600, views: 50000 })]);
    assert.strictEqual(m.shorts.count, 2);
    assert.strictEqual(m.shorts.median_views, 3000);
    assert.strictEqual(m.long.median_views, 50000);
});

test('keyword expansion finds narrower phrases, questions, intent and a reading for each, from the real videos only', () => {
    const v = (title, over = {}) => row({ title, tags: [], subs: 4000, views: 30000, ...over });
    const rows = [
        v('How to save money on groceries fast'), v('How to save money in college'), v('Save money on groceries with coupons'),
        v('Best budget meal prep for students', { subs: 900000, views: 2000 }), v('Best budget meal prep ideas', { subs: 900000, views: 2000 }), v('Best budget meal prep guide', { subs: 900000, views: 2000 }),
        v('Cat video nobody else made'),
    ];
    const out = x.expandKeywords(rows, 'budget');
    const by = (p) => out.items.find((i) => i.phrase === p);
    assert.ok(by('how to save money'), JSON.stringify(out.items.map((i) => i.phrase)));
    assert.strictEqual(by('how to save money').kind, 'question');
    assert.strictEqual(by('how to save money').intent, 'learn');
    assert.strictEqual(by('how to save money').opening, 'thin', 'two videos is thin');
    assert.strictEqual(by('how to save money').videos, 2);
    assert.ok(out.items.every((i) => i.videos >= 2), 'nothing from a single video');
    assert.ok(!out.items.some((i) => /cat video/.test(i.phrase)));
    const crowded = out.items.find((i) => /meal prep/.test(i.phrase));
    assert.strictEqual(crowded.opening, 'crowded');
    assert.match(out.note, /none of this is search volume/);
    assert.strictEqual(x.intentOf('best camera vs phone'), 'compare');
    assert.strictEqual(x.intentOf('buy cheap shoes'), 'buy');
    assert.strictEqual(x.intentOf('piano'), 'general');
    assert.deepStrictEqual(x.expandKeywords([], 'x').items, []);
});

test('the weekly heatmap counts winners by day and hour, keeps Shorts apart, and refuses to guess from a thin sample', () => {
    // 10 long winners on Mondays at 10:00 UTC (15:30 in India, so hour 15), 3 Shorts winners: too few.
    const long = Array.from({ length: 10 }, () => row({ published: '2026-11-02T10:00:00Z', subs: 5000, views: 50000 }));
    const shorts = Array.from({ length: 3 }, () => row({ published: '2026-11-02T10:00:00Z', subs: 5000, views: 50000, seconds: 30 }));
    const h = x.heatmapOf([...long, ...shorts], 'IN');
    assert.strictEqual(h.long.enough, true);
    assert.strictEqual(h.long.grid.length, 7);
    assert.ok(h.long.grid.every((d) => d.length === 24));
    assert.strictEqual(h.long.grid[1][15], 10, 'Monday 15:00 local');
    assert.strictEqual(h.long.grid.flat().reduce((a, b) => a + b, 0), 10);
    assert.strictEqual(h.long.confidence, 'low');
    assert.strictEqual(h.shorts.enough, false);
    assert.ok(!('grid' in h.shorts));
    assert.match(h.note, /does not predict/);
    assert.match(x.heatmapOf([], 'ZZ').note, /UTC/);
    const many = Array.from({ length: 30 }, () => row({ published: '2026-11-03T20:00:00Z', subs: 5000, views: 50000 }));
    assert.strictEqual(x.heatmapOf(many, 'GB').long.confidence, 'high');
});

test('Shorts research: judged on Shorts only, an opening needs enough of them and small-channel wins', () => {
    const now = Date.parse('2026-11-10T00:00:00Z');
    const shorts = (n, over) => Array.from({ length: n }, (_, i) => row({ rank: i + 1, id: `s${i}`, seconds: 40, fresh: true, ...over }));
    const open = x.shortsReading([...shorts(5, { subs: 5000, views: 50000 }), ...shorts(6, { subs: 2_000_000, views: 90000 })], now);
    assert.deepStrictEqual([open.sample, open.enough, open.small_wins, open.opening], [11, true, 5, 'good']);
    assert.strictEqual(open.big_channel_share, 55);
    assert.strictEqual(open.fresh_share, 100);
    assert.match(open.note, /not search volume/);
    const thin = x.shortsReading(shorts(4, { subs: 5000, views: 50000 }), now);
    assert.deepStrictEqual([thin.enough, thin.opening], [false, 'thin'], 'no opening is claimed from four Shorts');
    assert.match(thin.note, /Only 4 Shorts/);
    assert.strictEqual(x.shortsReading([], now).median_views, 0);
    assert.strictEqual(x.shortsReading(shorts(12, { subs: 5000, views: 500 }), now).opening, 'hard');
});

test('Shorts research asks YouTube for short videos, drops anything over 3 minutes and renumbers', async () => {
    const seen = [];
    const mk = (id, dur, views) => ({ id, snippet: { title: `Clip ${id} #money`, description: '', channelId: 'c1', channelTitle: 'Tiny', publishedAt: '2026-11-08T10:00:00Z', tags: ['money'] }, statistics: { viewCount: String(views) }, contentDetails: { duration: dur } });
    const api = async (endpoint, params) => {
        seen.push([endpoint, params]);
        if (endpoint === 'search') return { items: ['a', 'b', 'c'].map((id) => ({ id: { videoId: id } })) };
        if (endpoint === 'videos') return { items: [mk('a', 'PT45S', 20000), mk('b', 'PT3M30S', 500000), mk('c', 'PT20S', 3000)] };
        if (endpoint === 'channels') return { items: [{ id: 'c1', statistics: { subscriberCount: '4000' } }] };
        throw new Error(endpoint);
    };
    const out = await x.exploreShorts(api, { q: 'money tips', region: 'US', language: 'en', now: Date.parse('2026-11-10T00:00:00Z') });
    assert.deepStrictEqual(seen.map((s) => s[0]), ['search', 'videos', 'channels'], 'one search, one details call, one channels call');
    assert.strictEqual(seen[0][1].videoDuration, 'short');
    assert.deepStrictEqual(out.ranking.map((r) => [r.id, r.rank]), [['a', 1], ['c', 2]], 'the 3m30s video is not a Short');
    assert.strictEqual(out.mode, 'shorts');
    assert.strictEqual(out.reading.sample, 2);
    assert.strictEqual(out.reading.enough, false);
    assert.strictEqual(out.ranking[0].views_per_hour, Math.round(20000 / 38));
    assert.ok(!('score' in out) && !('verdict' in out), 'the long-video score is not used for Shorts');
    assert.ok(!('tags' in out.ranking[0]));
});

test('Shorts keyword expansion counts small-channel wins among Shorts, not among long videos', async () => {
    const mk = (id) => ({ id, snippet: { title: 'tiny budget hacks for students', description: '', channelId: 'c1', channelTitle: 'Tiny', publishedAt: '2026-11-08T10:00:00Z', tags: [] }, statistics: { viewCount: '50000' }, contentDetails: { duration: 'PT30S' } });
    const ids = ['a', 'b', 'c', 'd'];
    const api = async (endpoint) => (endpoint === 'search' ? { items: ids.map((id) => ({ id: { videoId: id } })) } : endpoint === 'videos' ? { items: ids.map(mk) } : { items: [{ id: 'c1', statistics: { subscriberCount: '5000' } }] });
    const out = await x.exploreShorts(api, { q: 'money', now: Date.parse('2026-11-10T00:00:00Z') });
    const item = out.expansion.items.find((i) => /budget hacks/.test(i.phrase));
    assert.strictEqual(item.small_wins, 4);
    assert.strictEqual(item.opening, 'open');
    assert.strictEqual(x.expandKeywords(out.ranking.map((r) => ({ ...r, tags: [] })), 'money').items.find((i) => /budget hacks/.test(i.phrase)).small_wins, 0, 'the long-video rule never counts a Short');
});
