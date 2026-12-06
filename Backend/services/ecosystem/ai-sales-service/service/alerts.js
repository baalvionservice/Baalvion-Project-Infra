'use strict';
const { getEmailHub } = require('@baalvion/email');
const { inWorkspace, transaction } = require('../db');
const { readAlertConfig } = require('../config/alerts');
const { urgentEmail } = require('../domain/alertEmail');
const { lockWorkspace } = require('./lock');
const workspaces = require('./workspaces');
const audit = require('./audit');

const REMIND_AFTER_MINUTES = 30;
// One email says "come and look", so a burst of urgent calls does not need one each.
const APART_MINUTES = 10;
const LEASE_MINUTES = 5;
const TRIES = 4;
// After this long an "urgent" email would only mislead.
const STALE_HOURS = 24;
const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * 60_000);

const addresses = async (client, tenantId) => (await client.query(
    'SELECT alert_emails AS emails FROM workspaces WHERE id = $1', [tenantId],
)).rows[0]?.emails ?? [];

/** Called in the transaction that saves an urgent message. True when an email is on its way. */
async function queue(client, workspace, messageId, now) {
    if (workspace.isDemo || !readAlertConfig().ready || !(await addresses(client, workspace.id)).length) return false;
    await client.query(
        `INSERT INTO message_alerts (tenant_id, message_id, kind, due_at) VALUES ($1, $2, 'first', $3), ($1, $2, 'reminder', $4)`,
        [workspace.id, messageId, now, addMinutes(now, REMIND_AFTER_MINUTES)],
    );
    return true;
}

const settings = (workspace) => inWorkspace(workspace.id, async (client) => {
    const emails = await addresses(client, workspace.id);
    return {
        sending: readAlertConfig().ready && !workspace.isDemo,
        isDemo: workspace.isDemo,
        count: emails.length,
        emails: workspace.role === 'sales' ? [] : emails,
        remindAfterMinutes: REMIND_AFTER_MINUTES,
    };
});

async function save(workspace, actorId, emails) {
    const unique = [...new Set(emails)];
    await inWorkspace(workspace.id, async (client) => {
        await client.query('UPDATE workspaces SET alert_emails = $2 WHERE id = $1', [workspace.id, unique]);
        await audit.record(client, {
            tenantId: workspace.id, actorId, action: 'alerts.addresses', entityType: 'workspace', entityId: workspace.id, detail: { count: unique.length },
        });
    });
    return settings(workspace);
}

const finish = (client, tenantId, rows, status, now, note = '') => client.query(
    `UPDATE message_alerts SET status = $4, note = $5, sent_at = CASE WHEN $4 = 'sent' THEN $6::timestamptz END
     WHERE tenant_id = $1 AND (message_id, kind) IN (SELECT * FROM unnest($2::uuid[], $3::text[]))`,
    [tenantId, rows.map((r) => r.messageId), rows.map((r) => r.kind), status, note, now],
);

/** Takes everything due in one business, to be covered by a single email. */
const claim = (tenantId, now) => inWorkspace(tenantId, async (client) => {
    await lockWorkspace(client, tenantId);
    const { rows } = await client.query(
        `SELECT a.message_id AS "messageId", a.kind, a.attempts, m.done_at IS NOT NULL AS done, m.created_at AS "takenAt"
         FROM message_alerts a JOIN call_messages m ON m.tenant_id = a.tenant_id AND m.id = a.message_id
         WHERE a.tenant_id = $1 AND a.status IN ('waiting','sending') AND a.due_at <= $2`,
        [tenantId, now],
    );
    const emails = await addresses(client, tenantId);
    const dropped = rows.filter((r) => r.done || !emails.length);
    if (dropped.length) await finish(client, tenantId, dropped, 'not_needed', now);
    let live = rows.filter((r) => !dropped.includes(r));

    const late = live.filter((r) => now - r.takenAt > STALE_HOURS * 3_600_000 || r.attempts >= TRIES);
    if (late.length) await finish(client, tenantId, late, 'failed', now, 'Not sent in time.');
    live = live.filter((r) => !late.includes(r));
    if (!live.length) return null;

    const keys = [tenantId, live.map((r) => r.messageId), live.map((r) => r.kind)];
    const { rows: [{ latest }] } = await client.query(
        `SELECT max(CASE WHEN status = 'sent' THEN sent_at ELSE due_at - make_interval(mins => $3) END) AS latest
         FROM message_alerts WHERE tenant_id = $1 AND (status = 'sent' OR (status = 'sending' AND due_at > $2))`,
        [tenantId, now, LEASE_MINUTES],
    );
    if (latest && addMinutes(latest, APART_MINUTES) > now) {
        await client.query(
            `UPDATE message_alerts SET due_at = $4
             WHERE tenant_id = $1 AND (message_id, kind) IN (SELECT * FROM unnest($2::uuid[], $3::text[]))`,
            [...keys, addMinutes(latest, APART_MINUTES)],
        );
        return null;
    }
    await client.query(
        `UPDATE message_alerts SET status = 'sending', attempts = attempts + 1, due_at = $4
         WHERE tenant_id = $1 AND (message_id, kind) IN (SELECT * FROM unnest($2::uuid[], $3::text[]))`,
        [...keys, addMinutes(now, LEASE_MINUTES)],
    );
    return { emails, rows: live.map((r) => ({ ...r, attempts: r.attempts + 1 })) };
});

