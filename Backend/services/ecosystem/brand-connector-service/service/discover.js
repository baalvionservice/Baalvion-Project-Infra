'use strict';
// Discovery from searches people already made (no YouTube units spent): videos that beat their channel's size, and the title shapes they share.
const SHORT_SECONDS = 180;

/**
 * Videos from small channels that drew at least 3 times their channel's size, each once, best first.
 * Rows are saved keyword explorations. Shorts are included only when asked for.
 */
const pool = (rows, { shorts = false } = {}) => {
    const found = new Map();
    for (const row of rows) {
        for (const v of row.result?.ranking ?? []) {
            // Small channel, real views: the topic pulled the audience, not the channel.
            if (!(v.times_channel_size >= 3 && v.subs !== null && v.subs < 100_000 && v.views >= 5000)) continue;
            if (!shorts && !(v.seconds > SHORT_SECONDS)) continue;
            const known = found.get(v.id);
            if (!known || v.times_channel_size > known.times_channel_size) {
                found.set(v.id, {
                    id: v.id, title: v.title, channel: v.channel, subs: v.subs, views: v.views, times_channel_size: v.times_channel_size,
                    seconds: v.seconds, published: v.published, keyword: row.q, region: row.region,
                });
            }
        }
    }
    return [...found.values()].sort((a, b) => b.times_channel_size - a.times_channel_size);
};

// Shapes a title can have. The word-based ones only recognise English titles; numbers, questions and brackets work in any language.
const SHAPES = [
    { key: 'number', label: 'A number in the title', test: (t) => /(^|\s)[#$€£₹]?\d[\d,.]*[kKmM%]?(?=\s|$|[:!?)])/.test(t) && !/^\D*\b(19|20)\d\d\b\D*$/.test(t) },
    { key: 'question', label: 'Asks a question', test: (t) => /[?？؟]/.test(t) },
    { key: 'how', label: '“How to” or “How I”', test: (t) => /\bhow (to|i|we)\b/i.test(t) },
    { key: 'why', label: 'Explains “why”', test: (t) => /\bwhy\b/i.test(t) },
    { key: 'first', label: 'First-person story (“I …”)', test: (t) => /^I\s/.test(t) || /\bI (tried|tested|built|made|spent|bought|survived|quit)\b/i.test(t) },
    { key: 'versus', label: 'One thing against another', test: (t) => /\b(vs\.?|versus)\s/i.test(t) },
    { key: 'best', label: '“Best” or “Top” list', test: (t) => /\b(best|top \d+|top ten)\b/i.test(t) },
    { key: 'brackets', label: 'Extra detail in brackets', test: (t) => /[([【].{2,40}[)\]】]/.test(t) },
    { key: 'year', label: 'Names the year', test: (t) => /\b20[2-3]\d\b/.test(t) },
];

const median = (list) => {
    if (!list.length) return 0;
    const s = [...list].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : Math.round(((s[mid - 1] + s[mid]) / 2) * 10) / 10;
};

/** How often each title shape appears among the videos, and how far those videos went. Shapes seen fewer than 3 times are left out. */
const formats = (videos) => SHAPES.map(({ key, label, test }) => {
    const hits = videos.filter((v) => test(String(v.title)));
    return {
        key, label, videos: hits.length, share: videos.length ? Math.round((hits.length / videos.length) * 100) : 0,
        median_times: median(hits.map((v) => v.times_channel_size)), median_views: median(hits.map((v) => v.views)),
        examples: hits.slice(0, 3).map(({ id, title, channel, times_channel_size }) => ({ id, title, channel, times_channel_size })),
    };
}).filter((f) => f.videos >= 3).sort((a, b) => b.videos - a.videos);

module.exports = { pool, formats, SHAPES };
