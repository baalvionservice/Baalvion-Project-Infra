'use strict';
// A channel's headline numbers, the milestones they have passed, and how the newest video compares with the ones before it.
// Pure. The figures are worked out from YouTube's public ones; the only estimates are the niche tag and
// revenue range from channelNiche.js, which are off unless RESEARCH_CHANNEL_ESTIMATES=true.
const { detectNiche, revenueEstimate, estimatesOn } = require('./channelNiche');

const SHORT_SECONDS = 180;
const MIN_COMPARE = 5;

const LADDERS = {
    subs: [10, 50, 100, 150, 200, 300, 500, 750, 1000, 2000, 3000, 4000, 5000, 7500, 10000, 15000, 25000, 50000, 75000, 100000, 150000, 250000, 500000, 750000, 1e6, 2e6, 5e6, 1e7, 2.5e7, 5e7, 1e8],
    views: [100, 500, 1000, 5000, 10000, 25000, 50000, 75000, 90000, 100000, 125000, 150000, 200000, 250000, 500000, 750000, 1e6, 2e6, 5e6, 1e7, 2.5e7, 5e7, 1e8, 2.5e8, 5e8, 1e9, 1e10],
    videos: [1, 5, 10, 25, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 2000, 5000, 10000],
};

/** Where a number sits: the last milestone reached, the next one, how far between them (0-100) and how many are passed. */
const progress = (value, ladder) => {
    if (value === null || value === undefined) return null;
    const passed = ladder.filter((m) => value >= m).length;
    const from = passed ? ladder[passed - 1] : 0;
    const to = ladder[passed] ?? null;
    return { value, from, to, passed, percent: to === null ? 100 : Math.floor(((value - from) / (to - from)) * 100) };
};

