'use strict';
// Channel research from PUBLIC YouTube data. Nothing here reads anyone's private account.
//
// REVENUE: YouTube does not share other channels' earnings. Every revenue figure is an ESTIMATE:
// public views times an assumed earning per 1,000 views (RPM) for the niche. Always shown as a range.
//
// QUOTA: a Google Cloud project gets two separate daily allowances that matter here: searches (search.list,
// 100 calls a day by default) and units for the other reads (10,000 a day, most reads cost 1). Every call is
// counted here before it is made, so nothing can use more than the daily budgets. Raise a budget only after
// Google has granted the same number to the project. Use a project of its own for research.
const { AppError } = require('../utils/errors');

const DAY = 86_400_000;
const SHORT_SECONDS = 180;
const RECENT_VIDEOS = 50;
const MAX_TRACKED = 200;
const MAX_NICHES = 100;

/** Assumed creator earnings per 1,000 views in US dollars: [low, high]. Guesses to edit, not facts. */
const DEFAULT_RPM = {
    finance: { long: [6, 18], short: [0.02, 0.08] },
    tech: { long: [3, 10], short: [0.02, 0.07] },
    history: { long: [2, 7], short: [0.01, 0.06] },
    entertainment: { long: [1, 4], short: [0.01, 0.05] },
    india: { long: [0.3, 1.5], short: [0.005, 0.03] },
    other: { long: [1, 5], short: [0.01, 0.05] },
};
const NICHES = Object.keys(DEFAULT_RPM);

const median = (list) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : 0);
const seconds = (iso) => { const m = String(iso).match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) ?? []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };
const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

const config = (env = process.env) => ({
    key: env.YOUTUBE_API_KEY || null,
    base: env.YOUTUBE_API_BASE || 'https://www.googleapis.com/youtube/v3',
    budget: Number(env.RESEARCH_DAILY_QUOTA) || 8000,
    // What the public website may use of the day's budget, so visitors can never use up what the team needs.
    publicBudget: Math.min(Number(env.RESEARCH_PUBLIC_DAILY_QUOTA) || 3000, Number(env.RESEARCH_DAILY_QUOTA) || 8000),
    // Searches a day (search.list), and the public website's share of them.
    searchBudget: Number(env.RESEARCH_DAILY_SEARCHES) || 100,
    publicSearchBudget: Math.min(Number(env.RESEARCH_PUBLIC_DAILY_SEARCHES) || 60, Number(env.RESEARCH_DAILY_SEARCHES) || 100),
});
const enabled = () => Boolean(config().key);

/** The date YouTube's allowance is counted by: it resets at midnight Pacific time. */
const quotaDay = (now = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(now);

/** A pasted link, @handle or id becomes { id } or { handle }. Anything else is refused. */
const parseChannelRef = (input) => {
    const text = String(input ?? '').trim();
    const bad = (message) => new AppError('VALIDATION_ERROR', message, 400);
    if (/^UC[\w-]{22}$/.test(text)) return { id: text };
    if (/^@[\w.-]{3,60}$/.test(text)) return { handle: text };
    let url;
    try { url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); } catch { throw bad('Paste a YouTube channel link, an @handle or a channel id.'); }
    if (!/^(www\.|m\.)?youtube\.com$/i.test(url.hostname)) throw bad('That is not a YouTube link.');
    const parts = url.pathname.split('/').filter(Boolean);
    if (/^@[\w.-]{3,60}$/.test(parts[0] ?? '')) return { handle: parts[0] };
    if (parts[0] === 'channel' && /^UC[\w-]{22}$/.test(parts[1] ?? '')) return { id: parts[1] };
    throw bad('Use the channel page link (youtube.com/@name or youtube.com/channel/…), not a video link.');
};

/** Counts against one of today's two allowances before anything is spent. Throws when there is not enough left. */
const take = async (db, [column, publicColumn], amount, { budget, publicBudget, now, tooSmall, usedUp }) => {
    if (amount > budget || (publicBudget !== null && amount > publicBudget)) throw new AppError('QUOTA', tooSmall, 429);
    // Public visitors draw on a smaller share of the same day's budget.
    const pub = publicBudget === null ? 0 : amount;
    // The column names are the two fixed pairs below, never input.
    const [rows] = await db.sequelize.query(
        `INSERT INTO brand.media_research_quota (day, ${column}, ${publicColumn}) VALUES (:day, :amount, :pub)
         ON CONFLICT (day) DO UPDATE SET ${column} = media_research_quota.${column} + :amount, ${publicColumn} = media_research_quota.${publicColumn} + :pub
         WHERE media_research_quota.${column} + :amount <= :budget AND (:pub = 0 OR media_research_quota.${publicColumn} + :pub <= :publicBudget)
         RETURNING ${column} AS total`,
        { replacements: { day: quotaDay(now), amount, budget, pub, publicBudget: publicBudget ?? 0 } },
    );
    if (!rows.length) throw new AppError('QUOTA', usedUp, 429);
    return rows[0].total;
};

