'use strict';
const { accessToken, unavailable } = require('./auth');
const config = require('../config/appConfig');

async function call(url, body, { fetcher = fetch, token, timeout = 30_000 } = {}) {
    let response;
    try {
        response = await fetcher(url, {
            method: body ? 'POST' : 'GET',
            headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(timeout),
        });
    } catch {
        throw unavailable('Google did not answer. Try again shortly.');
    }
    const payload = await response.json().catch(() => ({}));
    if (response.ok) return payload;
    if (response.status === 403) throw unavailable('Google refused access. Add the service account email as a user of this property, and enable the API.');
    if (response.status === 404) throw unavailable('Google does not know this property. Check what is entered for the site.');
    if (response.status === 429) throw unavailable('Google’s daily or minute limit was reached. Try again later.');
    throw unavailable(`Google answered with an error (${response.status}).`);
}

const day = (offset) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);

async function searchConsole(property, { fetcher } = {}) {
    const token = await accessToken(fetcher);
    const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`;
    const query = async (dimension, days, rowLimit) => ((await call(url,
        { startDate: day(days), endDate: day(1), dimensions: [dimension], rowLimit }, { fetcher, token })).rows || [])
        .map((r) => ({ key: r.keys[0], clicks: Math.round(r.clicks), impressions: Math.round(r.impressions), ctr: r.ctr, position: r.position }));
    const [daily, queries, pages] = [await query('date', 90, 100), await query('query', 28, 1000), await query('page', 28, 500)];
    return { daily, queries, pages };
}

async function analytics(propertyId, { fetcher } = {}) {
    const token = await accessToken(fetcher);
    const url = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`;
    const report = async (dimension, metrics, days, limit) => ((await call(url, {
        dateRanges: [{ startDate: day(days), endDate: day(1) }],
        dimensions: [{ name: dimension }],
        metrics: metrics.map((name) => ({ name })),
        limit,
    }, { fetcher, token })).rows || []).map((r) => ({ key: r.dimensionValues[0].value, values: r.metricValues.map((m) => Number(m.value)) }));
    const daily = (await report('date', ['sessions', 'totalUsers', 'screenPageViews'], 90, 100))
        .map((r) => ({ day: r.key.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'), sessions: r.values[0], users: r.values[1], views: r.values[2] }));
    const channels = (await report('sessionDefaultChannelGroup', ['sessions'], 28, 20)).map((r) => ({ key: r.key, sessions: r.values[0] }));
    const pages = (await report('pagePath', ['screenPageViews'], 28, 50)).map((r) => ({ key: r.key, views: r.values[0] }));
    return { daily, channels: channels.sort((a, b) => b.sessions - a.sessions), pages: pages.sort((a, b) => b.views - a.views) };
}

async function pageSpeed(pageUrl, strategy, { fetcher } = {}) {
    const params = new URLSearchParams({ url: pageUrl, strategy });
    for (const category of ['performance', 'accessibility', 'best-practices', 'seo']) params.append('category', category);
    if (config.google.pageSpeedKey) params.set('key', config.google.pageSpeedKey);
    const result = await call(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, null, { fetcher, timeout: 90_000 });
    const lighthouse = result.lighthouseResult || {};
    const score = (name) => {
        const value = lighthouse.categories?.[name]?.score;
        return typeof value === 'number' ? Math.round(value * 100) : null;
    };
    const shown = (name) => lighthouse.audits?.[name]?.displayValue || null;
    return {
        url: pageUrl, strategy,
        scores: { performance: score('performance'), accessibility: score('accessibility'), bestPractices: score('best-practices'), seo: score('seo') },
        lab: { lcp: shown('largest-contentful-paint'), cls: shown('cumulative-layout-shift'), tbt: shown('total-blocking-time') },
        // Present only when Google has enough real visitors to report.
        field: result.loadingExperience?.metrics ? result.loadingExperience.overall_category || null : null,
    };
}

module.exports = { searchConsole, analytics, pageSpeed };
