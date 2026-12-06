'use strict';
/**
 * Split an inclusive date range into windows that each hold at most `cap` results.
 *
 * Search APIs such as Companies House advanced search only page through the first 10,000 hits of
 * a query, so a large sector cannot be read in one search. `count(from, to)` returns the number of
 * hits for a window; any window over the cap is halved until it fits. A single day that is still
 * over the cap cannot be split further and is returned with `truncated: true` so the caller can
 * report it rather than silently lose rows.
 *
 * Dates are ISO `YYYY-MM-DD` strings and both ends are inclusive.
 */
const DAY = 86400000;
const toMs = (iso) => Date.parse(`${iso}T00:00:00Z`);
const toIso = (ms) => new Date(ms).toISOString().slice(0, 10);

async function splitDateRange(from, to, count, cap = 10000) {
    const out = [];
    const walk = async (a, b, known) => {
        const hits = known ?? await count(a, b);
        if (hits === 0) return;
        if (hits <= cap) { out.push({ from: a, to: b, hits }); return; }
        const days = Math.round((toMs(b) - toMs(a)) / DAY);
        if (days <= 0) { out.push({ from: a, to: b, hits, truncated: true }); return; }
        const mid = toIso(toMs(a) + Math.floor(days / 2) * DAY);
        await walk(a, mid);
        await walk(toIso(toMs(mid) + DAY), b);
    };
    if (toMs(from) > toMs(to)) return out;
    await walk(from, to);
    return out;
}

module.exports = { splitDateRange };
