'use strict';
// Google Trends for YouTube, bought from DataForSEO. The figures are RELATIVE interest (0 to 100, 100 = the busiest week of the
// busiest keyword in the same request). They are not search volume and are never shown as if they were.
// Every call costs money (about one cent), so callers must read a saved copy first, and this file never retries.
const { AppError } = require('../utils/errors');
const LOCATIONS = require('../data/trendLocations.json');

// The login and password come from the central vault (admin.baalvion.com, website "research", category "research",
// provider "dataforseo") when it has them, otherwise from the server's settings. The vault is read in the background,
// so a rotated key is picked up within a minute and a vault outage never breaks this: the last good value stays.
const VAULT_REFRESH_MS = Number(process.env.CMS_VAULT_TTL_MS || 60_000);
let fromVault = null;
const vaultConfigured = () => Boolean((process.env.CMS_INTERNAL_URL || process.env.CMS_BASE_URL) && process.env.INTERNAL_SERVICE_SECRET);

/** @returns {Promise<'vault'|'settings'>} where the credentials now come from */
const refreshFromVault = async (fetcher = fetch) => {
    if (!vaultConfigured()) return 'settings';
    const base = (process.env.CMS_INTERNAL_URL || process.env.CMS_BASE_URL).replace(/\/+$/, '');
    const slug = process.env.PAYMENT_SITE_SLUG || 'research';
    try {
        const res = await fetcher(`${base}/api/v1/internal/integrations/${encodeURIComponent(slug)}?category=research&provider=dataforseo`, {
            headers: { 'x-internal-secret': process.env.INTERNAL_SERVICE_SECRET, 'x-internal-service': 'brand-connector-service' }, signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return fromVault ? 'vault' : 'settings';
        const list = (await res.json().catch(() => ({}))).data;
        const e = Array.isArray(list) && list.find((x) => String(x.provider).toLowerCase() === 'dataforseo' && x.category === 'research' && x.enabled && x.status === 'configured');
        fromVault = e && e.secrets && e.secrets.login && e.secrets.password ? { login: String(e.secrets.login), password: String(e.secrets.password), base: e.config && e.config.apiBase ? String(e.config.apiBase) : null } : null;
    } catch { /* vault down: keep what we had */ }
    return fromVault ? 'vault' : 'settings';
};
if (vaultConfigured() && process.env.NODE_ENV !== 'test') {
    refreshFromVault();
    setInterval(refreshFromVault, VAULT_REFRESH_MS).unref();
}
const keySource = () => (fromVault ? 'vault' : 'settings');
const __resetVault = () => { fromVault = null; };

const config = () => ({
    login: fromVault?.login || process.env.DATAFORSEO_LOGIN || '',
    password: fromVault?.password || process.env.DATAFORSEO_PASSWORD || '',
    base: fromVault?.base || process.env.DATAFORSEO_API_BASE || 'https://api.dataforseo.com',
});
const enabled = () => { const c = config(); return Boolean(c.login && c.password); };

const MAX_KEYWORDS = 5;
const normalise = (k) => String(k).toLowerCase().replace(/\s+/g, ' ').trim();
/** The same set of keywords in any order is one saved answer. */
const cacheKey = (keywords) => [...new Set(keywords.map(normalise))].sort().join('|');
const locationFor = (region) => LOCATIONS[String(region).toUpperCase()] ?? null;

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/**
 * Rising, declining or steady, from the weekly points of one keyword. Compares the latest 8 full weeks with the 8 before them.
 * Says "unclear" rather than guess when there are too few weeks or almost no interest. A week still in progress is left out.
 */
const direction = (points, now = Date.now()) => {
    const full = points.filter((p) => p.to && Date.parse(`${p.to}T23:59:59Z`) <= now);
    const have = full.filter((p) => p.value !== null);
    if (have.length < 20) return { trend: 'unclear', note: 'Too few weeks with data to call a direction.' };
    const recent = full.slice(-8).filter((p) => p.value !== null).map((p) => p.value);
    const before = full.slice(-16, -8).filter((p) => p.value !== null).map((p) => p.value);
    if (recent.length < 5 || before.length < 5) return { trend: 'unclear', note: 'Too many weeks missing recently to call a direction.' };
    const a = mean(recent); const b = mean(before);
    if (Math.max(a, b) < 5) return { trend: 'unclear', note: 'Interest is too low to read a direction.' };
    const change = Math.round(((a - b) / Math.max(b, 5)) * 100);
    const trend = change >= 25 && a - b >= 5 ? 'rising' : change <= -25 && b - a >= 5 ? 'declining' : 'steady';
    return { trend, change_percent: change, note: `The last 8 full weeks average ${Math.round(a)} against ${Math.round(b)} for the 8 before.` };
};

/** One request's answer, turned into one series per keyword. */
const parse = (body, keywords, now = Date.now()) => {
    if (body?.status_code !== 20000) throw new AppError('BAD_GATEWAY', 'The trends provider did not accept the request. Nothing was charged to you.', 502);
    const task = body.tasks?.[0];
    if (task?.status_code !== 20000) throw new AppError('BAD_GATEWAY', 'The trends provider could not answer that. Nothing was charged to you.', 502);
    const graph = (task.result?.[0]?.items ?? []).find((i) => i.type === 'google_trends_graph');
    if (!graph || !Array.isArray(graph.data) || graph.data.length === 0) throw new AppError('BAD_GATEWAY', 'No trend data came back for that. Nothing was charged to you.', 502);
    const series = keywords.map((keyword, i) => {
        const points = graph.data.map((d) => ({ from: d.date_from, to: d.date_to, value: d.missing_data || d.values?.[i] === null || d.values?.[i] === undefined ? null : Number(d.values[i]) }));
        const known = points.filter((p) => p.value !== null);
        return { keyword, points, weeks_with_data: known.length, peak: known.length ? Math.max(...known.map((p) => p.value)) : 0, ...direction(points, now) };
    });
    return { series, cost_usd: typeof body.cost === 'number' ? body.cost : null };
};

/** One paid request. Never retried: a failure is reported and the caller decides. */
const fetchTrends = async ({ keywords, region, language = 'en', fetchImpl = fetch, now = Date.now() }) => {
    if (!enabled()) throw new AppError('UNAVAILABLE', 'Trend data is not connected yet', 503);
    const location = locationFor(region);
    if (!location) throw new AppError('VALIDATION_ERROR', 'Trend data is not available for that country.', 400);
    if (!keywords.length || keywords.length > MAX_KEYWORDS) throw new AppError('VALIDATION_ERROR', `Ask for 1 to ${MAX_KEYWORDS} keywords.`, 400);
    const c = config();
    let res;
    try {
        res = await fetchImpl(`${c.base}/v3/keywords_data/google_trends/explore/live`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from(`${c.login}:${c.password}`).toString('base64')}` },
            body: JSON.stringify([{ keywords, location_code: location, language_code: language, type: 'youtube', time_range: 'past_12_months' }]),
            signal: AbortSignal.timeout(25_000),
        });
    } catch {
        throw new AppError('BAD_GATEWAY', 'The trends provider did not answer in time. Please try again later.', 502);
    }
    if (!res.ok) throw new AppError('BAD_GATEWAY', 'The trends provider is not available right now. Please try again later.', 502);
    return parse(await res.json(), keywords, now);
};

module.exports = { enabled, config, refreshFromVault, keySource, __resetVault, MAX_KEYWORDS, normalise, cacheKey, locationFor, direction, parse, fetchTrends };
