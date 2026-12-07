'use strict';
const { query, transaction } = require('../db');
const sites = require('./sites');
const google = require('../google/api');
const research = require('./research');
const { requireInternal } = require('./workspaces');
const { badRequest, conflict } = require('../utils/errors');

const snapshot = (db, siteId, kind, data) => db.query(
    `INSERT INTO snapshots (site_id, kind, data) VALUES ($1, $2, $3)
     ON CONFLICT (site_id, kind) DO UPDATE SET data = EXCLUDED.data, fetched_at = now()`,
    [siteId, kind, JSON.stringify(data)],
);

async function syncSearch(siteId, api = google) {
    requireInternal();
    const site = await sites.get(siteId);
    if (!site.gscProperty) throw badRequest('Add the Search Console property to this site first.');
    const result = await api.searchConsole(site.gscProperty);
    await transaction(async (db) => {
        await db.query('DELETE FROM search_daily WHERE site_id = $1', [siteId]);
        for (const d of result.daily) {
            await db.query('INSERT INTO search_daily (site_id, day, clicks, impressions, position) VALUES ($1, $2, $3, $4, $5)',
                [siteId, d.key, d.clicks, d.impressions, d.position]);
        }
        await snapshot(db, siteId, 'queries', result.queries);
        await snapshot(db, siteId, 'searchPages', result.pages);
    });
    await research.recordRanks(siteId);
}

async function syncTraffic(siteId, api = google) {
    requireInternal();
    const site = await sites.get(siteId);
    if (!site.ga4PropertyId) throw badRequest('Add the Analytics property ID to this site first.');
    const result = await api.analytics(site.ga4PropertyId);
    await transaction(async (db) => {
        await db.query('DELETE FROM traffic_daily WHERE site_id = $1', [siteId]);
        for (const d of result.daily) {
            await db.query('INSERT INTO traffic_daily (site_id, day, sessions, users, views) VALUES ($1, $2, $3, $4, $5)',
                [siteId, d.day, d.sessions, d.users, d.views]);
        }
        await snapshot(db, siteId, 'channels', result.channels);
        await snapshot(db, siteId, 'trafficPages', result.pages);
    });
}

async function syncSpeed(siteId, strategy, api = google) {
    const site = await sites.get(siteId);
    // The speed test runs on the company's quota, so only for websites shown to be the customer's.
    if (!site.verified) throw conflict('Confirm that this website is yours before testing its speed.');
    const result = await api.pageSpeed(site.url, strategy);
    await snapshot({ query }, siteId, `speed:${strategy}`, result);
}

async function read(siteId) {
    await sites.get(siteId);
    const search = (await query(`SELECT to_char(day, 'YYYY-MM-DD') AS day, clicks, impressions, position FROM search_daily WHERE site_id = $1 ORDER BY day`, [siteId])).rows;
    const traffic = (await query(`SELECT to_char(day, 'YYYY-MM-DD') AS day, sessions, users, views FROM traffic_daily WHERE site_id = $1 ORDER BY day`, [siteId])).rows;
    const { rows } = await query('SELECT kind, data, fetched_at AS "fetchedAt" FROM snapshots WHERE site_id = $1', [siteId]);
    return { search, traffic, snapshots: Object.fromEntries(rows.map((r) => [r.kind, { data: r.data, fetchedAt: r.fetchedAt }])) };
}

module.exports = { syncSearch, syncTraffic, syncSpeed, read };
