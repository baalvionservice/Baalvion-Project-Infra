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

/**
 * A week-by-hour picture of when the winning videos in this search were published, for long videos and Shorts apart (their audiences
 * and habits differ). A winner is a video with at least as many views as its channel has subscribers (small channels count as 1,000).
 * Each grid is 7 days (Sunday first) by 24 hours of local time for known countries, otherwise UTC. A kind with fewer than 8 winners gets
 * no grid at all, and confidence only reaches "high" with 25 or more. It describes past uploads and does not predict anything.
 */
/**
 * Is there a window right now? Compares videos from the last 7 days with this keyword's usual video. A recent video counts as "pulling"
 * when it is at least a day old, has 1,000+ views and gets at least 3 times the views per hour of the usual older video here (3 times,
 * because any new video starts fast). Few new uploads this week plus pulling videos means room; many means a crowded week. It describes
 * the results YouTube returned and promises nothing.
 */
const speedWindow = (rows, now = Date.now()) => {
    const hours = (r) => Math.max(1, (now - Date.parse(r.published)) / 3_600_000);
    const vph = (r) => r.views / hours(r);
    const recent = rows.filter((r) => hours(r) <= 168);
    const older = rows.filter((r) => hours(r) > 720);
    if (rows.length < 15 || older.length < 8) return { state: 'not_enough', uploads_7d: recent.length, note: 'Too few videos in this snapshot to judge whether there is a window.' };
    const usual = median(older.map(vph));
    const pulling = recent.filter((r) => hours(r) >= 24 && r.views >= 1000 && usual > 0 && vph(r) >= 3 * usual)
        .sort((a, b) => vph(b) - vph(a)).slice(0, 3)
        .map((r) => ({ id: r.id, title: r.title, channel: r.channel, channel_id: r.channel_id, subs: r.subs, views: r.views, published: r.published, country: r.country ?? null, views_per_hour: Math.round(vph(r)) }));
    const state = !pulling.length ? 'quiet' : recent.length <= 4 ? 'open' : 'crowded';
    return {
        state, uploads_7d: recent.length, uploads_8_to_30d: rows.filter((r) => hours(r) > 168 && hours(r) <= 720).length, pulling, usual_views_per_hour: Math.round(usual),
        note: 'Read from the videos YouTube returned for this search. A new video that does well in its first days does not mean the next one will.',
    };
};

