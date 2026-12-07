'use strict';
const { query } = require('../db');
const sites = require('./sites');

async function site(siteId) {
    const found = await sites.get(siteId);
    const history = (await query(
        `SELECT * FROM (SELECT finished_at AS "finishedAt", score, counts, pages_checked AS "pagesChecked",
                found, resolved, complete FROM audits WHERE site_id = $1 AND status = 'done'
         ORDER BY finished_at DESC LIMIT 20) h ORDER BY "finishedAt"`, [siteId],
    )).rows;
    const groups = (await query(
        `SELECT check_id AS "checkId", severity, min(message) AS message, count(*)::int AS count
         FROM issues WHERE site_id = $1 AND status = 'open' GROUP BY check_id, severity
         ORDER BY array_position(ARRAY['critical','high','medium','low'], severity), count(*) DESC`, [siteId],
    )).rows;
    const snapshot = (await query("SELECT data FROM snapshots WHERE site_id = $1 AND kind = 'pages'", [siteId])).rows[0];
    return { site: found, history, groups, pages: snapshot?.data || null };
}

module.exports = { site };
