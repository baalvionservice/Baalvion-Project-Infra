'use strict';
const test = require('node:test');
const assert = require('node:assert');
const r = require('../service/research');

const ID = `UC${'a'.repeat(22)}`;

test('a pasted channel reference is understood, anything else is refused', () => {
    assert.deepStrictEqual(r.parseChannelRef(ID), { id: ID });
    assert.deepStrictEqual(r.parseChannelRef('@small_channel'), { handle: '@small_channel' });
    assert.deepStrictEqual(r.parseChannelRef('https://www.youtube.com/@small_channel/videos'), { handle: '@small_channel' });
    assert.deepStrictEqual(r.parseChannelRef(`youtube.com/channel/${ID}`), { id: ID });
    for (const bad of ['', 'hello', 'https://evil.example/@x_channel', 'https://www.youtube.com/watch?v=abc', 'https://youtube.com.evil.example/@abc_def', 'javascript:alert(1)']) {
        assert.throws(() => r.parseChannelRef(bad), (e) => e.statusCode === 400 || e.status === 400, bad);
    }
});

test('the day the allowance is counted by is the Pacific date', () => {
    // 05:00 UTC on 2 December is still 1 December in California.
    assert.strictEqual(r.quotaDay(Date.parse('2026-12-02T05:00:00Z')), '2026-12-01');
    assert.strictEqual(r.quotaDay(Date.parse('2026-12-02T09:00:00Z')), '2026-12-02');
});

test('revenue is a range that follows the assumed earnings', () => {
    const m = { views_30d: 100_000, shorts_view_share: 0 };
    assert.deepStrictEqual(r.estimateRevenue(m, 'finance', { finance: { long: [10, 20], short: [0, 0] }, other: { long: [1, 1], short: [0, 0] } }), { low: 1000, high: 2000, niche: 'finance' });
    assert.strictEqual(r.estimateRevenue(m, 'nonsense').niche, 'other');
    const mixed = r.estimateRevenue({ views_30d: 100_000, shorts_view_share: 0.5 }, 'other');
    assert.ok(mixed.high < r.estimateRevenue({ views_30d: 100_000, shorts_view_share: 0 }, 'other').high, 'shorts earn less');
});

test('measured growth replaces the recent-videos guess after three days', () => {
    const at = (d) => new Date(Date.parse('2026-12-01T00:00:00Z') + d * 86_400_000);
    const recent = [{ id: 'a', title: 'x', published: at(-2).toISOString(), seconds: 600, views: 1000, tags: [] }];
    const first = r.metrics({ taken_at: at(0), subs: 100, views: 5000, videos: 1, recent }, null);
    assert.match(first.basis, /last 30 days/);
    assert.strictEqual(first.views_30d, 1000);
    const later = r.metrics({ taken_at: at(4), subs: 110, views: 5400, videos: 1, recent }, { taken_at: at(0), subs: 100, views: 5000 });
    assert.match(later.basis, /gained over 4 days/);
    assert.strictEqual(later.views_30d, 3000);
    assert.strictEqual(later.subs_gained, 10);
    assert.strictEqual(r.metrics({ taken_at: at(0), subs: null, views: 1, videos: 0, recent: [] }, null).subs, null);
});

test('the content map finds topics and series without any AI', () => {
    const v = (id, title, seconds, views, tags = []) => ({ id, title, published: '2026-11-01T00:00:00Z', seconds, views, tags });
    const map = r.contentMap([
        v('1', 'Scam Files: Fake Shops', 600, 900, ['scam']),
        v('2', 'Scam Files: Fake Jobs', 600, 500, ['scam']),
        v('3', 'Passkeys explained', 30, 100),
    ]);
    assert.ok(map.topics.some((t) => t.term === 'scam' || t.term === 'scam files'));
    assert.ok(map.series.some((s) => s.name === 'Scam Files' && s.videos === 2));
    assert.deepStrictEqual(map.formats, { shorts: 1, long: 2 });
    assert.strictEqual(map.best[0].id, '1');
    assert.deepStrictEqual(r.contentMap([]).topics, []);
});

test('opening for a small channel depends on how many small channels already win', () => {
    assert.deepStrictEqual([0, 1, 2, 3, 9].map(r.opening), ['hard', 'possible', 'possible', 'good', 'good']);
});

test('a word that only appears inside a longer topic is not listed again', () => {
    const v = (id, title) => ({ id, title, published: '2026-11-01T00:00:00Z', seconds: 600, views: 1000, tags: ['credit cards'] });
    const terms = r.contentMap([v('1', 'Credit Cards: How Interest Works'), v('2', 'Credit Cards: Why Your Balance Stays')]).topics.map((t) => t.term);
    assert.ok(terms.includes('credit cards'));
    assert.ok(!terms.includes('credit') && !terms.includes('cards'), terms.join(', '));
});

test('suggested phrases come from small channels that did well, not from phrases already tracked', () => {
    const top = (title, subs, views) => ({ title, subs, views });
    const scans = [{ top: [
        top('Sinking funds explained simply', 5000, 50000),
        top('Sinking funds for irregular bills', 9000, 30000),
        top('Budget tips from a giant', 3_000_000, 900000),
        top('Budget tips from a tiny channel', 4000, 100),
    ] }];
    const found = r.suggestPhrases(scans, ['budget tips']);
    assert.strictEqual(found[0].phrase, 'sinking funds');
    assert.strictEqual(found[0].videos, 2);
    assert.ok(!found.some((f) => f.phrase.includes('budget')), 'covered by an existing phrase, or from a big channel');
    assert.deepStrictEqual(r.suggestPhrases([], []), []);
});
