'use strict';
// Site health: every checked page starts at 100 and loses points for each finding on it
// (never below 0). The score is the average over the checked pages.
const PENALTY = { critical: 50, high: 25, medium: 5, low: 2 };

function score(findings, checkedUrls) {
    const lost = new Map(checkedUrls.map((url) => [url, 0]));
    const counts = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const f of findings) {
        counts[f.severity] += 1;
        if (lost.has(f.url)) lost.set(f.url, lost.get(f.url) + PENALTY[f.severity]);
    }
    if (!lost.size) return { score: null, counts };
    const total = [...lost.values()].reduce((sum, points) => sum + Math.max(0, 100 - points), 0);
    return { score: Math.round(total / lost.size), counts };
}

module.exports = { score, PENALTY };
