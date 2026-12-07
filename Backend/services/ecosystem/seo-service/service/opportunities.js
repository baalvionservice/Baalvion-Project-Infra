'use strict';
/**
 * Where a website's search results could be better, from its own Search Console numbers. The
 * estimates compare a query with how the same site does elsewhere. They are not forecasts, and no
 * outside data is used.
 */
const { query } = require('../db');
const sites = require('./sites');

const MIN_IMPRESSIONS = 50;
const MIN_FOR_CURVE = 200;
const LIST = 25;
// English words only. Queries in other languages are grouped but their intent is left unclear.
const FILLER = new Set('a an and are as at be by can do does for from how i in is it my of on or the to what when where which who why with your'.split(' '));
const INTENT = [
    ['transactional', /\b(buy|price|prices|pricing|cost|cheap|cheapest|discount|order|hire|quote|book|coupon|for sale|near me)\b/],
    ['commercial', /\b(best|top|review|reviews|vs|versus|compare|comparison|alternative|alternatives)\b/],
    ['informational', /\b(how|what|why|when|who|guide|tutorial|meaning|definition|examples?|tips|history|learn|explained)\b/],
];

const words = (text) => String(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
const meaningful = (text) => words(text).filter((w) => w.length > 2 && !FILLER.has(w));

function intentOf(text, brand = []) {
    const lower = String(text).toLowerCase();
    if (brand.some((b) => b.length > 2 && lower.includes(b))) return 'navigational';
    return INTENT.find(([, pattern]) => pattern.test(lower))?.[0] ?? 'unclear';
}

/** Queries that share a word go together, under the word most queries share. */
function group(rows) {
    const weight = new Map();
    for (const r of rows) {
        for (const w of new Set(meaningful(r.key))) {
            const seen = weight.get(w) || { n: 0, imp: 0 };
            seen.n += 1;
            seen.imp += r.impressions;
            weight.set(w, seen);
        }
    }
    const groups = new Map();
    for (const r of rows) {
        const best = [...new Set(meaningful(r.key))].filter((w) => weight.get(w).n >= 2)
            .sort((a, b) => weight.get(b).n - weight.get(a).n || weight.get(b).imp - weight.get(a).imp || a.localeCompare(b))[0] ?? null;
        const g = groups.get(best) || { topic: best, queries: 0, clicks: 0, impressions: 0, positionWeight: 0, examples: [] };
        g.queries += 1; g.clicks += r.clicks; g.impressions += r.impressions; g.positionWeight += r.position * r.impressions;
        if (g.examples.length < 4) g.examples.push(r.key);
        groups.set(best, g);
    }
    return [...groups.values()].map(({ positionWeight, ...g }) => ({ ...g, position: g.impressions ? Math.round((positionWeight / g.impressions) * 10) / 10 : null }))
        .sort((a, b) => (a.topic === null) - (b.topic === null) || b.impressions - a.impressions);
}

const BUCKETS = [[1, 3, 'top three'], [4, 5, '4 to 5'], [6, 10, '6 to 10'], [11, 20, '11 to 20']];
const bucketOf = (position) => BUCKETS.find(([lo, hi]) => position >= lo && position < hi + 1);

/** How often this site's own queries are clicked, by where they stand. */
function curve(rows) {
    return BUCKETS.map(([lo, hi, label]) => {
        const inside = rows.filter((r) => r.position >= lo && r.position < hi + 1);
        const impressions = inside.reduce((n, r) => n + r.impressions, 0);
        const clicks = inside.reduce((n, r) => n + r.clicks, 0);
        return { label, queries: inside.length, impressions, ctr: impressions >= MIN_FOR_CURVE ? clicks / impressions : null };
    });
}

function opportunities(rows, brand = []) {
    const own = curve(rows);
    const top = own[0].ctr;
    const confidence = (impressions) => (impressions >= 1000 ? 'higher' : impressions >= 300 ? 'medium' : 'low');
    const strike = rows.filter((r) => r.position >= 4 && r.position < 21 && r.impressions >= MIN_IMPRESSIONS)
        .map((r) => ({ ...r, extraClicks: top === null ? null : Math.round(r.impressions * Math.max(0, top - r.ctr)), confidence: confidence(r.impressions), intent: intentOf(r.key, brand) }))
        .sort((a, b) => (b.extraClicks ?? b.impressions / 100) - (a.extraClicks ?? a.impressions / 100)).slice(0, LIST);
    const lowCtr = rows.filter((r) => {
        const bucket = bucketOf(r.position);
        const typical = bucket ? own.find((o) => o.label === bucket[2])?.ctr : null;
        return typical !== null && typical !== undefined && r.position < 11 && r.impressions >= 100 && r.ctr < typical / 2;
    }).map((r) => ({ ...r, typical: own.find((o) => o.label === bucketOf(r.position)[2]).ctr, intent: intentOf(r.key, brand) }))
        .sort((a, b) => b.impressions - a.impressions).slice(0, LIST);
    return { curve: own, striking: strike, lowCtr };
}

async function forSite(siteId) {
    const site = await sites.get(siteId);
    const snap = (await query("SELECT data, fetched_at AS \"fetchedAt\" FROM snapshots WHERE site_id = $1 AND kind = 'queries'", [siteId])).rows[0];
    if (!snap) return { connected: false };
    const rows = snap.data.map((r) => ({ key: r.key, clicks: r.clicks, impressions: r.impressions, ctr: r.impressions ? r.clicks / r.impressions : 0, position: r.position }));
    const brand = [...new Set([...meaningful(site.name), ...words(new URL(site.url).hostname.replace(/^www\./, '').split('.')[0])])];
    const found = opportunities(rows, brand);
    const intents = {};
    for (const r of rows) {
        const i = intentOf(r.key, brand);
        intents[i] = (intents[i] || { queries: 0, clicks: 0, impressions: 0 });
        intents[i].queries += 1; intents[i].clicks += r.clicks; intents[i].impressions += r.impressions;
    }
    return { connected: true, fetchedAt: snap.fetchedAt, queries: rows.length, ...found, groups: group(rows).slice(0, LIST), intents };
}

module.exports = { forSite, opportunities, group, intentOf, curve };