const spend = (db, units, { budget = config().budget, publicBudget = null, now = Date.now() } = {}) => take(db, ['used', 'public_used'], units, {
    budget, publicBudget, now,
    tooSmall: 'The daily research allowance is smaller than this one request.', usedUp: "Today's research allowance is used up. It resets at midnight Pacific time.",
});

const spendSearch = (db, { budget = config().searchBudget, publicBudget = null, now = Date.now() } = {}) => take(db, ['searches', 'public_searches'], 1, {
    budget, publicBudget, now,
    tooSmall: 'No searches are allowed today.', usedUp: "Today's searches are used up. They reset at midnight Pacific time.",
});

const quotaStatus = async (db, now = Date.now()) => {
    const row = await db.MediaResearchQuota.findByPk(quotaDay(now));
    const { budget, publicBudget, searchBudget, publicSearchBudget } = config();
    return {
        day: quotaDay(now), used: row?.used ?? 0, budget, left: Math.max(0, budget - (row?.used ?? 0)), public_used: row?.public_used ?? 0, public_budget: publicBudget,
        searches: row?.searches ?? 0, search_budget: searchBudget, searches_left: Math.max(0, searchBudget - (row?.searches ?? 0)),
        public_searches: row?.public_searches ?? 0, public_search_budget: publicSearchBudget,
    };
};

/**
 * Returns api(path, query): counts the units, calls YouTube, and never lets the key into an error message.
 * With scope "public" the units also count against the public website's smaller share.
 */
const makeApi = (db, { fetcher = fetch, now = () => Date.now(), scope = 'internal' } = {}) => {
    const c = config();
    if (!c.key) throw new AppError('UNAVAILABLE', 'YouTube research is not switched on yet (no API key on the server)', 503);
    return async (endpoint, params) => {
        const isPublic = scope === 'public';
        if (endpoint === 'search') await spendSearch(db, { budget: c.searchBudget, publicBudget: isPublic ? c.publicSearchBudget : null, now: now() });
        else await spend(db, 1, { budget: c.budget, publicBudget: isPublic ? c.publicBudget : null, now: now() });
        const url = `${c.base}/${endpoint}?${new URLSearchParams({ ...params, key: c.key })}`;
        let res;
        try { res = await fetcher(url); } catch { throw new AppError('BAD_GATEWAY', 'Could not reach YouTube', 502); }
        if (!res.ok) {
            const body = await res.text().catch(() => '');
            const reason = (() => { try { return JSON.parse(body).error?.errors?.[0]?.reason ?? ''; } catch { return ''; } })();
            if (reason === 'quotaExceeded') throw new AppError('QUOTA', "YouTube says this project's daily allowance is used up. It resets at midnight Pacific time.", 429);
            throw new AppError('BAD_GATEWAY', `YouTube refused the request (${res.status}${reason ? `: ${reason}` : ''})`, 502);
        }
        return res.json();
    };
};

const resolve = async (api, ref) => {
    const data = await api('channels', { part: 'snippet,statistics,contentDetails,topicDetails', ...(ref.id ? { id: ref.id } : { forHandle: ref.handle }) });
    const item = data.items?.[0];
    if (!item) throw new AppError('NOT_FOUND', 'YouTube has no channel with that link.', 404);
    return item;
};

