'use strict';
const dns = require('node:dns/promises');
const { query, transaction, currentWorkspace } = require('../db');
const { badRequest, conflict, notFound } = require('../utils/errors');

const COLUMNS = `s.id, s.name, s.url, s.gsc_property AS "gscProperty", s.ga4_property_id AS "ga4PropertyId",
    s.max_pages AS "maxPages", s.audit_every_days AS "auditEveryDays",
    s.verified_at IS NOT NULL AS verified, s.verify_token AS "verifyToken"`;
const FIELDS = { name: 'name', gscProperty: 'gsc_property', ga4PropertyId: 'ga4_property_id', maxPages: 'max_pages', auditEveryDays: 'audit_every_days' };

const SUMMARY = `SELECT ${COLUMNS},
    (SELECT json_object_agg(severity, n) FROM (SELECT severity, count(*)::int AS n FROM issues
        WHERE site_id = s.id AND status = 'open' GROUP BY severity) c) AS "openIssues",
    (SELECT row_to_json(a) FROM (SELECT status, error, finished_at AS "finishedAt" FROM audits
        WHERE site_id = s.id ORDER BY created_at DESC LIMIT 1) a) AS "lastAudit",
    (SELECT row_to_json(a) FROM (SELECT pages_checked AS "pagesChecked", clean_pages AS "cleanPages", complete,
        score, finished_at AS "finishedAt" FROM audits WHERE site_id = s.id AND status = 'done'
        ORDER BY finished_at DESC LIMIT 1) a) AS "result"
    FROM sites s`;

const list = async () => (await query(`${SUMMARY} ORDER BY lower(s.name)`)).rows;

async function get(id) {
    const { rows } = await query(`${SUMMARY} WHERE s.id = $1`, [id]);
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

const limits = async (db) => (await db.query('SELECT max_sites, max_pages FROM workspaces WHERE id = $1', [currentWorkspace().id])).rows[0];

const checkPages = (wanted, max) => {
    if (wanted > max) throw badRequest(`Your plan checks up to ${max} pages per audit.`);
};

async function create(input) {
    const url = normaliseUrl(input.url);
    const { id, internal } = currentWorkspace();
    const created = await transaction(async (db) => {
        // Two requests at once must not both take the last free place.
        await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`sites:${id}`]);
        const limit = await limits(db);
        const { rows: [count] } = await db.query('SELECT count(*)::int AS n FROM sites');
        if (count.n >= limit.max_sites) throw conflict(`Your plan includes ${limit.max_sites} websites.`);
        if (input.maxPages) checkPages(input.maxPages, limit.max_pages);
        const { rows } = await db.query(
            `INSERT INTO sites (name, url, gsc_property, ga4_property_id, max_pages, audit_every_days, verified_at)
             VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $7::boolean THEN now() END)
             ON CONFLICT (workspace_id, url) DO NOTHING RETURNING id`,
            [input.name, url, input.gscProperty || null, input.ga4PropertyId || null,
                input.maxPages ?? Math.min(50, limit.max_pages), input.auditEveryDays ?? 7, internal],
        );
        if (!rows[0]) throw conflict('That website is already in the list.');
        return rows[0];
    });
    return get(created.id);
}

async function update(id, changes) {
    if (changes.maxPages) checkPages(changes.maxPages, (await limits({ query })).max_pages);
    const keys = Object.keys(changes).filter((k) => Object.hasOwn(FIELDS, k));
    const sets = keys.map((k, i) => `${FIELDS[k]} = $${i + 2}`).join(', ');
    const { rowCount } = await query(`UPDATE sites SET ${sets} WHERE id = $1`, [id, ...keys.map((k) => changes[k] === '' ? null : changes[k])]);
    if (!rowCount) throw notFound('Site');
    return get(id);
}

const recordFor = (site) => `rankdesk-verify=${site.verifyToken}`;

/** The owner adds a DNS TXT record, which only someone who controls the domain can do. */
async function verify(id, resolveTxt = dns.resolveTxt) {
    const site = await get(id);
    if (site.verified) return site;
    const host = new URL(site.url).hostname;
    // A record on the bare domain also covers its www address.
    const names = host.startsWith('www.') ? [host, host.slice(4)] : [host];
    for (const name of names) {
        const records = await resolveTxt(name).catch(() => []);
        if (records.some((parts) => parts.join('').trim() === recordFor(site))) {
            await query('UPDATE sites SET verified_at = now() WHERE id = $1', [id]);
            return get(id);
        }
    }
    throw badRequest(`The record was not found yet. Add a TXT record "${recordFor(site)}" on ${names[names.length - 1]}. DNS changes can take some hours.`);
}

async function remove(id) {
    const { rowCount } = await query('DELETE FROM sites WHERE id = $1', [id]);
    if (!rowCount) throw notFound('Site');
    return { removed: true };
}

module.exports = { list, get, create, update, verify, remove, normaliseUrl };
