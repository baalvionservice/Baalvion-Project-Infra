const test = require('node:test');
const assert = require('node:assert');
const { progress, latestVideo, LADDERS } = require('../service/channelOverview');

const day = 86400000;
const now = Date.parse('2026-12-10T00:00:00Z');
const video = (daysAgo, views, seconds = 600) => ({ id: `v${daysAgo}`, title: 't', published: new Date(now - daysAgo * day).toISOString(), views, seconds });

test('progress sits between the last milestone and the next', () => {
    assert.deepStrictEqual(progress(153, LADDERS.subs), { value: 153, from: 150, to: 200, passed: 4, percent: 6 });
    assert.strictEqual(progress(0, LADDERS.subs).percent, 0);
    assert.strictEqual(progress(null, LADDERS.subs), null);
    assert.strictEqual(progress(2e8, LADDERS.subs).to, null);
});

test('the newest video is compared with earlier ones of the same kind', () => {
    const list = [video(10, 50), ...[20, 30, 40, 50, 60].map((d) => video(d, 100)), video(25, 100000, 30)];
    const v = latestVideo(list, now);
    assert.strictEqual(v.typical_views, 100);
    assert.strictEqual(v.change_percent, -50);
});

test('no comparison with too few videos, or in the first two days', () => {
    assert.strictEqual(latestVideo([video(10, 5), video(20, 5)], now).change_percent, null);
    const fresh = latestVideo([video(1, 5), ...[20, 30, 40, 50, 60].map((d) => video(d, 100))], now);
    assert.strictEqual(fresh.too_early, true);
    assert.strictEqual(fresh.change_percent, null);
    assert.strictEqual(latestVideo([], now), null);
});

const { checklist, insights, readComments, videoList } = require('../service/channelOverview');

test('the checklist says what to fix', () => {
    const c = checklist({ title: 'Short', description: '', tags: [], seconds: 600 });
    assert.strictEqual(c.passed, 0);
    assert.strictEqual(c.total, 5);
    assert.strictEqual(checklist({ title: 'x'.repeat(40), description: '0:00 Intro #travel ' + 'y'.repeat(200), tags: ['a', 'b', 'c', 'd', 'e'], seconds: 600 }).passed, 5);
    assert.strictEqual(checklist({ title: 'a', seconds: 30 }).total, 4);
});

test('insights only speak when there are enough videos', () => {
    assert.deepStrictEqual(insights([video(1, 5)], now), []);
    const list = [...[5, 10, 15].map((d) => video(d, 100)), ...[20, 25, 30].map((d) => video(d, 900, 30))];
    assert.ok(insights(list, now).some((i) => i.title === 'Format doing better: Shorts'));
    assert.strictEqual(videoList(list, now)[0].change_percent, null);
});

test('comments are sorted into questions and favourites without names', () => {
    const t = (text, likes) => ({ snippet: { topLevelComment: { snippet: { textOriginal: text, likeCount: likes, authorDisplayName: 'Someone' } } } });
    const r = readComments([t('Nice', 9), t('Which camera?', 2)]);
    assert.strictEqual(r.questions.length, 1);
    assert.strictEqual(r.top[0].text, 'Nice');
    assert.ok(!JSON.stringify(r).includes('Someone'));
});

test('pace is worked out from public figures', () => {
    const { pace } = require('../service/channelOverview');
    const item = { snippet: { publishedAt: new Date(now - 100 * day).toISOString() } };
    const p = pace(item, { views: 10000, videos: 40, recent: [video(2, 300), video(20, 600), video(90, 100)] }, now);
    assert.deepStrictEqual([p.typical_per_video, p.average_per_video, p.uploads_30d, p.month_views, p.day_views, p.lifetime_per_day], [300, 250, 2, 900, 30, 100]);
    assert.strictEqual(p.uploads_capped, false);
});
