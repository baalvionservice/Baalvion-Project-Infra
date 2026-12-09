'use strict';
const { inWorkspace } = require('../db');
const { evaluate, PHONE_CHANNELS } = require('../domain/gate');
const { QUEUEABLE, canMove, needsManager } = require('../domain/stages');
const { nextOpen, backoffMinutes } = require('../domain/contactWindow');
const { conflict, forbidden, notFound, badRequest } = require('../utils/errors');
const { lockWorkspace } = require('./lock');
const lifecycle = require('./lifecycle');
const suppressions = require('./suppressions');
const leads = require('./leads');
const compliance = require('./compliance');
const callLog = require('./callLog');

const LEASE_MINUTES = 15;
const STOP_OUTCOMES = ['opted_out', 'invalid_contact'];
// Blockers that do not stop a lead waiting in the queue; they are checked again at claim time.
const WAITABLE = ['quiet_hours', 'demo_workspace', 'compliance_not_approved', 'preference_check_missing'];
// A due task blocked only by these is left in the queue rather than cancelled.
const DEFERRABLE = ['quiet_hours', 'preference_check_missing'];

const SYSTEM = 'system';
const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * 60_000);

const locked = (workspace, fn) => inWorkspace(workspace.id, async (client) => {
    await lockWorkspace(client, workspace.id);
    return fn(client, workspace.id);
});

async function check(client, workspace, lead, channel, now) {
    return evaluate({
        workspace,
        lead,
        channel,
        now,
        consent: await lifecycle.effectiveConsent(client, workspace.id, lead),
        suppressed: await lifecycle.isSuppressed(client, workspace.id, lead),
        compliance: channel === 'voice' ? await compliance.phoneState(client, workspace, lead.phone, now) : null,
    });
}

const contactability = (workspace, leadId, channel, now = new Date()) => inWorkspace(workspace.id, async (client) => (
    check(client, workspace, await lifecycle.findLead(client, workspace.id, leadId), channel, now)
));

