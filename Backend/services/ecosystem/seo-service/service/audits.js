'use strict';
const { pool, transaction } = require('../db');
const config = require('../config/appConfig');
const { runEngine } = require('./engine');
const { conflict, notFound } = require('../utils/errors');

const COLUMNS = `id, site_id AS "siteId", status, pages_checked AS "pagesChecked", clean_pages AS "cleanPages",
    complete, found, resolved, error, created_at AS "createdAt", finished_at AS "finishedAt"`;

async function request(siteId, userId) {
    const { rows } = await pool.query(
        `INSERT INTO audits (site_id, requested_by) SELECT id, $2 FROM sites WHERE id = $1
         ON CONFLICT (site_id) WHERE status IN ('queued', 'running') DO NOTHING RETURNING ${COLUMNS}`,
        [siteId, userId],
    );
    if (rows[0]) return rows[0];
    const site = await pool.query('SELECT 1 FROM sites WHERE id = $1', [siteId]);
    if (!site.rowCount) throw notFound('Site');
    throw conflict('An audit of this site is already waiting or running.');
}

const list = async (siteId) => (await pool.query(
    `SELECT ${COLUMNS} FROM audits WHERE site_id = $1 ORDER BY created_at DESC LIMIT 30`, [siteId],
)).rows;

/**
 * Stores a finished audit. An issue that was not found again counts as fixed only when this
 * run could have seen it: its page was checked, and for whole-site findings the crawl was complete.
 */
async function record(audit, result) {
    return transaction(async (db) => {
        const serious = new Set();
        for (const f of result.findings) {
            if (f.severity === 'critical' || f.severity === 'high') serious.add(f.url);
            // An ignored issue stays ignored; a fixed one that is back opens again.
            await db.query(
                `INSERT INTO issues (site_id, check_id, url, subject, severity, message, evidence, last_audit_id)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                 ON CONFLICT (site_id, check_id, url, subject) DO UPDATE SET
                    severity = EXCLUDED.severity, message = EXCLUDED.message, evidence = EXCLUDED.evidence,
                    last_seen_at = now(), last_audit_id = EXCLUDED.last_audit_id,
                    status = CASE WHEN issues.status = 'ignored' THEN 'ignored' ELSE 'open' END`,
                [audit.siteId, f.checkId, f.url, f.subject, f.severity, f.message, f.evidence, audit.id],
            );
        }
        const wholeSite = ['duplicate-title', 'duplicate-description', 'orphan-page'];
        const resolved = await db.query(
            `UPDATE issues SET status = 'fixed'
             WHERE site_id = $1 AND status = 'open' AND last_audit_id IS DISTINCT FROM $2
               AND url = ANY($3::text[]) AND ($4 OR check_id <> ALL($5::text[]))`,
            [audit.siteId, audit.id, result.checkedUrls, result.complete, wholeSite],
        );
        const clean = result.checkedUrls.filter((u) => !serious.has(u)).length;
        await db.query(
            `UPDATE audits SET status = 'done', finished_at = now(), pages_checked = $2, clean_pages = $3,
                    complete = $4, found = $5, resolved = $6 WHERE id = $1`,
            [audit.id, result.checkedUrls.length, clean, result.complete, result.findings.length, resolved.rowCount],
        );
    });
}

const fail = (id, message) => pool.query(
    `UPDATE audits SET status = 'failed', finished_at = now(), error = $2 WHERE id = $1`, [id, message.slice(0, 500)],
);

async function runNext({ engine = runEngine } = {}) {
    const { rows } = await pool.query(
        `UPDATE audits a SET status = 'running', started_at = now() FROM sites s
         WHERE s.id = a.site_id AND a.id = (SELECT id FROM audits WHERE status = 'queued'
             ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
         RETURNING a.id, a.site_id AS "siteId", s.url, s.max_pages AS "maxPages"`,
    );
    const audit = rows[0];
    if (!audit) return false;
    try {
        const result = await engine(audit.url, audit.maxPages);
        if (result.blockedReason) throw new Error(result.blockedReason);
        if (!result.checkedUrls.length) throw new Error('No page could be read. Check the address and that the site is up.');
        await record(audit, result);
    } catch (err) {
        await fail(audit.id, err.message || 'The audit failed.');
    }
    return true;
}

/** Queues sites whose scheduled audit is due, and releases runs lost to a restart. */
async function housekeeping() {
    await pool.query(
        `UPDATE audits SET status = 'failed', finished_at = now(), error = 'The server restarted during this audit.'
         WHERE status = 'running' AND started_at < now() - make_interval(secs => $1)`,
        [Math.ceil(config.engine.timeoutMs / 1000) + 60],
    );
    await pool.query(
        `INSERT INTO audits (site_id) SELECT s.id FROM sites s
         WHERE s.audit_every_days IS NOT NULL AND NOT EXISTS (
             SELECT 1 FROM audits a WHERE a.site_id = s.id AND a.created_at > now() - make_interval(days => s.audit_every_days))
         ON CONFLICT (site_id) WHERE status IN ('queued', 'running') DO NOTHING`,
    );
}

function startWorker() {
    let closed = false;
    let timer;
    let current = Promise.resolve();
    const tick = async () => {
        try {
            await housekeeping();
            await runNext();
        } catch (err) {
            console.error('[seo] worker error', err.code || err.name);
        }
        if (!closed) timer = setTimeout(() => { current = tick(); }, config.engine.pollMs);
    };
    current = tick();
    // A running audit can take minutes; shutdown does not wait for it, housekeeping releases it.
    return { close: async () => { closed = true; clearTimeout(timer); await Promise.race([current, new Promise((r) => setTimeout(r, 2000))]); } };
}

module.exports = { request, list, record, runNext, housekeeping, startWorker };
