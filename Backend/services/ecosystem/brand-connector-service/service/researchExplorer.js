'use strict';
// Keyword explorer: what ranks for a phrase, who wins, which tags and hashtags recur, and when winners post.
// Also the most-watched videos in a country. Public YouTube data only; every figure is a snapshot.
const { opening } = require('./research');

const DAY = 86_400_000;
const SHORT_SECONDS = 180;
const SMALL_CHANNEL = 100_000;
const BIG_CHANNEL = 1_000_000;

// Main time zone offsets (hours from UTC, ignoring daylight saving) so "best hour" can be read in local time.
const REGION_OFFSET = { IN: 5.5, US: -6, GB: 0, CA: -5, AU: 10, BR: -3, DE: 1, FR: 1, ES: 1, IT: 1, ID: 7, PK: 5, BD: 6, NG: 1, ZA: 2, PH: 8, MX: -6, JP: 9, KR: 9, TR: 3, EG: 2, SA: 3, AE: 4, RU: 3, VN: 7, TH: 7, MY: 8, SG: 8, NZ: 12, AR: -3 };
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const median = (list) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : 0);
const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const seconds = (iso) => { const m = String(iso).match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) ?? []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };
const hashtagsOf = (text) => [...String(text ?? '').matchAll(/#([\p{L}\p{N}_]{2,40})/gu)].map((m) => m[1].toLowerCase());
const isSmallWin = (r) => r.seconds > SHORT_SECONDS && r.subs !== null && r.subs < SMALL_CHANNEL && r.views >= 10_000;

const STOP = new Set(('a an the and or but of to in on at for with from by is are was were be been it its this that these those you your we our i my me they them he she his her '
    + 'not no yes do does did done how what why when where who which will can could should would just about into out up down over after before than then so as if more most very '
    + 'new video videos part episode full official shorts short vs ep').split(/\s+/));
const words = (text) => String(text).toLowerCase().replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));

/**
 * Keywords that keep appearing, together with the searched phrase, in the titles and tags of the videos that rank for it.
 * Built only from this snapshot's real videos: a phrase must be used by at least two of them, and a phrase made only of the
 * searched words is left out. Nothing here is search volume; it shows how the winners word the same topic.
 */
const relatedPhrases = (rows, q, limit = 12) => {
    const asked = new Set(words(q));
    const found = new Map();
    for (const r of rows) {
        const seen = new Set();
        for (const text of [r.title, ...(r.tags ?? [])]) {
            const w = words(text);
            for (let n = 2; n <= 3; n++) {
                for (let i = 0; i + n <= w.length; i++) {
                    const gram = w.slice(i, i + n);
                    if (gram.every((x) => asked.has(x))) continue;
                    seen.add(gram.join(' '));
                }
            }
        }
        for (const phrase of seen) {
            const e = found.get(phrase) ?? { phrase, videos: 0, views: 0 };
            e.videos += 1;
            e.views += r.views;
            found.set(phrase, e);
        }
    }
    const ranked = [...found.values()].filter((e) => e.videos >= 2).sort((a, b) => b.videos - a.videos || b.views - a.views || b.phrase.length - a.phrase.length);
    const out = [];
    // A shorter phrase that sits inside a chosen longer one with the same count adds nothing.
    for (const e of ranked) {
        if (out.some((o) => o.phrase.includes(e.phrase) && o.videos >= e.videos)) continue;
        out.push({ phrase: e.phrase, videos: e.videos, avg_views: Math.round(e.views / e.videos) });
        if (out.length === limit) break;
    }
    return out;
};

