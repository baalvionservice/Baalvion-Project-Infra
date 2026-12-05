'use strict';
/** Keyword volumes, backlinks and competitors from DataForSEO. Every call here is billed by them. */
const config = require('../config/appConfig');
const { AppError } = require('../utils/errors');

const BASE = 'https://api.dataforseo.com/v3';
const unavailable = (message) => new AppError('PROVIDER_UNAVAILABLE', message, 503);
const connected = () => Boolean(config.dataforseo.login && config.dataforseo.password);

async function call(path, task, fetcher = fetch) {
    if (!connected()) throw unavailable('The keyword and backlink provider (DataForSEO) is not connected yet.');
    let response;
    try {
        response = await fetcher(`${BASE}/${path}`, {
            method: 'POST',
            headers: {
                Authorization: `Basic ${Buffer.from(`${config.dataforseo.login}:${config.dataforseo.password}`).toString('base64')}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify([task]),
            signal: AbortSignal.timeout(60_000),
        });
    } catch {
        throw unavailable('DataForSEO did not answer. Try again shortly.');
    }
    if (response.status === 401) throw unavailable('DataForSEO refused the login. Check the credentials.');
    const body = await response.json().catch(() => ({}));
    const done = body.tasks?.[0];
    if (!response.ok || body.status_code !== 20000 || done?.status_code !== 20000) {
        throw unavailable(`DataForSEO could not do this: ${String(done?.status_message || body.status_message || response.status).slice(0, 200)}`);
    }
    return done.result || [];
}

const where = () => ({ location_code: config.dataforseo.locationCode, language_code: config.dataforseo.languageCode });

async function volumes(keywords, { fetcher } = {}) {
    const result = await call('keywords_data/google_ads/search_volume/live', { keywords, ...where() }, fetcher);
    return result.map((r) => ({ keyword: r.keyword, searchVolume: r.search_volume ?? null, cpc: r.cpc ?? null, competition: r.competition ?? null }));
}

async function backlinks(domain, { fetcher } = {}) {
    const summary = (await call('backlinks/summary/live', { target: domain }, fetcher))[0] || {};
    return {
        backlinks: summary.backlinks ?? 0,
        referringDomains: summary.referring_domains ?? 0,
        brokenBacklinks: summary.broken_backlinks ?? 0,
        rank: summary.rank ?? null,
    };
}

async function referringDomains(domain, { fetcher } = {}) {
    const result = await call('backlinks/referring_domains/live', { target: domain, limit: 100, order_by: ['rank,desc'] }, fetcher);
    return (result[0]?.items || []).map((i) => ({ domain: i.domain, rank: i.rank ?? null, backlinks: i.backlinks ?? 0, firstSeen: i.first_seen?.slice(0, 10) ?? null }));
}

async function competitors(domain, { fetcher } = {}) {
    const result = await call('dataforseo_labs/google/competitors_domain/live', { target: domain, limit: 30, exclude_top_domains: true, ...where() }, fetcher);
    return (result[0]?.items || []).filter((i) => i.domain !== domain).map((i) => ({
        domain: i.domain,
        sharedKeywords: i.intersections ?? 0,
        averagePosition: i.avg_position ?? null,
        keywords: i.full_domain_metrics?.organic?.count ?? null,
        estimatedVisits: i.full_domain_metrics?.organic?.etv == null ? null : Math.round(i.full_domain_metrics.organic.etv),
    }));
}

module.exports = { connected, volumes, backlinks, referringDomains, competitors };
