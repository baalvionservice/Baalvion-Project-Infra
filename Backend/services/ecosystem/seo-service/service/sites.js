'use strict';
const { pool } = require('../db');
const { badRequest, conflict, notFound } = require('../utils/errors');

const COLUMNS = `s.id, s.name, s.url, s.gsc_property AS "gscProperty", s.ga4_property_id AS "ga4PropertyId",
    s.max_pages AS "maxPages", s.audit_every_days AS "auditEveryDays"`;
const FIELDS = { name: 'name', gscProperty: 'gsc_property', ga4PropertyId: 'ga4_property_id', maxPages: 'max_pages', auditEveryDays: 'audit_every_days' };

const SUMMARY = `SELECT ${COLUMNS},
    (SELECT json_object_agg(severity, n) FROM (SELECT severity, count(*)::int AS n FROM issues
        WHERE site_id = s.id AND status = 'open' GROUP BY severity) c) AS "openIssues",
    (SELECT row_to_json(a) FROM (SELECT status, error, finished_at AS "finishedAt" FROM audits
        WHERE site_id = s.id ORDER BY created_at DESC LIMIT 1) a) AS "lastAudit",
    (SELECT row_to_json(a) FROM (SELECT pages_checked AS "pagesChecked", clean_pages AS "cleanPages", complete,
        finished_at AS "finishedAt" FROM audits WHERE site_id = s.id AND status = 'done'
        ORDER BY finished_at DESC LIMIT 1) a) AS "result"
    FROM sites s`;

const list = async () => (await pool.query(`${SUMMARY} ORDER BY lower(s.name)`)).rows;

async function get(id) {
    const { rows } = await pool.query(`${SUMMARY} WHERE s.id = $1`, [id]);
    if (!rows[0]) throw notFound('Site');
    return rows[0];
}

/** Public web addresses only. The engine checks the resolved IP again on every request. */
function normaliseUrl(value) {
    let url;
    try {
        url = new URL(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`);
    } catch {
        throw badRequest('That is not a web address.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port
        || !url.hostname.includes('.') || /^[\d.]+$/.test(url.hostname) || url.hostname.startsWith('[')) {
        throw badRequest('Use a public website address such as https://example.com.');
    }
    return `${url.protocol}//${url.hostname.toLowerCase()}/`;
}

async function create(input) {
    const url = normaliseUrl(input.url);
    const { rows } = await pool.query(
        `INSERT INTO sites (name, url, gsc_property, ga4_property_id, max_pages, audit_every_days)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (url) DO NOTHING RETURNING id`,
        [input.name, url, input.gscProperty || null, input.ga4PropertyId || null, input.maxPages ?? 50, input.auditEveryDays ?? 7],
    );
    if (!rows[0]) throw conflict('That website is already in the list.');
    return get(rows[0].id);
}

async function update(id, changes) {
    const keys = Object.keys(changes).filter((k) => Object.hasOwn(FIELDS, k));
    const sets = keys.map((k, i) => `${FIELDS[k]} = $${i + 2}`).join(', ');
    const { rowCount } = await pool.query(`UPDATE sites SET ${sets} WHERE id = $1`, [id, ...keys.map((k) => changes[k] === '' ? null : changes[k])]);
    if (!rowCount) throw notFound('Site');
    return get(id);
}

async function remove(id) {
    const { rowCount } = await pool.query('DELETE FROM sites WHERE id = $1', [id]);
    if (!rowCount) throw notFound('Site');
    return { removed: true };
}

module.exports = { list, get, create, update, remove, normaliseUrl };
