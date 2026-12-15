'use strict';
// Niches that are getting better: the same keyword and country checked at least a week apart, newest answer against the oldest we still hold.
// Pure, built from saved search results (kept 30 days), so it spends no YouTube units. A niche shows up only when it has been judged twice.
const DAY = 86_400_000;
const MIN_GAP_DAYS = 6;

const judged = (row) => {
    const r = row.result;
    return Boolean(r && r.verdict && ['enter', 'wait', 'avoid'].includes(r.verdict.verdict) && r.verdict.checks?.find((c) => c.id === 'sample')?.ok && typeof r.score === 'number');
};
const point = (row) => ({ score: row.result.score, small_wins: row.result.small_wins ?? 0, at: row.explored_at });

/**
 * `rows` are saved keyword answers, newest first. A niche is "blooming" when its score rose by 8 or more, or its small-channel wins rose by
 * 2 or more with the score not falling, and it has at least 2 small-channel wins now. Nothing is guessed: each item carries both readings.
 */
const rising = (rows) => {
    const groups = new Map();
    for (const row of rows) {
        if (!judged(row)) continue;
        const key = `${row.q}|${row.region}|${row.language}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
    }
    const out = [];
    for (const list of groups.values()) {
        const newest = list[0];
        const oldest = list[list.length - 1];
        const gap = (new Date(newest.explored_at).getTime() - new Date(oldest.explored_at).getTime()) / DAY;
        if (list.length < 2 || gap < MIN_GAP_DAYS) continue;
        const to = point(newest); const from = point(oldest);
        const scoreChange = to.score - from.score;
        const winsChange = to.small_wins - from.small_wins;
        if (to.small_wins < 2 || !(scoreChange >= 8 || (winsChange >= 2 && scoreChange >= 0))) continue;
        out.push({
            q: newest.q, region: newest.region, language: newest.language, verdict: newest.result.verdict.verdict,
            from, to, days: Math.round(gap), score_change: scoreChange, wins_change: winsChange, checks: list.length,
        });
    }
    return out.sort((a, b) => b.score_change - a.score_change || b.wins_change - a.wins_change).slice(0, 30);
};

module.exports = { rising, MIN_GAP_DAYS };
