'use strict';
/** One website's latest audit, laid out for handing to a client. */
const { query, currentWorkspace } = require('../db');
const sites = require('./sites');
const { conflict } = require('../utils/errors');

const ORDER = "array_position(ARRAY['critical','high','medium','low'], severity)";

async function client(siteId) {
    const site = await sites.get(siteId);
    const audits = (await query(
        `SELECT id, score, counts, pages_checked AS "pagesChecked", complete, finished_at AS "finishedAt"
         FROM audits WHERE site_id = $1 AND status = 'done' ORDER BY finished_at DESC LIMIT 12`, [siteId],
    )).rows;
    if (!audits.length) throw conflict('Run an audit first. There is nothing to report yet.');
    const [latest, previous] = audits;
    const open = (await query(
        `SELECT check_id AS "checkId", severity, min(message) AS message, count(*)::int AS count,
                (array_agg(url ORDER BY url))[1:5] AS examples
         FROM issues WHERE site_id = $1 AND status = 'open' GROUP BY check_id, severity ORDER BY ${ORDER}, count(*) DESC`, [siteId],
    )).rows;
    // Fixed means the latest audit looked again and no longer found it.
    const fixed = (await query(
        `SELECT check_id AS "checkId", severity, count(*)::int AS count FROM issues
         WHERE site_id = $1 AND status = 'fixed' AND fixed_audit_id = $2
         GROUP BY check_id, severity ORDER BY ${ORDER}`, [siteId, latest.id],
    )).rows;
    const brand = (await query('SELECT COALESCE(brand_name, name) AS name, brand_color AS color FROM workspaces WHERE id = $1', [currentWorkspace().id])).rows[0];
    return {
        brand, site: { name: site.name, url: site.url }, latest, previous: previous || null, open, fixed,
        history: audits.map(({ finishedAt, score }) => ({ finishedAt, score })).reverse(),
    };
}

module.exports = { client };
