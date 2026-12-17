'use strict';
// How one channel posts and what works for it, read from its latest public videos. Pure. Needs at least 8 videos; otherwise it says so.
// Times are UTC here; the reader converts them to the viewer's and the channel country's time.
const { SHAPES } = require('./discover');

const DAY = 86_400_000;
const SHORT_SECONDS = 180;
const MIN_VIDEOS = 8;

const median = (list) => { if (!list.length) return 0; const s = [...list].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const top = (videos, pick, n = 3) => {
    const c = new Map();
    for (const v of videos) { const k = pick(new Date(v.published)); c.set(k, (c.get(k) ?? 0) + 1); }
    return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, n).map(([key, count]) => ({ key, count }));
};

/** `recent` is the channel's latest uploads: { title, published, seconds, views }. */
const patterns = (recent, now = Date.now()) => {
    const videos = (recent ?? []).filter((v) => v && v.published && Number.isFinite(Date.parse(v.published)));
    if (videos.length < MIN_VIDEOS) return { enough: false, sample: videos.length, note: `Only ${videos.length} public videos to read; at least ${MIN_VIDEOS} are needed to see a pattern.` };
    const times = videos.map((v) => Date.parse(v.published)).sort((a, b) => a - b);
    const spanDays = Math.max(1, (Math.max(now, times[times.length - 1]) - times[0]) / DAY);
    const gaps = times.slice(1).map((t, i) => (t - times[i]) / DAY);
    const long = videos.filter((v) => v.seconds > SHORT_SECONDS);
    const shorts = videos.filter((v) => v.seconds <= SHORT_SECONDS);

    // Title habits that go with more views: median views with the habit against without, only when both sides have at least 3 videos.
    const shapes = SHAPES.map(({ key, label, test }) => {
        const withIt = videos.filter((v) => test(String(v.title)));
        const without = videos.filter((v) => !test(String(v.title)));
        if (withIt.length < 3 || without.length < 3) return null;
        const a = median(withIt.map((v) => v.views)); const b = median(without.map((v) => v.views));
        return b > 0 ? { key, label, videos: withIt.length, times: Math.round((a / b) * 10) / 10 } : null;
    }).filter((s) => s && s.times >= 1.3).sort((x, y) => y.times - x.times).slice(0, 3);

    // When the best third of videos (by views) went out, which can differ from when the channel usually posts.
    const best = [...videos].sort((a, b) => b.views - a.views).slice(0, Math.max(3, Math.floor(videos.length / 3)));
    return {
        enough: true, sample: videos.length, span_days: Math.round(spanDays),
        per_week: Math.round((videos.length / spanDays) * 7 * 10) / 10,
        typical_gap_days: Math.round(median(gaps) * 10) / 10,
        long: { count: long.length, median_minutes: Math.round(median(long.map((v) => v.seconds)) / 6) / 10, median_views: median(long.map((v) => v.views)) },
        shorts: { count: shorts.length, median_views: median(shorts.map((v) => v.views)) },
        shorts_share: Math.round((shorts.length / videos.length) * 100),
        days_utc: top(videos, (d) => d.getUTCDay()).map(({ key, count }) => ({ day: key, videos: count })),
        hours_utc: top(videos, (d) => d.getUTCHours()).map(({ key, count }) => ({ hour: key, videos: count })),
        best_hours_utc: top(best, (d) => d.getUTCHours(), 2).map(({ key, count }) => ({ hour: key, videos: count })),
        shapes,
        note: `Read from this channel's latest ${videos.length} public videos. A pattern in what it did, not a rule and not a promise of views.`,
    };
};

module.exports = { patterns, MIN_VIDEOS };
