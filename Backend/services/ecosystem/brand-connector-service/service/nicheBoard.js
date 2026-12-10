'use strict';
// The niche board: every keyword people searched lately that had enough videos to judge, with our verdict for it.
// Pure, built only from saved search results, so it spends no YouTube units.

const checkOf = (result, id) => result.verdict?.checks?.find((c) => c.id === id);

const card = (row) => {
    const r = row.result;
    const ranking = r.ranking ?? [];
    const checks = r.verdict.checks;
    const difficulty = r.breakdown?.parts?.find((p) => p.id === 'difficulty')?.score ?? null;
    return {
        q: row.q, region: row.region, language: row.language, verdict: r.verdict.verdict, score: r.score,
        passed: checks.filter((c) => c.ok).length, total: checks.length,
        checks: checks.map((c) => ({ title: c.title, ok: c.ok, detail: c.detail })),
        small_wins: r.small_wins ?? 0, median_views: r.median_views ?? 0, ease: difficulty, shorts_share: r.shorts_share ?? null,
        channels: new Set(ranking.map((v) => v.channel)).size,
        // Example videos: the ones that did best for their channel's size.
        videos: [...ranking].sort((a, b) => (b.times_channel_size ?? 0) - (a.times_channel_size ?? 0)).slice(0, 3).map((v) => ({ id: v.id, title: v.title })),
        checked_at: row.explored_at,
    };
};

/** The newest saved answer for each keyword and country, judged ones only, best score first. `rows` are newest first. */
const board = (rows) => {
    const seen = new Set();
    const out = [];
    for (const row of rows) {
        const key = `${row.q}|${row.region}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const verdict = row.result?.verdict?.verdict;
        if (!['enter', 'wait', 'avoid'].includes(verdict) || !checkOf(row.result, 'sample')?.ok) continue;
        out.push(card(row));
    }
    return out.sort((a, b) => b.score - a.score);
};

module.exports = { board };