/** The channel's numbers today and its latest uploads. About 3 units. */
const takeSnapshot = async (api, item, now = Date.now(), { details = false } = {}) => {
    const uploads = item.contentDetails?.relatedPlaylists?.uploads;
    const ids = uploads
        ? ((await api('playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: String(RECENT_VIDEOS) })).items ?? []).map((i) => i.contentDetails.videoId)
        : [];
    const recent = [];
    for (const group of chunk(ids, 50)) {
        for (const v of (await api('videos', { part: 'snippet,statistics,contentDetails', id: group.join(',') })).items ?? []) {
            recent.push({
                id: v.id, title: v.snippet.title, published: v.snippet.publishedAt, seconds: seconds(v.contentDetails.duration),
                views: Number(v.statistics.viewCount ?? 0), likes: Number(v.statistics.likeCount ?? 0), comments: Number(v.statistics.commentCount ?? 0),
                tags: (v.snippet.tags ?? []).slice(0, 15).map((t) => String(t).slice(0, 40)),
                ...(details ? { description: String(v.snippet.description ?? '') } : {}),
            });
        }
    }
    const s = item.statistics ?? {};
    return {
        taken_at: new Date(now), subs: s.hiddenSubscriberCount ? null : Number(s.subscriberCount ?? 0),
        views: Number(s.viewCount ?? 0), videos: Number(s.videoCount ?? 0), recent,
    };
};

/** Numbers worked out from the newest snapshot, and an older one if there is one. */
const metrics = (latest, previous) => {
    const at = new Date(latest.taken_at).getTime();
    const recent = latest.recent ?? [];
    const month = recent.filter((v) => at - Date.parse(v.published) <= 30 * DAY);
    const long = recent.filter((v) => v.seconds > SHORT_SECONDS);
    const shorts = recent.filter((v) => v.seconds <= SHORT_SECONDS);
    const recentViews = recent.reduce((n, v) => n + v.views, 0);
    const days = previous ? (at - new Date(previous.taken_at).getTime()) / DAY : 0;
    // Views the whole channel gained between two checks, scaled to 30 days. Trusted only when 3 or more days apart.
    const gained = previous && days >= 3 ? Math.max(0, ((Number(latest.views) - Number(previous.views)) / days) * 30) : null;
    return {
        subs: latest.subs === null ? null : Number(latest.subs), total_views: Number(latest.views), videos: latest.videos,
        uploads_30d: month.length, typical_views: median(long.map((v) => v.views)),
        shorts_share: recent.length ? Math.round((shorts.length / recent.length) * 100) : 0,
        shorts_view_share: recentViews ? shorts.reduce((n, v) => n + v.views, 0) / recentViews : 0,
        views_30d: Math.round(gained ?? month.reduce((n, v) => n + v.views, 0)),
        basis: gained === null ? 'videos posted in the last 30 days' : `views gained over ${Math.round(days)} days`,
        subs_gained: previous && previous.subs !== null && latest.subs !== null ? Number(latest.subs) - Number(previous.subs) : null,
    };
};

const estimateRevenue = (m, niche = 'other', table = DEFAULT_RPM) => {
    const rpm = table[niche] ?? table.other ?? DEFAULT_RPM.other;
    const shortViews = m.views_30d * m.shorts_view_share;
    const longViews = m.views_30d - shortViews;
    const sum = (i) => (longViews * rpm.long[i] + shortViews * rpm.short[i]) / 1000;
    return { low: Math.round(sum(0)), high: Math.round(sum(1)), niche: table[niche] ? niche : 'other' };
};

// ---- Content map: what a channel covers, from titles and tags only (no transcripts, no AI) ----

const STOP = new Set(('a an the and or but of to in on at for with from by is are was were be been it its this that these those you your we our i my me they them he she his her '
    + 'not no yes do does did done how what why when where who which will can could should would just about into out up down over after before than then so as if more most very '
    + 'new video videos part episode full official shorts short vs ep').split(/\s+/));
const words = (text) => String(text).toLowerCase().replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));

const contentMap = (recent) => {
    const videos = recent ?? [];
    const total = videos.reduce((n, v) => n + v.views, 0) || 1;
    // A topic is a word or a pair of words used in the titles or tags of at least two videos.
    const seen = new Map();
    for (const v of videos) {
        const terms = new Set();
        for (const text of [v.title, ...(v.tags ?? [])]) {
            const w = words(text);
            for (let i = 0; i < w.length; i++) { terms.add(w[i]); if (i + 1 < w.length) terms.add(`${w[i]} ${w[i + 1]}`); }
        }
        for (const term of terms) {
            const e = seen.get(term) ?? { term, count: 0, views: 0, examples: [] };
            e.count += 1; e.views += v.views;
            if (e.examples.length < 3) e.examples.push(v.title);
            seen.set(term, e);
        }
    }
    const ranked = [...seen.values()].filter((e) => e.count >= 2)
        .sort((a, b) => b.count - a.count || b.views - a.views || b.term.length - a.term.length);
    const topics = [];
    for (const e of ranked) {
        // A single word that always appears inside a chosen pair adds nothing.
        if (topics.some((t) => t.term.includes(e.term) && t.videos >= e.count)) continue;
        topics.push({ term: e.term, videos: e.count, avg_views: Math.round(e.views / e.count), view_share: Math.round((e.views / total) * 100) / 100, examples: e.examples });
        if (topics.length === 12) break;
    }
    // A series is a title pattern shared by two or more videos: "Series: title", "Series | title", "Part 3".
    const groups = new Map();
    for (const v of videos) {
        const m = v.title.match(/^(.{3,40}?)\s*[:|]\s+\S/) || v.title.match(/^(.{3,40}?)\s+(?:part|episode|ep\.?|e)\s*\d+/i);
        if (!m) continue;
        const key = m[1].trim().toLowerCase();
        const g = groups.get(key) ?? { name: m[1].trim(), videos: 0, views: 0 };
        g.videos += 1; g.views += v.views;
        groups.set(key, g);
    }
    const series = [...groups.values()].filter((g) => g.videos >= 2).sort((a, b) => b.videos - a.videos).slice(0, 8);
    const dates = videos.map((v) => Date.parse(v.published)).filter(Number.isFinite).sort((a, b) => a - b);
    const gap = dates.length > 1 ? (dates.at(-1) - dates[0]) / (dates.length - 1) / DAY : null;
    const band = (lo, hi) => videos.filter((v) => v.seconds >= lo && v.seconds < hi).length;
    return {
        videos: videos.length,
        formats: { shorts: videos.filter((v) => v.seconds <= SHORT_SECONDS).length, long: videos.filter((v) => v.seconds > SHORT_SECONDS).length },
        length_bands: { under_3_min: band(0, 180), '3_to_8_min': band(180, 480), '8_to_15_min': band(480, 900), over_15_min: band(900, Infinity) },
        days_between_uploads: gap === null ? null : Math.round(gap * 10) / 10,
        topics, series,
        best: [...videos].sort((a, b) => b.views - a.views).slice(0, 3).map((v) => ({ id: v.id, title: v.title, views: v.views })),
    };
};

// ---- Niche scan: where do small channels already win for a search phrase? One search and a few units each ----

const scanPhrase = async (api, niche, { days = 120, now = Date.now() } = {}) => {
    const found = (await api('search', {
        part: 'snippet', type: 'video', q: niche.phrase, maxResults: '25', publishedAfter: new Date(now - days * DAY).toISOString(),
        relevanceLanguage: niche.language, regionCode: niche.region,
    })).items ?? [];
    const ids = [...new Set(found.map((i) => i.id?.videoId).filter(Boolean))];
    const videos = [];
    for (const group of chunk(ids, 50)) videos.push(...((await api('videos', { part: 'snippet,statistics,contentDetails', id: group.join(',') })).items ?? []));
    const channelIds = [...new Set(videos.map((v) => v.snippet.channelId))];
    const subs = new Map();
    for (const group of chunk(channelIds, 50)) {
        for (const c of (await api('channels', { part: 'statistics', id: group.join(',') })).items ?? []) subs.set(c.id, c.statistics.hiddenSubscriberCount ? null : Number(c.statistics.subscriberCount ?? 0));
    }
    const rows = videos.map((v) => ({
        id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, channel_id: v.snippet.channelId, subs: subs.get(v.snippet.channelId) ?? null,
        views: Number(v.statistics.viewCount ?? 0), seconds: seconds(v.contentDetails.duration), published: v.snippet.publishedAt,
    }));
    const long = rows.filter((r) => r.seconds > SHORT_SECONDS);
    const small = long.filter((r) => r.subs !== null && r.subs < 100_000 && r.views >= 10_000);
    return {
        scanned_at: new Date(now), results: rows.length, median_views: median(long.map((r) => r.views)), small_wins: small.length,
        // Views far above the channel's size suggest the topic pulled them, not the audience.
        top: [...long].sort((a, b) => b.views - a.views).slice(0, 5).map((r) => ({ ...r, times_channel_size: r.subs ? Math.round((r.views / Math.max(r.subs, 1000)) * 10) / 10 : null })),
    };
};

/**
 * New phrases worth scanning: word pairs that recur in the titles of videos from small channels that did well
 * in earlier scans, leaving out anything a current phrase already covers. Needs no extra YouTube units.
 */
const suggestPhrases = (scans, existing) => {
    const have = existing.map((p) => words(p).join(' ')).filter(Boolean);
    const found = new Map();
    for (const scan of scans) {
        for (const t of scan.top ?? []) {
            // A small channel's video that beat its own size is the sign worth following.
            if (t.subs === null || t.subs === undefined || t.subs >= 100_000 || t.views < 10_000) continue;
            const w = words(t.title);
            const seen = new Set();
            for (let i = 0; i + 1 < w.length; i++) seen.add(`${w[i]} ${w[i + 1]}`);
            for (const phrase of seen) {
                if (have.some((h) => h.includes(phrase) || phrase.includes(h))) continue;
                const e = found.get(phrase) ?? { phrase, videos: 0, example: t.title };
                e.videos += 1;
                found.set(phrase, e);
            }
        }
    }
    return [...found.values()].sort((x, y) => y.videos - x.videos || x.phrase.localeCompare(y.phrase)).slice(0, 12);
};

const opening = (smallWins) => (smallWins >= 3 ? 'good' : smallWins >= 1 ? 'possible' : 'hard');

module.exports = {
    DEFAULT_RPM, NICHES, MAX_TRACKED, MAX_NICHES, config, enabled, quotaDay, parseChannelRef, spend, spendSearch, quotaStatus, makeApi,
    resolve, takeSnapshot, metrics, estimateRevenue, contentMap, scanPhrase, opening, suggestPhrases,
};