/** Each person gets their own copy, so one bad address does not stop the others. */
async function deliver(send, emails, mail) {
    let sent = 0;
    let again = false;
    for (const to of emails) {
        try {
            if ((await send({ to, ...mail })).status === 'sent') sent += 1;
        } catch {
            again = true;
        }
    }
    return { sent, again };
}

async function alertOne(tenantId, now, send) {
    const taken = await claim(tenantId, now);
    if (!taken) return;
    const workspace = await workspaces.load(tenantId);
    const count = new Set(taken.rows.map((r) => r.messageId)).size;
    const mail = urgentEmail({ business: workspace.name, count, link: `${readAlertConfig().siteUrl}/w/${tenantId}/messages` });
    const { sent, again } = await deliver(send, taken.emails, mail);

    await inWorkspace(tenantId, async (client) => {
        if (sent) {
            const missed = taken.emails.length - sent;
            return finish(client, tenantId, taken.rows, 'sent', now, missed ? `${missed} address(es) could not be reached.` : '');
        }
        const retry = again ? taken.rows.filter((r) => r.attempts < TRIES) : [];
        const over = taken.rows.filter((r) => !retry.includes(r));
        if (over.length) await finish(client, tenantId, over, 'failed', now, 'The email could not be sent.');
        for (const r of retry) {
            await client.query(
                `UPDATE message_alerts SET status = 'waiting', due_at = $4 WHERE tenant_id = $1 AND message_id = $2 AND kind = $3`,
                [tenantId, r.messageId, r.kind, addMinutes(now, 2 ** r.attempts)],
            );
        }
        return null;
    });
}

let mailer;
// The shared mail package logs recipients; staff addresses stay out of this service's logs.
const quiet = { info() {}, warn: (_, text) => console.warn(text), error: (_, text) => console.error(text) };
const sendEmail = async ({ to, subject, html, text }) => {
    mailer ??= getEmailHub({ source: 'ai-sales-service', logger: quiet });
    const res = await mailer.sendRaw({ to, subject, html, text, category: 'notifications', template: 'urgent-message', source: 'ai-sales-service' });
    // The hub keeps retrying a queued message itself, so "retrying" counts as handed over.
    return { ...res, status: ['sent', 'duplicate', 'retrying'].includes(res.status) ? 'sent' : res.status };
};

/** One round of sending over every business with an alert due. */
async function tick(now = new Date(), { send = sendEmail, log = console } = {}) {
    if (!readAlertConfig().ready) return;
    const { rows } = await transaction({ 'app.alerter': 'on' }, (client) => client.query(
        `SELECT tenant_id AS "tenantId" FROM message_alerts WHERE status IN ('waiting','sending') AND due_at <= $1
         GROUP BY tenant_id ORDER BY min(due_at) LIMIT 100`,
        [now],
    ));
    for (const { tenantId } of rows) {
        try {
            await alertOne(tenantId, now, send);
        } catch (err) {
            log.error('[ai-sales] could not send an urgent alert', { tenantId, name: err.name, code: err.code });
        }
    }
}

function startAlerter({ everyMs = 20_000, log = console } = {}) {
    let busy = false;
    const timer = setInterval(async () => {
        if (busy) return;
        busy = true;
        try {
            await tick(new Date(), { log });
        } catch (err) {
            log.error('[ai-sales] alert round failed', { name: err.name, code: err.code });
        } finally {
            busy = false;
        }
    }, everyMs);
    timer.unref();
    return { close: () => clearInterval(timer) };
}

module.exports = { queue, settings, save, tick, startAlerter };
