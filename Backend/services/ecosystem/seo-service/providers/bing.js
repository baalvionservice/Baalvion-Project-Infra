'use strict';
const config = require('../config/appConfig');
const { AppError } = require('../utils/errors');

const unavailable = (message) => new AppError('PROVIDER_UNAVAILABLE', message, 503);
const connected = () => Boolean(config.bingKey);

/** Search queries as Bing Webmaster Tools reports them. Bing refreshes these weekly. */
async function queryStats(siteUrl, { fetcher = fetch } = {}) {
    if (!connected()) throw unavailable('Bing Webmaster Tools is not connected yet.');
    const params = new URLSearchParams({ siteUrl, apikey: config.bingKey });
    let response;
    try {
        response = await fetcher(`https://ssl.bing.com/webmaster/api.svc/json/GetQueryStats?${params}`, { signal: AbortSignal.timeout(30_000) });
    } catch {
        // The address holds the key, so the underlying error is not passed on.
        throw unavailable('Bing did not answer. Try again shortly.');
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !Array.isArray(body.d)) throw unavailable('Bing refused the request. Check the key, and that this site is verified in Bing Webmaster Tools.');
    // One row per query per week: add them up.
    const queries = new Map();
    for (const row of body.d) {
        const q = queries.get(row.Query) || { key: row.Query, clicks: 0, impressions: 0, weighted: 0 };
        q.clicks += row.Clicks;
        q.impressions += row.Impressions;
        q.weighted += row.AvgImpressionPosition * row.Impressions;
        queries.set(row.Query, q);
    }
    return [...queries.values()]
        .map(({ weighted, ...q }) => ({ ...q, position: q.impressions ? weighted / q.impressions : 0 }))
        .sort((a, b) => b.impressions - a.impressions).slice(0, 500);
}

module.exports = { connected, queryStats };