/** Tags and hashtags that recur across videos, with how well those videos did. A term used by only one video is left out. */
const tagUse = (rows) => {
    const found = new Map();
    for (const r of rows) {
        // "personal finance", "personalfinance" and "#PersonalFinance" are one tag; the spaced form is the one shown.
        const used = new Map();
        for (const t of [...(r.tags ?? []).map((x) => x.toLowerCase().replace(/^#/, '').trim()), ...(r.hashtags ?? [])].filter((x) => x.length >= 2)) {
            const key = t.replace(/[\s_-]+/g, '');
            if (!used.has(key) || (t.includes(' ') && !used.get(key).includes(' '))) used.set(key, t);
        }
        for (const [key, shown] of used) {
            const e = found.get(key) ?? { tag: shown, videos: 0, views: 0 };
            e.videos += 1;
            e.views += r.views;
            if (shown.includes(' ') && !e.tag.includes(' ')) e.tag = shown;
            found.set(key, e);
        }
    }
    return [...found.values()].filter((e) => e.videos >= 2)
        .sort((x, y) => y.videos - x.videos || y.views - x.views).slice(0, 15)
        .map((e) => ({ tag: e.tag, videos: e.videos, avg_views: Math.round(e.views / e.videos) }));
};

/**
 * When the videos that beat their channel's size were published. With fewer than 8 such videos it says so
 * instead of guessing. Hours are local time for known countries (approximate), otherwise UTC.
 */
const postingTimes = (rows, region) => {
    const winners = rows.filter((r) => r.subs !== null && r.views / Math.max(r.subs, 1000) >= 1);
    if (winners.length < 8) return { sample: winners.length, enough: false, note: 'Too few winning videos in this snapshot to say when to post.' };
    const offset = REGION_OFFSET[region] ?? null;
    const local = (r) => new Date(Date.parse(r.published) + (offset ?? 0) * 3_600_000);
    const top = (pick) => {
        const c = new Map();
        for (const r of winners) { const k = pick(local(r)); c.set(k, (c.get(k) ?? 0) + 1); }
        return [...c.entries()].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 3);
    };
    return {
        sample: winners.length, enough: true, local_offset_hours: offset,
        days: top((d) => d.getUTCDay()).map(([d, n]) => ({ day: WEEKDAYS[d], videos: n })),
        hours: top((d) => d.getUTCHours()).map(([h, n]) => ({ hour: h, videos: n })),
        note: offset === null ? 'Times are UTC.' : 'Times are local time for this country (approximate; daylight saving ignored).',
    };
};

/** 0 to 100: how open a phrase is to a small channel. Our own rule of thumb, not a YouTube figure. */
const opportunityScore = (rows) => {
    const long = rows.filter((r) => r.seconds > SHORT_SECONDS);
    if (!long.length) return 0;
    const smallWins = long.filter(isSmallWin).length / long.length;
    const top = rows.slice(0, 10);
    const bigShare = top.length ? top.filter((r) => r.subs !== null && r.subs >= BIG_CHANNEL).length / top.length : 0;
    return Math.round(100 * (0.55 * Math.min(1, smallWins * 2) + 0.3 * (1 - bigShare) + 0.15 * (long.length / rows.length)));
};

const videoRow = (v, subs, now, rank) => ({
    rank, id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, channel_id: v.snippet.channelId,
    subs: subs.get(v.snippet.channelId) ?? null, views: Number(v.statistics?.viewCount ?? 0), seconds: seconds(v.contentDetails?.duration ?? 'PT0S'),
    published: v.snippet.publishedAt, tags: (v.snippet.tags ?? []).slice(0, 20).map((t) => String(t).slice(0, 40)),
    hashtags: [...new Set([...hashtagsOf(v.snippet.title), ...hashtagsOf(v.snippet.description)])].slice(0, 15),
    fresh: now - Date.parse(v.snippet.publishedAt) <= 30 * DAY,
});

const channelSubs = async (api, videos) => {
    const subs = new Map();
    for (const group of chunk([...new Set(videos.map((v) => v.snippet.channelId))], 50)) {
        for (const c of (await api('channels', { part: 'statistics', id: group.join(',') })).items ?? []) {
            subs.set(c.id, c.statistics.hiddenSubscriberCount ? null : Number(c.statistics.subscriberCount ?? 0));
        }
    }
    return subs;
};

/** One search and 2 units: the search, then details for up to 50 videos and their channels. */
const exploreKeyword = async (api, { q, region = 'US', language = 'en', days = 90, now = Date.now() }) => {
    const found = (await api('search', {
        part: 'snippet', type: 'video', q, maxResults: '50', publishedAfter: new Date(now - days * DAY).toISOString(), relevanceLanguage: language, regionCode: region,
    })).items ?? [];
    const ids = [...new Set(found.map((i) => i.id?.videoId).filter(Boolean))];
    const videos = [];
    for (const group of chunk(ids, 50)) videos.push(...((await api('videos', { part: 'snippet,statistics,contentDetails', id: group.join(',') })).items ?? []));
    const byId = new Map(videos.map((v) => [v.id, v]));
    const subs = await channelSubs(api, videos);
    // Kept in the order YouTube ranked them for this search.
    const rows = ids.filter((id) => byId.has(id)).map((id, i) => videoRow(byId.get(id), subs, now, i + 1));
    const long = rows.filter((r) => r.seconds > SHORT_SECONDS);
    const smallWins = long.filter(isSmallWin).length;
    return {
        q, region, language, days, taken_at: new Date(now).toISOString(), results: rows.length,
        score: opportunityScore(rows), opening: opening(smallWins), small_wins: smallWins, median_views: median(long.map((r) => r.views)),
        shorts_share: rows.length ? Math.round((rows.filter((r) => r.seconds <= SHORT_SECONDS).length / rows.length) * 100) : 0,
        fresh_share: rows.length ? Math.round((rows.filter((r) => r.fresh).length / rows.length) * 100) : 0,
        typical_minutes: Math.round(median(long.map((r) => r.seconds)) / 6) / 10,
        tags: tagUse(rows), related: relatedPhrases(rows, q), times: postingTimes(rows, region),
        ranking: rows.slice(0, 15).map(({ tags, hashtags, ...rest }) => ({ ...rest, times_channel_size: rest.subs ? Math.round((rest.views / Math.max(rest.subs, 1000)) * 10) / 10 : null })),
        note: 'A snapshot: what YouTube shows differs by viewer, place and time, so no rank is guaranteed.',
    };
};

/** What is most watched right now in a country. 1 unit. */
const trending = async (api, { region = 'US', category = '', now = Date.now() }) => {
    const data = await api('videos', { part: 'snippet,statistics,contentDetails', chart: 'mostPopular', regionCode: region, maxResults: '50', ...(category ? { videoCategoryId: category } : {}) });
    const rows = (data.items ?? []).map((v, i) => videoRow(v, new Map(), now, i + 1));
    return {
        q: category ? `trending:${category}` : 'trending', region, taken_at: new Date(now).toISOString(), results: rows.length,
        tags: tagUse(rows),
        items: rows.slice(0, 25).map(({ tags, hashtags, ...rest }) => ({ ...rest, hashtags: hashtags.slice(0, 5) })),
        note: 'YouTube’s own most-popular chart for this country, as it was when checked.',
    };
};

module.exports = { REGION_OFFSET, relatedPhrases, tagUse, postingTimes, opportunityScore, exploreKeyword, trending };