const heatmapOf = (rows, region) => {
    const offset = REGION_OFFSET[region] ?? null;
    const one = (list) => {
        const winners = list.filter((r) => r.subs !== null && r.views / Math.max(r.subs, 1000) >= 1);
        if (winners.length < 8) return { sample: winners.length, enough: false, confidence: 'none' };
        const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
        for (const r of winners) {
            const d = new Date(Date.parse(r.published) + (offset ?? 0) * 3_600_000);
            grid[d.getUTCDay()][d.getUTCHours()] += 1;
        }
        return { sample: winners.length, enough: true, confidence: winners.length >= 25 ? 'high' : winners.length >= 15 ? 'medium' : 'low', grid };
    };
    return {
        long: one(rows.filter((r) => r.seconds > SHORT_SECONDS)),
        shorts: one(rows.filter((r) => r.seconds <= SHORT_SECONDS)),
        days: WEEKDAYS, local_offset_hours: offset,
        note: `${offset === null ? 'Times are UTC.' : 'Times are local time for this country (approximate; daylight saving ignored).'} Past uploads of the winning videos in this search only: it does not predict future views.`,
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

const videoRow = (v, subs, now, rank, countries = new Map()) => ({
    rank, id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, channel_id: v.snippet.channelId,
    subs: subs.get(v.snippet.channelId) ?? null, views: Number(v.statistics?.viewCount ?? 0), seconds: seconds(v.contentDetails?.duration ?? 'PT0S'),
    published: v.snippet.publishedAt, tags: (v.snippet.tags ?? []).slice(0, 20).map((t) => String(t).slice(0, 40)),
    hashtags: [...new Set([...hashtagsOf(v.snippet.title), ...hashtagsOf(v.snippet.description)])].slice(0, 15),
    fresh: now - Date.parse(v.snippet.publishedAt) <= 30 * DAY,
    country: countries.get(v.snippet.channelId) ?? null,
});

const channelSubs = async (api, videos, withUploads = false) => {
    const subs = new Map();
    const uploads = new Map();
    const countries = new Map();
    for (const group of chunk([...new Set(videos.map((v) => v.snippet.channelId))], 50)) {
        for (const c of (await api('channels', { part: withUploads ? 'snippet,statistics,contentDetails' : 'snippet,statistics', id: group.join(',') })).items ?? []) {
            if (/^[A-Z]{2}$/.test(c.snippet?.country ?? '')) countries.set(c.id, c.snippet.country);
            subs.set(c.id, c.statistics.hiddenSubscriberCount ? null : Number(c.statistics.subscriberCount ?? 0));
            if (c.contentDetails?.relatedPlaylists?.uploads) uploads.set(c.id, c.contentDetails.relatedPlaylists.uploads);
        }
    }
    return { subs, uploads, countries };
};


const BASELINE_UPLOADS = 31;
const BASELINE_MIN = 5;
const BASELINE_VIDEOS = 10;

/**
 * What each of the top results usually gets: the median views of the same channel's other recent uploads of the same kind (long or short).
 * Costs about 2 units per channel and is skipped when off or when YouTube refuses; the explorer then shows channel-size figures only.
 * Returns a Map of video id to { median, n }.
 */
const baselines = async (api, rows, uploads) => {
    const found = new Map();
    const channels = [...new Set(rows.slice(0, BASELINE_VIDEOS).map((r) => r.channel_id))].filter((id) => uploads.has(id));
    for (const channelId of channels) {
        try {
            const ids = ((await api('playlistItems', { part: 'contentDetails', playlistId: uploads.get(channelId), maxResults: String(BASELINE_UPLOADS) })).items ?? []).map((i) => i.contentDetails?.videoId).filter(Boolean);
            const recent = [];
            for (const group of chunk(ids, 50)) for (const v of (await api('videos', { part: 'statistics,contentDetails', id: group.join(',') })).items ?? []) recent.push({ id: v.id, views: Number(v.statistics?.viewCount ?? 0), long: seconds(v.contentDetails?.duration ?? 'PT0S') > SHORT_SECONDS });
            for (const row of rows.filter((r) => r.channel_id === channelId)) {
                const same = recent.filter((v) => v.id !== row.id && v.long === row.seconds > SHORT_SECONDS);
                if (same.length >= BASELINE_MIN) found.set(row.id, { median: median(same.map((v) => v.views)), n: same.length });
            }
        } catch (err) {
            // No more allowance today: keep what was read. Anything else only skips this one channel.
            if (err.code === 'QUOTA') break;
        }
    }
    return found;
};

/**
 * Enter now, Wait or Avoid for a keyword, from six open checks on this search's results. A sample of up to 50 videos, not a full index,
 * and never a promise about views. With fewer than 15 long videos there is no verdict.
 */
const verdictOf = (rows, score) => {
    const long = rows.filter((r) => r.seconds > SHORT_SECONDS && r.subs !== null);
    const smallWins = long.filter(isSmallWin).length;
    const top = rows.slice(0, 10).filter((r) => r.subs !== null);
    const bigShare = top.length ? top.filter((r) => r.subs >= BIG_CHANNEL).length / top.length : 0;
    const middle = median(long.map((r) => r.subs));
    const checks = [
        { id: 'sample', ok: long.length >= 15, title: 'Enough videos to judge', detail: `${long.length} long videos with a known channel size; at least 15 are needed.` },
        { id: 'wins', ok: smallWins >= 3, title: 'Small channels already win', detail: `${smallWins} videos from channels under 100K subscribers have 10,000 views or more; at least 3 are needed.` },
        { id: 'share', ok: long.length > 0 && smallWins / long.length >= 0.15, title: 'Not a fluke', detail: `${long.length ? Math.round((smallWins / long.length) * 100) : 0}% of the long videos are small-channel wins; at least 15% are needed.` },
        { id: 'giants', ok: bigShare <= 0.4, title: 'Not owned by giants', detail: `${Math.round(bigShare * 100)}% of the top 10 results are from channels over 1M subscribers; 40% or less is wanted.` },
        { id: 'middle', ok: long.length > 0 && middle <= 250_000, title: 'Room in the middle', detail: `The typical channel here has ${middle.toLocaleString('en-US')} subscribers; 250,000 or fewer is wanted.` },
        { id: 'score', ok: score >= 60, title: 'Opportunity score', detail: `The score is ${score}; 60 or more is wanted.` },
    ];
    let verdict = 'unclear';
    if (checks[0].ok) verdict = checks.every((c) => c.ok) ? 'enter' : score < 35 || bigShare >= 0.7 || smallWins === 0 ? 'avoid' : 'wait';
    return { verdict, checks, note: 'A reading of this search\'s results, not of all of YouTube. It does not promise views.' };
};

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * The opportunity score taken apart: four measured parts, each 0 to 100 with what it is built from, plus how sure we are and a five-step rating.
 * Search demand is NOT measured (YouTube publishes no search volume), so it is listed as unavailable and never guessed.
 * A low-competition keyword is not rated Good unless there is evidence people watch the topic.
 */
const breakdown = (rows, score) => {
    const long = rows.filter((r) => r.seconds > SHORT_SECONDS && r.subs !== null);
    const top = rows.slice(0, 10).filter((r) => r.subs !== null);
    const smallWins = long.filter(isSmallWin).length;
    const bigShare = top.length ? top.filter((r) => r.subs >= BIG_CHANNEL).length / top.length : 0;
    const topMedian = median(top.map((r) => r.subs));
    const fresh = rows.length ? rows.filter((r) => r.fresh).length / rows.length : 0;
    const viewsMedian = median(long.map((r) => r.views));
    const parts = [
        { id: 'small_wins', label: 'Small-channel success', score: long.length ? clamp((smallWins / long.length) * 200) : null, basis: `${smallWins} of ${long.length} long videos are small-channel wins (under 100K subscribers, 10,000+ views)` },
        { id: 'giants', label: 'Room beside big channels', score: top.length ? clamp(100 * (1 - bigShare)) : null, basis: `${Math.round(bigShare * 100)}% of the top ${top.length} are over 1M subscribers` },
        { id: 'difficulty', label: 'Ranking difficulty (higher is easier)', score: top.length ? clamp(100 - ((Math.log10(Math.max(topMedian, 1000)) - 3) / 3) * 100) : null, basis: `the typical top-10 channel has ${topMedian.toLocaleString('en-US')} subscribers (1K scores 100, 1M scores 0)` },
        { id: 'momentum', label: 'Recent activity', score: rows.length ? clamp(fresh * 200) : null, basis: `${Math.round(fresh * 100)}% of results were posted in the last 30 days` },
    ];
    const interest = viewsMedian >= 5000;
    const confidence = long.length >= 30 ? 'high' : long.length >= 15 ? 'medium' : 'low';
    let rating = 'unclear';
    if (long.length >= 8) rating = score < 25 ? 'avoid' : score < 40 ? 'high_competition' : score < 60 || !interest ? 'moderate' : score < 75 ? 'good' : 'excellent';
    return {
        parts, rating, confidence, sample: { videos: rows.length, long: long.length },
        interest: { measured: true, ok: interest, basis: `the typical long video here has ${viewsMedian.toLocaleString('en-US')} views; 5,000 or more counts as audience interest` },
        demand: { measured: false, note: 'Search volume is not published by YouTube, so it is not shown and not estimated here.' },
        note: 'Our own rule of thumb from this search\'s results (up to 50 videos). It does not predict views.',
    };
};

/** Shorts and long videos in the same results, kept apart: their views are not comparable. */
const modesOf = (rows) => {
    const one = (list) => ({ count: list.length, median_views: median(list.map((r) => r.views)), median_seconds: median(list.map((r) => r.seconds)), small_wins: list.filter((r) => r.subs !== null && r.subs < SMALL_CHANNEL && r.views >= 10_000).length, fresh: list.filter((r) => r.fresh).length });
    return { shorts: one(rows.filter((r) => r.seconds <= SHORT_SECONDS)), long: one(rows.filter((r) => r.seconds > SHORT_SECONDS)) };
};

// ---- keyword expansion and micro-niches, from this search's own videos (no extra YouTube units) ----

const QUESTION = new Set('how what why when where which who can should does do is are will'.split(' '));
const tokens = (text) => String(text).toLowerCase().replace(/['’]/g, '').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

/** Why someone might search it. Plain word rules, so they are a guide and not a measurement. */
const intentOf = (phrase) => {
    const w = new Set(tokens(phrase));
    const has = (...xs) => xs.some((x) => w.has(x));
    if (has('buy', 'price', 'cheap', 'deal', 'discount', 'coupon', 'cost')) return 'buy';
    if (has('best', 'vs', 'versus', 'review', 'compare', 'comparison', 'top', 'alternative', 'alternatives')) return 'compare';
    if (QUESTION.has(tokens(phrase)[0]) || has('tutorial', 'guide', 'learn', 'beginners', 'beginner', 'tips', 'ideas', 'explained', 'steps')) return 'learn';
    if (has('news', 'update', 'updates', 'latest', 'live', 'today')) return 'news';
    return 'general';
};

/**
 * Narrower and related keywords found in the titles and tags of the videos that rank for the search, each with its own reading
 * from the same videos: how many use it, their typical views, and how many are small-channel wins. A phrase must appear in at least
 * two videos, and fewer than three is marked thin. Nothing here is search volume.
 */
const expandKeywords = (rows, q, limit = 30, isWin = isSmallWin) => {
    const asked = new Set(tokens(q));
    const hay = rows.map((r) => ` ${[r.title, ...(r.tags ?? [])].map((t) => tokens(t).join(' ')).join(' | ')} `);
    const found = new Set();
    const edge = (x) => STOP.has(x) || x.length < 2 || /^\d+$/.test(x);
    for (const r of rows) {
        for (const text of [r.title, ...(r.tags ?? [])]) {
            const w = tokens(text);
            for (let n = 2; n <= 5; n++) {
                for (let i = 0; i + n <= w.length; i++) {
                    const gram = w.slice(i, i + n);
                    // A phrase may begin with a question word, but otherwise should start and end on a real word.
                    if ((edge(gram[0]) && !QUESTION.has(gram[0])) || edge(gram[gram.length - 1])) continue;
                    if (gram.every((x) => asked.has(x))) continue;
                    found.add(gram.join(' '));
                }
            }
        }
    }
    const items = [];
    for (const phrase of found) {
        if (phrase.length > 60) continue;
        const list = [];
        hay.forEach((h, i) => { if (h.includes(` ${phrase} `)) list.push(rows[i]); });
        if (list.length < 2) continue;
        const shorts = list.filter((v) => v.seconds <= SHORT_SECONDS).length;
        const wins = list.filter(isWin).length;
        const words = phrase.split(' ');
        const rate = wins / list.length;
        items.push({
            phrase, videos: list.length, median_views: median(list.map((v) => v.views)), small_wins: wins,
            kind: QUESTION.has(words[0]) ? 'question' : shorts / list.length >= 0.6 ? 'shorts' : words.length >= 3 ? 'long_tail' : 'related',
            intent: intentOf(phrase),
            opening: list.length < 3 ? 'thin' : rate >= 0.3 ? 'open' : rate >= 0.1 ? 'mixed' : 'crowded',
        });
    }
    // A shorter phrase inside a chosen longer one with the same count adds nothing.
    items.sort((a, b) => b.videos - a.videos || b.small_wins - a.small_wins || b.phrase.length - a.phrase.length);
    const chosen = [];
    for (const it of items) {
        if (chosen.some((c) => c.phrase.includes(it.phrase) && c.videos >= it.videos)) continue;
        chosen.push(it);
        if (chosen.length === limit) break;
    }
    // Clusters: each phrase joins the group of its most widely used word.
    const freq = new Map();
    for (const it of chosen) for (const w of new Set(tokens(it.phrase))) if (!STOP.has(w) && !asked.has(w) && w.length > 2) freq.set(w, (freq.get(w) ?? 0) + 1);
    const groups = new Map();
    for (const it of chosen) {
        const best = [...new Set(tokens(it.phrase))].filter((w) => freq.get(w) >= 2).sort((a, b) => freq.get(b) - freq.get(a))[0];
        if (best) groups.set(best, [...(groups.get(best) ?? []), it.phrase]);
    }
    const clusters = [...groups.entries()].filter(([, p]) => p.length >= 2).map(([name, phrases]) => ({ name, phrases })).sort((a, b) => b.phrases.length - a.phrases.length).slice(0, 6);
    return {
        items: chosen, clusters, sample: rows.length,
        note: 'Phrases the ranking videos use, read from this search only. Each reading covers just those videos, and none of this is search volume.',
    };
};

/** One search and 2 units: the search, then details for up to 50 videos and their channels. */
const exploreKeyword = async (api, { q, region = 'US', language = 'en', days = 90, now = Date.now(), baseline = process.env.RESEARCH_BASELINE === 'on' }) => {
    const found = (await api('search', {
        part: 'snippet', type: 'video', q, maxResults: '50', publishedAfter: new Date(now - days * DAY).toISOString(), relevanceLanguage: language, regionCode: region,
    })).items ?? [];
    const ids = [...new Set(found.map((i) => i.id?.videoId).filter(Boolean))];
    const videos = [];
    for (const group of chunk(ids, 50)) videos.push(...((await api('videos', { part: 'snippet,statistics,contentDetails', id: group.join(',') })).items ?? []));
    const byId = new Map(videos.map((v) => [v.id, v]));
    const { subs, uploads, countries } = await channelSubs(api, videos, baseline);
    // Kept in the order YouTube ranked them for this search.
    const rows = ids.filter((id) => byId.has(id)).map((id, i) => videoRow(byId.get(id), subs, now, i + 1, countries));
    const usual = baseline ? await baselines(api, rows, uploads) : new Map();
    const long = rows.filter((r) => r.seconds > SHORT_SECONDS);
    const smallWins = long.filter(isSmallWin).length;
    return {
        q, region, language, days, taken_at: new Date(now).toISOString(), results: rows.length,
        score: opportunityScore(rows), opening: opening(smallWins), small_wins: smallWins, median_views: median(long.map((r) => r.views)),
        shorts_share: rows.length ? Math.round((rows.filter((r) => r.seconds <= SHORT_SECONDS).length / rows.length) * 100) : 0,
        fresh_share: rows.length ? Math.round((rows.filter((r) => r.fresh).length / rows.length) * 100) : 0,
        typical_minutes: Math.round(median(long.map((r) => r.seconds)) / 6) / 10,
        tags: tagUse(rows), related: relatedPhrases(rows, q), times: postingTimes(rows, region), heatmap: heatmapOf(rows, region),
        verdict: verdictOf(rows, opportunityScore(rows)),
        breakdown: breakdown(rows, opportunityScore(rows)),
        expansion: expandKeywords(rows, q),
        window: speedWindow(rows, now),
        modes: modesOf(rows),
        ranking: rows.slice(0, 15).map(({ tags, hashtags, ...rest }) => {
            const own = usual.get(rest.id);
            const hours = Math.max(1, (now - Date.parse(rest.published)) / 3_600_000);
            return {
                ...rest, times_channel_size: rest.subs ? Math.round((rest.views / Math.max(rest.subs, 1000)) * 10) / 10 : null,
                views_per_hour: Math.round(rest.views / hours),
                ...(own && own.median > 0 ? { usual_views: own.median, usual_from: own.n, times_usual: Math.round((rest.views / own.median) * 10) / 10 } : {}),
            };
        }),
        note: 'A snapshot: what YouTube shows differs by viewer, place and time, so no rank is guaranteed.',
    };
};

// ---- Shorts research: a search for videos under four minutes, kept to real Shorts and judged on their own ----

const SHORTS_MIN_SAMPLE = 10;
const isShortWin = (r) => r.subs !== null && r.subs < SMALL_CHANNEL && r.views >= 10_000;

/**
 * Reads a set of Shorts on their own terms. There is no Opportunity Score here: that is tuned on long videos, and mixing the two would
 * mislead. What is shown is counted straight from these videos. `enough` is false under 10 Shorts, and then no opening is claimed.
 */
const shortsReading = (rows, now = Date.now()) => {
    const wins = rows.filter(isShortWin).length;
    const enough = rows.length >= SHORTS_MIN_SAMPLE;
    const perHour = rows.map((r) => r.views / Math.max(1, (now - Date.parse(r.published)) / 3_600_000));
    return {
        sample: rows.length, enough, small_wins: wins,
        opening: enough ? opening(wins) : 'thin',
        median_views: median(rows.map((r) => r.views)), median_seconds: median(rows.map((r) => r.seconds)),
        median_views_per_hour: Math.round(median(perHour)),
        fresh_share: rows.length ? Math.round((rows.filter((r) => r.fresh).length / rows.length) * 100) : 0,
        big_channel_share: rows.length ? Math.round((rows.filter((r) => r.subs !== null && r.subs >= BIG_CHANNEL).length / rows.length) * 100) : 0,
        note: enough
            ? 'Counted from these Shorts only. A small-channel win is a Short from a channel under 100,000 subscribers with at least 10,000 views. This is not search volume and not a promise of views.'
            : `Only ${rows.length} Shorts came back, which is too few to say whether there is an opening. Try a broader keyword.`,
    };
};

/** One search (100 units) and 2 more: the search runs with YouTube's under-4-minutes filter, then only videos of 3 minutes or less are kept. */
const exploreShorts = async (api, { q, region = 'US', language = 'en', days = 90, now = Date.now() }) => {
    const found = (await api('search', {
        part: 'snippet', type: 'video', q, maxResults: '50', videoDuration: 'short', publishedAfter: new Date(now - days * DAY).toISOString(), relevanceLanguage: language, regionCode: region,
    })).items ?? [];
    const ids = [...new Set(found.map((i) => i.id?.videoId).filter(Boolean))];
    const videos = [];
    for (const group of chunk(ids, 50)) videos.push(...((await api('videos', { part: 'snippet,statistics,contentDetails', id: group.join(',') })).items ?? []));
    const byId = new Map(videos.map((v) => [v.id, v]));
    const { subs } = await channelSubs(api, videos, false);
    const rows = ids.filter((id) => byId.has(id)).map((id, i) => videoRow(byId.get(id), subs, now, i + 1)).filter((r) => r.seconds <= SHORT_SECONDS).map((r, i) => ({ ...r, rank: i + 1 }));
    return {
        mode: 'shorts', q, region, language, days, taken_at: new Date(now).toISOString(), results: rows.length,
        reading: shortsReading(rows, now),
        tags: tagUse(rows), related: relatedPhrases(rows, q), expansion: expandKeywords(rows, q, 30, isShortWin), heatmap: heatmapOf(rows, region),
        ranking: rows.slice(0, 15).map(({ tags, hashtags, ...rest }) => ({
            ...rest, times_channel_size: rest.subs ? Math.round((rest.views / Math.max(rest.subs, 1000)) * 10) / 10 : null,
            views_per_hour: Math.round(rest.views / Math.max(1, (now - Date.parse(rest.published)) / 3_600_000)),
        })),
        note: 'A snapshot of Shorts that YouTube returned for this keyword: what viewers see differs by person, place and time.',
    };
};

/** What is most watched right now in a country. 1 unit. */
const trending = async (api, { region = 'US', category = '', now = Date.now() }) => {
    const data = await api('videos', { part: 'snippet,statistics,contentDetails', chart: 'mostPopular', regionCode: region, maxResults: '50', ...(category ? { videoCategoryId: category } : {}) });
    const rows = (data.items ?? []).map((v, i) => videoRow(v, new Map(), now, i + 1));
    return {
        q: category ? `trending:${category}` : 'trending', region, taken_at: new Date(now).toISOString(), results: rows.length,
        tags: tagUse(rows),
        items: rows.slice(0, 50).map(({ tags, hashtags, ...rest }) => ({ ...rest, hashtags: hashtags.slice(0, 5), views_per_hour: Math.round(rest.views / Math.max(1, (now - Date.parse(rest.published)) / 3_600_000)) })),
        note: 'YouTube’s own most-popular chart for this country, as it was when checked.',
    };
};

module.exports = { speedWindow, shortsReading, exploreShorts, heatmapOf, expandKeywords, intentOf, breakdown, modesOf, verdictOf, baselines, REGION_OFFSET, relatedPhrases, tagUse, postingTimes, opportunityScore, exploreKeyword, trending };
