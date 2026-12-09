'use strict';
/**
 * Alerts, monthly summaries and renewal reminders. They go only to members of the workspace, never
 * to an address a customer types in, and are handed to the central notification service.
 */
const { pool, query, currentWorkspace } = require('../db');
const config = require('../config/appConfig');

const SCORE_DROP = 5;
const MAX_ATTEMPTS = 5;

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const oneLine = (value) => String(value ?? '').replace(/[\r\n\t]+/g, ' ').slice(0, 150);
const day = (value) => new Date(value).toISOString().slice(0, 10);
const link = (path, text) => `<p><a href="${escape(config.email.appUrl + path)}">${escape(text)}</a></p>`;

function body(title, lines, path, action) {
    return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#181c28">
<h2>${escape(title)}</h2>${lines.map((l) => `<p>${escape(l)}</p>`).join('')}${link(path, action)}
<p style="font-size:12px;color:#646b7c">Baalvion RankDesk. You can change which emails you get on the Team page.</p></div>`;
}

/** Everyone in the workspace who asked for this kind of mail. */
async function recipients(workspaceId, column, roles = ['admin', 'member']) {
    const { rows } = await pool.query(
        `SELECT user_id AS "userId", email FROM members WHERE workspace_id = $1 AND active AND role = ANY($2)
         ${column === 'email_alerts' ? 'AND email_alerts' : column === 'email_monthly' ? 'AND email_monthly' : ''}`,
        [workspaceId, roles],
    );
    return rows;
}

async function queue(workspaceId, people, kind, key, subject, html) {
    for (const person of people) {
        await pool.query(
            'INSERT INTO emails (workspace_id, recipient, kind, key, subject, html) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (key) DO NOTHING',
            [workspaceId, person.email, kind, `${key}:${person.userId}`, oneLine(subject), html],
        );
    }
}

/** After an audit: tell the team when something serious is new, the score fell, or a scheduled run failed. */
async function afterAudit(auditId) {
    const { rows: [a] } = await pool.query(
        `SELECT a.id, a.status, a.score, a.error, a.requested_by AS "requestedBy", a.started_at AS "startedAt", a.created_at AS "createdAt",
                s.id AS "siteId", s.name, s.workspace_id AS "workspaceId",
                p.status AS "beforeStatus", p.score AS "beforeScore"
         FROM audits a JOIN sites s ON s.id = a.site_id
         LEFT JOIN LATERAL (SELECT status, score FROM audits p WHERE p.site_id = a.site_id AND p.id <> a.id AND p.status IN ('done', 'failed')
             AND p.created_at < a.created_at ORDER BY p.created_at DESC LIMIT 1) p ON true
         WHERE a.id = $1`, [auditId],
    );
    // A first audit is watched by whoever started it.
    if (!a || !a.beforeStatus) return;
    const people = () => recipients(a.workspaceId, 'email_alerts');
    if (a.status === 'failed') {
        // Only a scheduled run, and only the first of a streak.
        if (a.requestedBy || a.beforeStatus === 'failed') return;
        await queue(a.workspaceId, await people(), 'audit-failed', `failed:${a.id}`, `${a.name}: the scheduled audit failed`,
            body('The scheduled audit failed', [`${a.name} could not be audited.`, a.error || ''], `/sites/${a.siteId}`, 'Open the website'));
        return;
    }
    const { rows: [fresh] } = await pool.query(
        `SELECT count(*)::int AS n FROM issues WHERE site_id = $1 AND status = 'open' AND severity IN ('critical', 'high') AND first_seen_at >= $2`,
        [a.siteId, a.startedAt || a.createdAt],
    );
    const fell = a.beforeScore !== null && a.score !== null && a.beforeScore - a.score >= SCORE_DROP;
    if (!fresh.n && !fell) return;
    const lines = [];
    if (fresh.n) lines.push(`${fresh.n} new serious problem${fresh.n === 1 ? '' : 's'} on ${a.name}.`);
    if (fell) lines.push(`The health score fell from ${a.beforeScore} to ${a.score}.`);
    await queue(a.workspaceId, await people(), 'alert', `alert:${a.id}`, `${a.name} needs attention`, body('Needs attention', lines, `/sites/${a.siteId}`, 'See what changed'));
}

/** One summary per website per calendar month, for websites that have been followed for a while. */
async function monthly(now = new Date()) {
    const month = now.toISOString().slice(0, 7);
    const { rows } = await pool.query(
        `SELECT s.id AS "siteId", s.name, s.workspace_id AS "workspaceId", latest.score,
                (SELECT score FROM audits o WHERE o.site_id = s.id AND o.status = 'done' AND o.finished_at < $1::timestamptz - interval '28 days'
                    ORDER BY o.finished_at DESC LIMIT 1) AS "monthAgo",
                (SELECT count(*)::int FROM issues i WHERE i.site_id = s.id AND i.status = 'open') AS open,
                (SELECT count(*)::int FROM issues i JOIN audits f ON f.id = i.fixed_audit_id
                    WHERE i.site_id = s.id AND i.status = 'fixed' AND f.finished_at > $1::timestamptz - interval '31 days') AS fixed
         FROM sites s
         JOIN LATERAL (SELECT score FROM audits x WHERE x.site_id = s.id AND x.status = 'done' AND x.finished_at > $1::timestamptz - interval '35 days'
             ORDER BY x.finished_at DESC LIMIT 1) latest ON true
         WHERE EXISTS (SELECT 1 FROM audits first WHERE first.site_id = s.id AND first.status = 'done' AND first.finished_at < $1::timestamptz - interval '7 days')
           AND NOT EXISTS (SELECT 1 FROM emails e WHERE e.kind = 'monthly' AND e.key LIKE 'monthly:' || s.id || ':' || $2 || ':%')
         LIMIT 50`, [now, month],
    );
    for (const s of rows) {
        const lines = [
            `Health score now: ${s.score ?? 'not available'}${s.monthAgo === null ? '' : ` (a month ago: ${s.monthAgo})`}.`,
            `Problems confirmed fixed in the last month: ${s.fixed}.`,
            `Problems still open: ${s.open}.`,
        ];
        const clientsOfSite = (await pool.query(
            `SELECT m.user_id AS "userId", m.email FROM member_sites ms JOIN members m ON m.workspace_id = ms.workspace_id AND m.user_id = ms.user_id
             WHERE ms.site_id = $1 AND m.active AND m.role = 'client' AND m.email_monthly`, [s.siteId],
        )).rows;
        await queue(s.workspaceId, [...await recipients(s.workspaceId, 'email_monthly'), ...clientsOfSite], 'monthly', `monthly:${s.siteId}:${month}`,
            `${s.name}: monthly summary`, body(`Monthly summary: ${s.name}`, lines, `/report-client/${s.siteId}`, 'Open the full report'));
    }
    return rows.length;
}

/** A week before a paid plan ends. Sent to admins whatever their other choices: it is about their money. */
async function renewals() {
    const { rows } = await pool.query(
        `SELECT id, name, plan_until AS "until" FROM workspaces WHERE plan <> 'free' AND plan_until > now() AND plan_until < now() + interval '7 days'`,
    );
    for (const w of rows) {
        await queue(w.id, await recipients(w.id, null, ['admin']), 'renewal', `renewal:${w.id}:${day(w.until)}`, 'Your RankDesk plan ends soon',
            body('Your plan ends soon', [`The paid plan of ${w.name} ends on ${day(w.until)}.`, 'It does not renew by itself.'], '/billing', 'Add more time'));
    }
}

const ready = () => Boolean(config.email.serviceUrl && config.email.appUrl && config.billing.secret);

/** Hands waiting mail to the notification service, a few at a time, trying again later when it fails. */
async function deliver(fetcher = fetch, limit = 10) {
    if (!ready()) return 0;
    const { rows } = await pool.query(
        `UPDATE emails SET attempts = attempts + 1, not_before = now() + make_interval(mins => 5 * (attempts + 1) * (attempts + 1))
         WHERE id IN (SELECT id FROM emails WHERE sent_at IS NULL AND attempts < $1 AND not_before <= now() ORDER BY id LIMIT $2 FOR UPDATE SKIP LOCKED)
         RETURNING id, recipient, key, subject, html`, [MAX_ATTEMPTS, limit],
    );
    let sent = 0;
    for (const mail of rows) {
        try {
            const response = await fetcher(`${config.email.serviceUrl}/v1/notifications/email`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-internal-secret': config.billing.secret, 'x-internal-service': 'seo-service' },
                body: JSON.stringify({ to: mail.recipient, rawSubject: mail.subject, rawHtml: mail.html, fromName: 'Baalvion RankDesk', idempotencyKey: `rankdesk:${mail.key}` }),
                signal: AbortSignal.timeout(15_000),
            });
            if (!response.ok) throw new Error(`answered ${response.status}`);
            await pool.query('UPDATE emails SET sent_at = now() WHERE id = $1', [mail.id]);
            sent += 1;
        } catch (err) {
            console.error('[seo] email not handed over', mail.id, err.message);
        }
    }
    return sent;
}

async function round() {
    // Nothing is queued while sending is off, so switching it on does not release old news.
    if (!ready()) return;
    await renewals();
    await monthly();
    await deliver();
}

const preferences = async (userId) => (await query(
    'SELECT email_alerts AS alerts, email_monthly AS monthly FROM members WHERE user_id = $1 AND workspace_id = $2', [userId, currentWorkspace().id],
)).rows[0] || { alerts: true, monthly: true };

async function choose(userId, { alerts, monthly: summaries }) {
    await query(
        'UPDATE members SET email_alerts = COALESCE($3, email_alerts), email_monthly = COALESCE($4, email_monthly) WHERE user_id = $1 AND workspace_id = $2',
        [userId, currentWorkspace().id, alerts ?? null, summaries ?? null],
    );
    return preferences(userId);
}

module.exports = { afterAudit, monthly, renewals, deliver, round, ready, preferences, choose };