const enqueue = (workspace, actorId, leadId, { channel }, now = new Date()) => locked(workspace, async (client, tenantId) => {
    const lead = await lifecycle.findLead(client, tenantId, leadId);
    const existing = await lifecycle.openTask(client, tenantId, leadId);
    if (existing) {
        if (existing.channel === channel) return { taskId: existing.id, alreadyQueued: true, notBefore: existing.not_before };
        throw conflict('This lead is already queued on another channel.');
    }
    if (!QUEUEABLE.includes(lead.stage)) throw conflict(`A lead that is "${lead.stage}" cannot be queued.`);

    const verdict = await check(client, workspace, lead, channel, now);
    const blockers = verdict.blockers.filter((b) => !WAITABLE.includes(b));
    if (blockers.length) throw conflict('This lead cannot be contacted.', { blockers });

    const notBefore = verdict.nextAllowedAt || now;
    const { rows } = await client.query(
        `INSERT INTO outreach_tasks (tenant_id, lead_id, channel, not_before, created_by)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [tenantId, leadId, channel, notBefore, actorId],
    );
    await lifecycle.setStage(client, tenantId, lead, 'queued', { actorId, reason: `queued for ${channel}` });
    return { taskId: rows[0].id, alreadyQueued: false, notBefore };
});

/** Puts a task back to wait for another try, or hands the lead to a person after the last one. */
async function retryOrGiveUp(client, workspace, task, now, actorId) {
    const lead = await lifecycle.findLead(client, workspace.id, task.lead_id);
    if (task.attempts >= workspace.maxAttempts) {
        await lifecycle.closeTask(client, workspace.id, task.id, 'done', 'attempt limit reached');
        await lifecycle.setStage(client, workspace.id, lead, 'follow_up', { actorId, reason: 'attempt limit reached' });
        return { retryAt: null };
    }
    const earliest = addMinutes(now, backoffMinutes(task.attempts, workspace.retryBaseMinutes));
    const verdict = await check(client, workspace, lead, task.channel, earliest);
    const retryAt = verdict.nextAllowedAt || earliest;
    await client.query(
        `UPDATE outreach_tasks SET status = 'waiting', not_before = $3, lease_expires_at = NULL
         WHERE tenant_id = $1 AND id = $2`,
        [workspace.id, task.id, retryAt],
    );
    await lifecycle.setStage(client, workspace.id, lead, 'queued', { actorId, reason: 'waiting to retry' });
    return { retryAt };
}

const extendLease = (client, tenantId, attemptId, now) => client.query(
    `UPDATE outreach_tasks t SET lease_expires_at = $3 FROM contact_attempts a
     WHERE a.tenant_id = $1 AND a.id = $2 AND t.tenant_id = $1 AND t.id = a.task_id
       AND t.status = 'claimed' AND t.attempts = a.attempt_number`,
    [tenantId, attemptId, addMinutes(now, LEASE_MINUTES)],
);

/** A claim that never reported back still counts as an attempt: the call may have happened. */
async function expireLeases(client, workspace, now) {
    const { rows } = await client.query(
        `SELECT * FROM outreach_tasks WHERE tenant_id = $1 AND status = 'claimed' AND lease_expires_at <= $2`,
        [workspace.id, now],
    );
    for (const task of rows) {
        await client.query(
            `UPDATE contact_attempts SET outcome = 'unknown', ended_at = $3
             WHERE tenant_id = $1 AND task_id = $2 AND outcome IS NULL`,
            [workspace.id, task.id, now],
        );
        await retryOrGiveUp(client, workspace, task, now, SYSTEM);
    }
}

/**
 * Hands out the next lead that may be contacted now. Every rule is checked again here,
 * because consent and the do-not-contact lists may have changed since it was queued.
 */
const claim = async (workspace, actorId, { channel = null, phones = null, leadId = null } = {}, now = new Date()) => {
    if (workspace.isDemo) throw conflict('This is a demo workspace with invented contacts. It never contacts anyone.');
    const result = await locked(workspace, async (client, tenantId) => {
        await expireLeases(client, workspace, now);
        const mayRing = await compliance.callingAllowed(client, workspace, now);
        // Returned rather than thrown, so that expired claims above stay recorded.
        if (!mayRing && channel === 'voice') return { refused: true };
        const skipped = [];
        for (;;) {
            const { rows } = await client.query(
                `SELECT * FROM outreach_tasks WHERE tenant_id = $1 AND status = 'waiting' AND not_before <= $2
                   AND ($3::text IS NULL OR channel = $3) AND ($4::boolean OR channel <> 'voice')
                   AND id <> ALL($5::uuid[])
                   AND ($6::text[] IS NULL OR lead_id IN (SELECT id FROM leads WHERE tenant_id = $1 AND phone_e164 = ANY($6)))
                   AND ($7::uuid IS NULL OR lead_id = $7)
                 ORDER BY not_before, created_at, id LIMIT 1`,
                [tenantId, now, channel, mayRing, skipped, phones, leadId],
            );
            const task = rows[0];
            if (!task) return null;

            const lead = await lifecycle.findLead(client, tenantId, task.lead_id);
            const verdict = await check(client, workspace, lead, task.channel, now);
            if (verdict.allowed) {
                const attempt = task.attempts + 1;
                const lease = addMinutes(now, LEASE_MINUTES);
                await client.query(
                    `UPDATE outreach_tasks SET status = 'claimed', attempts = $3, lease_expires_at = $4
                     WHERE tenant_id = $1 AND id = $2`,
                    [tenantId, task.id, attempt, lease],
                );
                const made = await client.query(
                    `INSERT INTO contact_attempts (tenant_id, task_id, lead_id, channel, attempt_number, claimed_by, started_at)
                     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
                    [tenantId, task.id, lead.id, task.channel, attempt, actorId, now],
                );
                const contacting = await lifecycle.setStage(client, tenantId, lead, 'contacting', { actorId, reason: 'claimed' });
                return {
                    attemptId: made.rows[0].id, taskId: task.id, channel: task.channel,
                    attemptNumber: attempt, leaseExpiresAt: lease, lead: contacting,
                };
            }

            if (verdict.blockers.every((b) => DEFERRABLE.includes(b))) {
                if (verdict.blockers.includes('preference_check_missing')) skipped.push(task.id);
                else {
                    await client.query(
                        'UPDATE outreach_tasks SET not_before = $3 WHERE tenant_id = $1 AND id = $2',
                        [tenantId, task.id, verdict.nextAllowedAt],
                    );
                }
                continue;
            }
            const reason = `blocked: ${verdict.blockers.filter((b) => b !== 'quiet_hours').join(', ')}`;
            await lifecycle.closeTask(client, tenantId, task.id, 'cancelled', reason);
            const settled = await lifecycle.settle(client, tenantId, lead.id, { actorId: SYSTEM, reason });
            if (settled.lead.stage === 'queued') {
                await lifecycle.setStage(client, tenantId, settled.lead, 'eligible', { actorId: SYSTEM, reason });
            }
        }
    });
    if (result?.refused) {
        throw conflict('Phone calls are switched off until compliance is approved.', { blockers: ['compliance_not_approved'] });
    }
    return result;
};

