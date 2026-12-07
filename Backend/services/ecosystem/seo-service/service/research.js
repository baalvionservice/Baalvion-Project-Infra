'use strict';
const { query, transaction } = require('../db');
const config = require('../config/appConfig');
const sites = require('./sites');
const budget = require('./budget');
const { requireInternal } = require('./workspaces');
const dataforseo = require('../providers/dataforseo');
const bing = require('../providers/bing');
const advisor = require('../providers/advisor');
const { badRequest, notFound } = require('../utils/errors');

const MAX_KEYWORDS = 200;
const domainOf = (url) => new URL(url).hostname.replace(/^www\./, '');

const saveSnapshot = (siteId, kind, data) => query(
    `INSERT INTO snapshots (site_id, kind, data) VALUES ($1, $2, $3)
     ON CONFLICT (site_id, kind) DO UPDATE SET data = EXCLUDED.data, fetched_at = now()`,
    [siteId, kind, JSON.stringify(data)],
);

async function keywords(siteId) {
    await sites.get(siteId);
    return (await query(
        `SELECT k.keyword, k.search_volume AS "searchVolume", k.cpc, k.competition, k.volume_at AS "volumeAt",
                (SELECT json_agg(r ORDER BY r.day) FROM (SELECT to_char(day, 'YYYY-MM-DD') AS day, position, clicks, impressions
                    FROM keyword_ranks WHERE site_id = k.site_id AND keyword = k.keyword ORDER BY day DESC LIMIT 60) r) AS ranks
         FROM keywords k WHERE k.site_id = $1 ORDER BY k.keyword`, [siteId],
    )).rows;
}

/** Positions for followed keywords, read from the latest Search Console answer. */
async function recordRanks(siteId) {
    await query(
        `INSERT INTO keyword_ranks (site_id, keyword, position, clicks, impressions)
         SELECT k.site_id, k.keyword, (q ->> 'position')::real, (q ->> 'clicks')::int, (q ->> 'impressions')::int
         FROM keywords k JOIN snapshots s ON s.site_id = k.site_id AND s.kind = 'queries'
         CROSS JOIN LATERAL jsonb_array_elements(s.data) q
         WHERE k.site_id = $1 AND lower(q ->> 'key') = k.keyword
         ON CONFLICT (site_id, keyword, day) DO UPDATE SET position = EXCLUDED.position,
            clicks = EXCLUDED.clicks, impressions = EXCLUDED.impressions`, [siteId],
    );
}

async function addKeywords(siteId, list) {
    await sites.get(siteId);
    const clean = [...new Set(list.map((k) => k.toLowerCase().replace(/\s+/g, ' ').trim()).filter(Boolean))];
    await transaction(async (db) => {
        for (const keyword of clean) {
            await db.query('INSERT INTO keywords (site_id, keyword) VALUES ($1, $2) ON CONFLICT DO NOTHING', [siteId, keyword]);
        }
        const { rows } = await db.query('SELECT count(*)::int AS n FROM keywords WHERE site_id = $1', [siteId]);
        if (rows[0].n > MAX_KEYWORDS) throw badRequest(`A website can follow up to ${MAX_KEYWORDS} keywords.`);
    });
    await recordRanks(siteId);
    return keywords(siteId);
}

async function removeKeyword(siteId, keyword) {
    const { rowCount } = await query('DELETE FROM keywords WHERE site_id = $1 AND keyword = $2', [siteId, keyword]);
    if (!rowCount) throw notFound('Keyword');
    return keywords(siteId);
}

const requireData = () => {
    if (!dataforseo.connected()) throw new (require('../utils/errors').AppError)('PROVIDER_UNAVAILABLE', 'The keyword and backlink provider (DataForSEO) is not connected yet.', 503);
};

async function refreshVolumes(siteId, provider = dataforseo) {
    const list = (await keywords(siteId)).map((k) => k.keyword);
    if (!list.length) throw badRequest('Add keywords first.');
    if (provider === dataforseo) requireData();
    await budget.spend('dataforseo', config.dataforseo.dailyLimit);
    for (const v of await provider.volumes(list)) {
        await query(
            'UPDATE keywords SET search_volume = $3, cpc = $4, competition = $5, volume_at = now() WHERE site_id = $1 AND keyword = $2',
            [siteId, v.keyword, v.searchVolume, v.cpc, v.competition],
        );
    }
    return keywords(siteId);
}

async function refreshBacklinks(siteId, provider = dataforseo) {
    const domain = domainOf((await sites.get(siteId)).url);
    if (provider === dataforseo) requireData();
    await budget.spend('dataforseo', config.dataforseo.dailyLimit);
    const summary = await provider.backlinks(domain);
    await budget.spend('dataforseo', config.dataforseo.dailyLimit);
    await saveSnapshot(siteId, 'backlinks', { domain, summary, referring: await provider.referringDomains(domain) });
}

async function refreshCompetitors(siteId, provider = dataforseo) {
    const domain = domainOf((await sites.get(siteId)).url);
    if (provider === dataforseo) requireData();
    await budget.spend('dataforseo', config.dataforseo.dailyLimit);
    await saveSnapshot(siteId, 'competitors', { domain, items: await provider.competitors(domain) });
}

async function syncBing(siteId, provider = bing) {
    requireInternal();
    const site = await sites.get(siteId);
    await saveSnapshot(siteId, 'bingQueries', await provider.queryStats(site.url));
}

async function advice(siteId, checkId, { api } = {}) {
    const site = await sites.get(siteId);
    const { rows } = await query(
        `SELECT i.severity, i.message, i.url, i.evidence, p.title FROM issues i
         LEFT JOIN LATERAL (SELECT item ->> 'title' AS title FROM snapshots s CROSS JOIN LATERAL jsonb_array_elements(s.data -> 'items') item
             WHERE s.site_id = i.site_id AND s.kind = 'pages' AND item ->> 'url' = i.url LIMIT 1) p ON true
         WHERE i.site_id = $1 AND i.check_id = $2 AND i.status = 'open' ORDER BY i.url LIMIT 8`, [siteId, checkId],
    );
    if (!rows.length) throw notFound('Open issue');
    if (!api && !advisor.connected()) await advisor.advise({});
    await budget.spend('claude', config.ai.dailyLimit);
    const answer = await advisor.advise({
        website: site.url, finding: checkId, severity: rows[0].severity, explanation: rows[0].message,
        pages: rows.map(({ url, title, evidence }) => ({ url, title, evidence })),
    }, { api });
    await saveSnapshot(siteId, `advice:${checkId}`, answer);
    return answer;
}

async function read(siteId) {
    await sites.get(siteId);
    const { rows } = await query(
        `SELECT kind, data, fetched_at AS "fetchedAt" FROM snapshots
         WHERE site_id = $1 AND (kind IN ('backlinks', 'competitors', 'bingQueries') OR kind LIKE 'advice:%')`, [siteId],
    );
    return Object.fromEntries(rows.map((r) => [r.kind, { data: r.data, fetchedAt: r.fetchedAt }]));
}

async function connections() {
    requireInternal();
    return {
        dataforseo: dataforseo.connected(), bing: bing.connected(), claude: advisor.connected(),
        limits: { dataforseo: config.dataforseo.dailyLimit, claude: config.ai.dailyLimit }, usedToday: await budget.today(),
    };
}

module.exports = { keywords, addKeywords, removeKeyword, recordRanks, refreshVolumes, refreshBacklinks, refreshCompetitors, syncBing, advice, read, connections };
