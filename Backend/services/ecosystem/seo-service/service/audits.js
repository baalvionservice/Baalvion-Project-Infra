'use strict';
const { pool, query, transaction, inWorkspace } = require('../db');
const config = require('../config/appConfig');
const { runEngine } = require('./engine');
const { score } = require('./score');
const budget = require('./budget');
const publicChecks = require('./publicChecks');
const billing = require('./billing');
const emails = require('./emails');
const actions = require('./actions');
const { conflict, notFound } = require('../utils/errors');

const COLUMNS = `id, site_id AS "siteId", status, pages_checked AS "pagesChecked", clean_pages AS "cleanPages",
    complete, found, resolved, error, created_at AS "createdAt", finished_at AS "finishedAt"`;

// After a plan ends the oldest websites stay active, up to the number the plan covers.
const WITHIN_PLAN = `(SELECT count(*) FROM sites o WHERE o.workspace_id = s.workspace_id AND (o.created_at, o.id) <= (s.created_at, s.id)) <= w.max_sites`;

async function request(siteId, userId) {
    const site = (await query(
        `SELECT s.verified_at, EXISTS (SELECT 1 FROM audits WHERE site_id = s.id AND status IN ('queued', 'running')) AS busy,
                ${WITHIN_PLAN} AS covered
         FROM sites s JOIN workspaces w ON w.id = s.workspace_id WHERE s.id = $1`, [siteId],
    )).rows[0];
    if (!site) throw notFound('Site');
    if (!site.covered) throw conflict('Your plan does not cover this website. Upgrade, or remove an older website.');
    if (!site.verified_at) throw conflict('Confirm that this website is yours before auditing it.');
    const busy = () => conflict('An audit of this site is already waiting or running.');
    if (site.busy) throw busy();
    await budget.spendAudit();
    const { rows } = await query(
        `INSERT INTO audits (site_id, requested_by) VALUES ($1, $2)
         ON CONFLICT (site_id) WHERE status IN ('queued', 'running') DO NOTHING RETURNING ${COLUMNS}`,
        [siteId, userId],
    );
    if (!rows[0]) throw busy();
    return rows[0];
}

const list = async (siteId) => (await query(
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
                    status = CASE WHEN issues.status = 'ignored' THEN 'ignored' ELSE 'open' END, fixed_audit_id = NULL`,
                [audit.siteId, f.checkId, f.url, f.subject, f.severity, f.message, f.evidence, audit.id],
            );
        }
        const wholeSite = ['duplicate-title', 'duplicate-description', 'orphan-page'];
        const resolved = await db.query(
            `UPDATE issues SET status = 'fixed', fixed_audit_id = $2
             WHERE site_id = $1 AND status = 'open' AND last_audit_id IS DISTINCT FROM $2
               AND url = ANY($3::text[]) AND ($4 OR check_id <> ALL($5::text[]))`,
            [audit.siteId, audit.id, result.checkedUrls, result.complete, wholeSite],
        );
        const health = score(result.findings, result.checkedUrls);
        const clean = result.checkedUrls.filter((u) => !serious.has(u)).length;
        await db.query(
            `UPDATE audits SET status = 'done', finished_at = now(), pages_checked = $2, clean_pages = $3,
                    complete = $4, found = $5, resolved = $6, score = $7, counts = $8 WHERE id = $1`,
            [audit.id, result.checkedUrls.length, clean, result.complete, result.findings.length, resolved.rowCount,
                health.score, JSON.stringify(health.counts)],
        );
        await db.query(
            `INSERT INTO snapshots (site_id, kind, data) VALUES ($1, 'pages', $2)
             ON CONFLICT (site_id, kind) DO UPDATE SET data = EXCLUDED.data, fetched_at = now()`,
            [audit.siteId, JSON.stringify({ items: result.pages || [], statusCounts: result.statusCounts || {}, linkIdeas: result.linkIdeas || [], graph: result.graph || null })],
        );
        // An approved fix the audit no longer finds is marked confirmed.
        await actions.confirm(db, audit, health, result.linkIdeas || []);
    });
}

const fail = (id, message) => query(
    `UPDATE audits SET status = 'failed', finished_at = now(), error = $2 WHERE id = $1`, [id, message.slice(0, 500)],
);

async function runNext({ engine = runEngine } = {}) {
    const { rows } = await pool.query(
        // Workspaces with nothing running go first, so one customer's long list cannot hold up the rest.
        `UPDATE audits a SET status = 'running', started_at = now() FROM sites s, workspaces w
         WHERE s.id = a.site_id AND w.id = s.workspace_id AND a.id = (
             SELECT q.id FROM audits q JOIN sites qs ON qs.id = q.site_id WHERE q.status = 'queued'
             ORDER BY EXISTS (SELECT 1 FROM audits r JOIN sites rs ON rs.id = r.site_id
                 WHERE r.status = 'running' AND rs.workspace_id = qs.workspace_id), q.created_at
             LIMIT 1 FOR UPDATE OF q SKIP LOCKED)
         RETURNING a.id, a.site_id AS "siteId", s.url, LEAST(s.max_pages, w.max_pages) AS "maxPages",
             json_build_object('id', w.id, 'internal', w.internal) AS workspace`,
    );
    const audit = rows[0];
    if (!audit) return false;
    try {
        const result = await engine(audit.url, audit.maxPages);
        if (result.blockedReason) throw new Error(result.blockedReason);
        if (!result.checkedUrls.length) throw new Error('No page could be read. Check the address and that the site is up.');
        await inWorkspace(audit.workspace, () => record(audit, result));
    } catch (err) {
        await inWorkspace(audit.workspace, () => fail(audit.id, err.message || 'The audit failed.'));
    }
    // A fault here must not undo or repeat a finished audit.
    if (emails.ready()) await emails.afterAudit(audit.id).catch((err) => console.error('[seo] alert not queued', err.code || err.name));
    return true;
}

/** Queues sites whose scheduled audit is due, and releases runs lost to a restart. */
async function housekeeping() {
    await billing.expire();
    await publicChecks.prune();
    await pool.query(
        `UPDATE audits SET status = 'failed', finished_at = now(), error = 'The server restarted during this audit.'
         WHERE status = 'running' AND started_at < now() - make_interval(secs => $1)`,
        [Math.ceil(config.engine.timeoutMs / 1000) + 60],
    );
    await pool.query(
        `INSERT INTO audits (site_id) SELECT s.id FROM sites s JOIN workspaces w ON w.id = s.workspace_id
         WHERE s.audit_every_days IS NOT NULL AND s.verified_at IS NOT NULL AND ${WITHIN_PLAN} AND NOT EXISTS (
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
            await emails.round();
            await require('./autoSync').runOne();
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