/** "Stop" and "wrong number" take effect whenever they arrive. */
async function applyStop(client, workspace, actorId, attempt, outcome, now) {
    const tenantId = workspace.id;
    const lead = await lifecycle.findLead(client, tenantId, attempt.lead_id);
    const reason = outcome === 'opted_out' ? 'asked not to be contacted' : 'contact detail is wrong';
    if (outcome === 'opted_out') {
        await leads.addConsent(client, tenantId, lead.id, actorId, {
            channel: attempt.channel, action: 'withdrawn', source: 'contact attempt', capturedAt: now,
        });
    }
    const entries = [];
    const usedPhone = PHONE_CHANNELS.includes(attempt.channel);
    if (lead.phone && (outcome === 'opted_out' || usedPhone)) entries.push({ kind: 'phone', value: lead.phone });
    if (lead.email && (outcome === 'opted_out' || !usedPhone)) entries.push({ kind: 'email', value: lead.email });
    for (const entry of entries) await suppressions.insert(client, tenantId, actorId, { ...entry, reason });
}

const report = (workspace, actorId, attemptId, { outcome, note = null }, now = new Date()) => locked(workspace, async (client, tenantId) => {
    const found = await client.query('SELECT * FROM contact_attempts WHERE tenant_id = $1 AND id = $2', [tenantId, attemptId]);
    const attempt = found.rows[0];
    if (!attempt) throw notFound('Contact attempt');
    const stop = STOP_OUTCOMES.includes(outcome);

    if (attempt.outcome === outcome) return { attemptId, outcome, alreadyRecorded: true };
    if (attempt.outcome && attempt.outcome !== 'unknown') {
        if (!stop) throw conflict(`This attempt is already recorded as "${attempt.outcome}".`);
        await applyStop(client, workspace, actorId, attempt, outcome, now);
        return { attemptId, outcome: attempt.outcome, alreadyRecorded: true, stopApplied: true };
    }

    await client.query(
        'UPDATE contact_attempts SET outcome = $3, note = $4, ended_at = $5 WHERE tenant_id = $1 AND id = $2',
        [tenantId, attemptId, outcome, note, now],
    );
    if (attempt.channel === 'voice') await callLog.noteResult(client, tenantId, actorId, attempt, { outcome, note });
    if (stop) {
        await applyStop(client, workspace, actorId, attempt, outcome, now);
        return { attemptId, outcome, alreadyRecorded: false };
    }

    const task = (await client.query(
        'SELECT * FROM outreach_tasks WHERE tenant_id = $1 AND id = $2', [tenantId, attempt.task_id],
    )).rows[0];
    // A late report for an expired claim only matters if nothing newer has started.
    const current = ['waiting', 'claimed'].includes(task.status) && task.attempts === attempt.attempt_number;
    if (!current) return { attemptId, outcome, alreadyRecorded: false };

    if (outcome === 'reached') {
        const lead = await lifecycle.findLead(client, tenantId, attempt.lead_id);
        await lifecycle.closeTask(client, tenantId, task.id, 'done', 'reached');
        await lifecycle.setStage(client, tenantId, lead, 'connected', { actorId, reason: 'reached' });
        return { attemptId, outcome, alreadyRecorded: false, retryAt: null };
    }
    // The wait after an expired claim was already scheduled when it expired.
    if (task.status === 'waiting') return { attemptId, outcome, alreadyRecorded: false, retryAt: task.not_before };
    const next = await retryOrGiveUp(client, workspace, task, now, actorId);
    return { attemptId, outcome, alreadyRecorded: false, ...next };
});