const median = (list) => { const s = [...list].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

/** The newest upload against the typical views of earlier uploads of the same kind (Short or long). */
const latestVideo = (recent, now = Date.now()) => {
    const list = [...(recent ?? [])].sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
    const v = list[0];
    if (!v) return null;
    const isShort = v.seconds <= SHORT_SECONDS;
    const earlier = list.slice(1).filter((x) => (x.seconds <= SHORT_SECONDS) === isShort);
    const typical = earlier.length >= MIN_COMPARE ? median(earlier.map((x) => x.views)) : null;
    const tooEarly = now - Date.parse(v.published) < 48 * 3_600_000;
    return {
        id: v.id, title: v.title, published: v.published, views: v.views, likes: v.likes, comments: v.comments, short: isShort,
        compared_with: earlier.length, typical_views: typical, too_early: tooEarly,
        change_percent: typical && !tooEarly ? Math.round((v.views / typical - 1) * 100) : null,
    };
};

/** Our own publishing checklist for one video. Not a YouTube score. */
const checklist = (v) => {
    const d = v.description ?? '';
    const hashtags = (d.match(/(^|\s)#[\p{L}\p{N}_]+/gu) ?? []).length;
    const list = [
        ['Title is 30 to 70 characters', v.title.length >= 30 && v.title.length <= 70, `It has ${v.title.length}. Shorter than 30 says little; past 70 is usually cut off.`],
        ['Description is at least 200 characters', d.length >= 200, `It has ${d.length}. Say what the video covers, in your viewers' words.`],
        ['At least 5 tags', (v.tags ?? []).length >= 5, `It has ${(v.tags ?? []).length}.`],
        ['1 to 5 hashtags in the description', hashtags >= 1 && hashtags <= 5, `It has ${hashtags}.`],
        ...(v.seconds > SHORT_SECONDS ? [['Chapters in the description', /(^|\n)\s*0?0:00/.test(d), 'Add timestamps that start at 0:00.']] : []),
    ].map(([label, ok, fix]) => ({ label, ok, fix: ok ? null : fix }));
    return { passed: list.filter((c) => c.ok).length, total: list.length, items: list };
};

/** Every recent upload against the typical views of the other uploads of its kind. */
const videoList = (recent, now = Date.now()) => [...(recent ?? [])]
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published))
    .map((v, _, all) => {
        const isShort = v.seconds <= SHORT_SECONDS;
        const others = all.filter((x) => x.id !== v.id && (x.seconds <= SHORT_SECONDS) === isShort);
        const typical = others.length >= MIN_COMPARE ? median(others.map((x) => x.views)) : null;
        const tooEarly = now - Date.parse(v.published) < 48 * 3_600_000;
        return {
            id: v.id, title: v.title, published: v.published, views: v.views, short: isShort,
            change_percent: typical && !tooEarly ? Math.round((v.views / typical - 1) * 100) : null, too_early: tooEarly, checklist: checklist(v),
        };
    });

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const num = (n) => n.toLocaleString('en-US');

/** Plain observations from the recent uploads. Each needs enough videos on both sides, and says what was compared. */
const insights = (recent, now = Date.now()) => {
    const list = recent ?? [];
    const out = [];
    const long = list.filter((v) => v.seconds > SHORT_SECONDS);
    const shorts = list.filter((v) => v.seconds <= SHORT_SECONDS);
    const typical = (g) => median(g.map((v) => v.views));
    // The best and worst of the groups that have enough videos.
    const compare = (title, groups, min) => {
        const ready = groups.filter(([, g]) => g.length >= min).map(([name, g]) => ({ name, views: typical(g), count: g.length })).sort((a, b) => b.views - a.views);
        const best = ready[0]; const worst = ready[ready.length - 1];
        if (ready.length < 2 || best.views <= worst.views) return;
        out.push({ title: `${title}: ${best.name}`, text: `Typical views ${num(best.views)} across ${best.count} videos, against ${num(worst.views)} across ${worst.count} for ${worst.name}.` });
    };
    compare('Format doing better', [['Shorts', shorts], ['long videos', long]], 3);
    compare('Best length', [['under 8 minutes', long.filter((v) => v.seconds < 480)], ['8 to 20 minutes', long.filter((v) => v.seconds >= 480 && v.seconds <= 1200)], ['over 20 minutes', long.filter((v) => v.seconds > 1200)]], 3);
    if (list.length >= 10) compare('Best day (UTC)', DAYS.map((name, i) => [name, list.filter((v) => new Date(v.published).getUTCDay() === i)]), 2);
    compare('Titles', [['with a number', list.filter((v) => /\d/.test(v.title))], ['without a number', list.filter((v) => !/\d/.test(v.title))]], 3);
    if (list.length >= 3) {
        const times = list.map((v) => Date.parse(v.published)).sort((a, b) => b - a);
        const gap = Math.round(median(times.slice(1).map((t, i) => times[i] - t)) / 86_400_000);
        const since = Math.floor((now - times[0]) / 86_400_000);
        out.push({ title: `Last upload ${since} day${since === 1 ? '' : 's'} ago`, text: `Your usual gap is ${gap < 1 ? 'under a day' : `${gap} day${gap === 1 ? '' : 's'}`}, from your last ${list.length} uploads.` });
    }
    return out;
};

/** Questions and best-liked comments. Writers' names are left out. Pure. */
const readComments = (threads) => {
    const all = (threads ?? []).map((t) => t.snippet?.topLevelComment?.snippet).filter(Boolean)
        .map((c) => ({ text: String(c.textOriginal ?? '').slice(0, 300), likes: Number(c.likeCount ?? 0) }));
    const byLikes = (a, b) => b.likes - a.likes;
    return { read: all.length, questions: all.filter((c) => /[?？]/.test(c.text)).sort(byLikes).slice(0, 10), top: [...all].sort(byLikes).slice(0, 5) };
};

const DAY = 86_400_000;
/** How many views a channel gets per video, day and month, worked out from public figures. */
const pace = (item, snap, now = Date.now()) => {
    const recent = snap.recent ?? [];
    const month = recent.filter((v) => now - Date.parse(v.published) <= 30 * DAY);
    const sum = month.reduce((n, v) => n + v.views, 0);
    const born = Date.parse(item.snippet.publishedAt ?? '');
    const age = born ? Math.max(1, Math.floor((now - born) / DAY)) : null;
    return {
        typical_per_video: recent.length ? median(recent.map((v) => v.views)) : null,
        average_per_video: snap.videos ? Math.round(snap.views / snap.videos) : null,
        uploads_30d: month.length,
        // Only the newest uploads are read, so a very busy channel's month may hold more than we saw.
        uploads_capped: month.length > 0 && month.length === recent.length && recent.length < snap.videos,
        month_views: sum, day_views: Math.round(sum / 30),
        lifetime_per_day: age ? Math.round(snap.views / age) : null,
        shorts_share: recent.length ? Math.round((recent.filter((v) => v.seconds <= SHORT_SECONDS).length / recent.length) * 100) : null,
        created: item.snippet.publishedAt ?? null,
    };
};

const overview = (item, snap, now = Date.now(), env = process.env) => {
    const figures = pace(item, snap, now);
    const niche = estimatesOn(env) ? detectNiche(snap.recent, item.topicDetails?.topicCategories) : null;
    return {
    niche, revenue: niche ? revenueEstimate(niche, item.snippet.country, snap.recent, figures) : null,
    pace: figures,
    insights: insights(snap.recent, now), recent: videoList(snap.recent, now),
    youtube_id: item.id, title: item.snippet.title, handle: item.snippet.customUrl ?? null, avatar: item.snippet.thumbnails?.medium?.url ?? item.snippet.thumbnails?.default?.url ?? null,
    subs: progress(snap.subs, LADDERS.subs), views: progress(snap.views, LADDERS.views), videos: progress(snap.videos, LADDERS.videos),
    latest: latestVideo(snap.recent, now), checked_at: new Date(now).toISOString(),
    };
};

module.exports = { pace, progress, latestVideo, checklist, videoList, insights, readComments, overview, LADDERS };
