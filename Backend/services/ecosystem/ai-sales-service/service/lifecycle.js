'use strict';
const { currentConsent } = require('../domain/consent');
const { settledStage } = require('../domain/stages');
const { notFound } = require('../utils/errors');

const LEAD_COLUMNS = `id, full_name, phone_e164, email, source, notes, status, timezone,
    possible_duplicate_of, duplicate_review, created_at, updated_at`;

const shapeLead = (r) => ({
    id: r.id,
    fullName: r.full_name,
    phone: r.phone_e164,
    email: r.email,
    source: r.source,
    notes: r.notes,
    stage: r.status,
    timezone: r.timezone,
    possibleDuplicateOf: r.possible_duplicate_of,
    duplicateReview: r.duplicate_review,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
});

async function findLead(client, tenantId, leadId) {
    const { rows } = await client.query(
        `SELECT ${LEAD_COLUMNS} FROM leads WHERE tenant_id = $1 AND id = $2`, [tenantId, leadId],
    );
    if (!rows[0]) throw notFound('Lead');
    return shapeLead(rows[0]);
}

async function consentHistory(client, tenantId, leadId) {
    const { rows } = await client.query(
        `SELECT channel, action, source, evidence, captured_at, recorded_by, recorded_at
         FROM consent_records WHERE tenant_id = $1 AND lead_id = $2 ORDER BY captured_at, id`,
        [tenantId, leadId],
    );
    return rows;
}

/**
 * Consent for one lead. An email opt-out follows the address onto other records that
 * share it, so a possible duplicate does not keep receiving mail.
 */
async function effectiveConsent(client, tenantId, lead) {
    const { rows } = await client.query(
        `SELECT c.id, c.lead_id, c.channel, c.action, c.source, c.captured_at
         FROM consent_records c WHERE c.tenant_id = $1 AND c.lead_id = $2
         UNION ALL
         SELECT c.id, c.lead_id, c.channel, c.action, c.source, c.captured_at
         FROM leads l JOIN consent_records c ON c.tenant_id = l.tenant_id AND c.lead_id = l.id
         WHERE l.tenant_id = $1 AND l.email = $3 AND l.id <> $2 AND c.channel = 'email'
         ORDER BY captured_at, id`,
        [tenantId, lead.id, lead.email],
    );
    const state = currentConsent(rows.filter((r) => r.lead_id === lead.id));
    const others = rows.filter((r) => r.lead_id !== lead.id);
    for (const other of new Set(others.map((r) => r.lead_id))) {
        const theirs = currentConsent(others.filter((r) => r.lead_id === other)).email;
        if (theirs.status === 'withdrawn') state.email = theirs;
    }
    return state;
}

const SUPPRESSED = (phone, email) => `EXISTS (
    SELECT 1 FROM suppressions WHERE tenant_id = $1 AND removed_at IS NULL
      AND ((kind = 'phone' AND value = ${phone}) OR (kind = 'email' AND value = ${email}))
    UNION ALL
    SELECT 1 FROM platform_suppressions WHERE removed_at IS NULL
      AND ((kind = 'phone' AND value = ${phone}) OR (kind = 'email' AND value = ${email})))`;

/** True when the person's phone or email is on this customer's list or the platform's. */
async function isSuppressed(client, tenantId, lead) {
    const { rows } = await client.query(`SELECT ${SUPPRESSED('$2', '$3')} AS hit`, [tenantId, lead.phone, lead.email]);
    return rows[0].hit;
}

async function setStage(client, tenantId, lead, to, { actorId, reason }) {
    if (lead.stage === to) return lead;
    await client.query(
        `WITH moved AS (UPDATE leads SET status = $3, updated_at = now() WHERE tenant_id = $1 AND id = $2 RETURNING id)
         INSERT INTO lead_events (tenant_id, lead_id, from_stage, to_stage, reason, actor_id)
         SELECT $1, id, $4, $3, $5, $6 FROM moved`,
        [tenantId, lead.id, to, lead.stage, reason, actorId],
    );
    return { ...lead, stage: to };
}

async function openTask(client, tenantId, leadId) {
    const { rows } = await client.query(
        `SELECT * FROM outreach_tasks WHERE tenant_id = $1 AND lead_id = $2 AND status IN ('waiting','claimed')`,
        [tenantId, leadId],
    );
    return rows[0] || null;
}

const closeTask = (client, tenantId, taskId, status, reason) => client.query(
    `UPDATE outreach_tasks SET status = $3, closed_reason = $4, lease_expires_at = NULL
     WHERE tenant_id = $1 AND id = $2`,
    [tenantId, taskId, status, reason],
);

/**
 * Brings a lead's stage and queued work in line with what is now known about it. Call
 * after anything that touches consent, the do-not-contact list or duplicate status.
 */
async function settle(client, tenantId, leadId, { actorId, reason }) {
    const { rows } = await client.query(
        `SELECT ${LEAD_COLUMNS},
                ${SUPPRESSED('leads.phone_e164', 'leads.email')} AS suppressed,
                (SELECT to_jsonb(t) FROM outreach_tasks t
                 WHERE t.tenant_id = $1 AND t.lead_id = leads.id AND t.status IN ('waiting','claimed')) AS task
         FROM leads WHERE tenant_id = $1 AND id = $2`,
        [tenantId, leadId],
    );
    if (!rows[0]) throw notFound('Lead');
    let lead = shapeLead(rows[0]);
    const { suppressed, task } = rows[0];
    const consent = await effectiveConsent(client, tenantId, lead);
    const to = settledStage({
        stage: lead.stage, consent, suppressed, confirmedDuplicate: lead.duplicateReview === 'duplicate',
    });

    const taskForbidden = task && (
        ['do_not_contact', 'consent_pending', 'won', 'lost'].includes(to) || consent[task.channel].status !== 'granted'
    );
    lead = await setStage(client, tenantId, lead, to, { actorId, reason });
    if (taskForbidden) {
        await closeTask(client, tenantId, task.id, 'cancelled', reason);
        if (['queued', 'contacting'].includes(lead.stage)) {
            lead = await setStage(client, tenantId, lead, 'eligible', { actorId, reason });
        }
    }
    return { lead, consent, suppressed };
}

module.exports = {
    LEAD_COLUMNS, shapeLead, findLead, consentHistory, effectiveConsent, isSuppressed,
    setStage, openTask, closeTask, settle,
};
