'use strict';
/** What a client sees: only the websites the agency chose, and their reports. */
const { query } = require('../db');
const { notFound } = require('../utils/errors');

const sites = async (userId) => (await query(
    `SELECT s.id, s.name, s.url,
            (SELECT a.score FROM audits a WHERE a.site_id = s.id AND a.status = 'done' ORDER BY a.finished_at DESC LIMIT 1) AS score,
            (SELECT a.finished_at FROM audits a WHERE a.site_id = s.id AND a.status = 'done' ORDER BY a.finished_at DESC LIMIT 1) AS "auditedAt"
     FROM member_sites ms JOIN sites s ON s.id = ms.site_id WHERE ms.user_id = $1 ORDER BY lower(s.name)`, [userId],
)).rows;

/** Says not found for a website the client was not given, as for one that does not exist. */
async function assigned(userId, siteId) {
    const { rowCount } = await query('SELECT 1 FROM member_sites WHERE user_id = $1 AND site_id = $2', [userId, siteId]);
    if (!rowCount) throw notFound('Site');
}

module.exports = { sites, assigned };