const move = (workspace, actorId, leadId, { from, to, reason = 'moved by hand' }) => locked(workspace, async (client, tenantId) => {
    const lead = await lifecycle.findLead(client, tenantId, leadId);
    // The caller says what it saw, so a double click or a stale screen changes nothing.
    if (lead.stage !== from) throw conflict(`This lead is now "${lead.stage}". Reload and try again.`);
    if (!canMove(from, to)) throw badRequest(`A lead cannot be moved from "${from}" to "${to}".`);
    if (needsManager(from) && workspace.role === 'sales') throw forbidden('Only a manager can reopen a lost lead.');
    if (from === 'queued') {
        const task = await lifecycle.openTask(client, tenantId, leadId);
        if (task) await lifecycle.closeTask(client, tenantId, task.id, 'cancelled', reason);
    }
    await lifecycle.setStage(client, tenantId, lead, to, { actorId, reason });
    // Reopening a lead must not revive one that opted out while it was closed.
    return (await lifecycle.settle(client, tenantId, leadId, { actorId, reason })).lead;
});

const reviewDuplicate = (workspace, actorId, leadId, { decision }) => locked(workspace, async (client, tenantId) => {
    const lead = await lifecycle.findLead(client, tenantId, leadId);
    if (!lead.possibleDuplicateOf) throw conflict('This lead is not flagged as a possible duplicate.');
    await client.query(
        'UPDATE leads SET duplicate_review = $3, updated_at = now() WHERE tenant_id = $1 AND id = $2',
        [tenantId, leadId, decision],
    );
    const { lead: settled } = await lifecycle.settle(client, tenantId, leadId, {
        actorId, reason: decision === 'duplicate' ? 'confirmed duplicate' : 'confirmed separate person',
    });
    return settled;
});

/**
 * Re-reads the rules for one lead. Needed after a platform-wide entry is lifted, since
 * that list is not tied to any customer's leads.
 */
const recheck = (workspace, actorId, leadId) => locked(workspace, async (client, tenantId) => (
    (await lifecycle.settle(client, tenantId, leadId, { actorId, reason: 'rechecked' })).lead
));

const tasks = (tenantId) => inWorkspace(tenantId, async (client) => (await client.query(
    `SELECT t.id, t.lead_id AS "leadId", l.full_name AS "leadName", l.phone_e164 AS phone, l.email,
            t.channel, t.status, t.not_before AS "notBefore", t.attempts,
            t.lease_expires_at AS "leaseExpiresAt", a.id AS "attemptId"
     FROM outreach_tasks t JOIN leads l ON l.tenant_id = t.tenant_id AND l.id = t.lead_id
     LEFT JOIN contact_attempts a ON a.tenant_id = t.tenant_id AND a.task_id = t.id
       AND a.attempt_number = t.attempts AND t.status = 'claimed'
     WHERE t.tenant_id = $1 AND t.status IN ('waiting','claimed') ORDER BY t.not_before, t.id LIMIT 200`,
    [tenantId],
)).rows);

const summary = (tenantId, now = new Date()) => inWorkspace(tenantId, async (client) => {
    const stages = await client.query(
        'SELECT status AS stage, count(*)::int AS n FROM leads WHERE tenant_id = $1 GROUP BY status', [tenantId],
    );
    const queue = await client.query(
        `SELECT count(*) FILTER (WHERE status = 'waiting' AND not_before <= $2)::int AS due,
                count(*) FILTER (WHERE status = 'waiting' AND not_before > $2)::int AS later,
                count(*) FILTER (WHERE status = 'claimed')::int AS "inProgress"
         FROM outreach_tasks WHERE tenant_id = $1`,
        [tenantId, now],
    );
    const review = await client.query(
        `SELECT count(*)::int AS n FROM leads WHERE tenant_id = $1 AND duplicate_review = 'pending'`, [tenantId],
    );
    return {
        stages: Object.fromEntries(stages.rows.map((r) => [r.stage, r.n])),
        queue: queue.rows[0],
        duplicatesToReview: review.rows[0].n,
    };
});

module.exports = { WAITABLE, check, extendLease, contactability, enqueue, claim, report, move, reviewDuplicate, recheck, tasks, summary };
