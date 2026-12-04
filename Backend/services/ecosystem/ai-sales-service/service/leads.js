'use strict';
const { inWorkspace } = require('../db');
const { isFuture } = require('../domain/consent');
const { isTimeZone } = require('../domain/contactWindow');
const { badRequest, conflict } = require('../utils/errors');
const { lockWorkspace } = require('./lock');
const lifecycle = require('./lifecycle');
const audit = require('./audit');

const { LEAD_COLUMNS, shapeLead } = lifecycle;

const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

const list = (tenantId, { search, projectId, stage, review, page, pageSize }) => inWorkspace(tenantId, async (client) => {
    const params = [tenantId];
    const where = ['l.tenant_id = $1'];
    if (review) {
        params.push(review);
        where.push(`l.duplicate_review = $${params.length}`);
    }
    if (search) {
        params.push(`%${escapeLike(search)}%`);
        where.push(`(l.full_name ILIKE $${params.length} OR l.phone_e164 ILIKE $${params.length} OR l.email ILIKE $${params.length})`);
    }
    if (projectId) {
        params.push(projectId);
        where.push(`EXISTS (SELECT 1 FROM lead_projects p WHERE p.tenant_id = l.tenant_id AND p.lead_id = l.id AND p.project_id = $${params.length})`);
    }
    if (stage) {
        params.push(stage);
        where.push(`l.status = $${params.length}`);
    }
    const filter = where.join(' AND ');
    const total = await client.query(`SELECT count(*)::int AS n FROM leads l WHERE ${filter}`, params);
    const { rows } = await client.query(
        `SELECT ${LEAD_COLUMNS} FROM leads l WHERE ${filter}
         ORDER BY created_at DESC, id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, (page - 1) * pageSize],
    );
    return { items: rows.map(shapeLead), total: total.rows[0].n, page, pageSize };
});

async function load(client, tenantId, leadId) {
    const lead = await lifecycle.findLead(client, tenantId, leadId);
    const projects = await client.query(
        `SELECT p.id, p.name FROM lead_projects lp JOIN projects p ON p.tenant_id = lp.tenant_id AND p.id = lp.project_id
         WHERE lp.tenant_id = $1 AND lp.lead_id = $2 ORDER BY lower(p.name)`,
        [tenantId, leadId],
    );
    const stages = await client.query(
        `SELECT from_stage AS "from", to_stage AS "to", reason, actor_id AS "actorId", created_at AS "at"
         FROM lead_events WHERE tenant_id = $1 AND lead_id = $2 ORDER BY id`,
        [tenantId, leadId],
    );
    return {
        ...lead,
        projects: projects.rows,
        consent: await lifecycle.effectiveConsent(client, tenantId, lead),
        consentHistory: await lifecycle.consentHistory(client, tenantId, leadId),
        stageHistory: stages.rows,
        openTask: await lifecycle.openTask(client, tenantId, leadId),
    };
}

const get = (tenantId, leadId) => inWorkspace(tenantId, (client) => load(client, tenantId, leadId));

/** Appends one consent fact. Returns false when exactly that fact is already on file. */
async function addConsent(client, tenantId, leadId, actorId, { channel, action, source, evidence = null, capturedAt }) {
    const { rowCount } = await client.query(
        `INSERT INTO consent_records (tenant_id, lead_id, channel, action, source, evidence, captured_at, recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT DO NOTHING`,
        [tenantId, leadId, channel, action, source, evidence, capturedAt, actorId],
    );
    return rowCount === 1;
}

const recordConsent = (tenantId, actorId, leadId, input) => inWorkspace(tenantId, async (client) => {
    await lockWorkspace(client, tenantId);
    const lead = await lifecycle.findLead(client, tenantId, leadId);
    const capturedAt = input.capturedAt ? new Date(input.capturedAt) : new Date();
    if (isFuture(capturedAt)) throw badRequest('Consent cannot be dated in the future.');
    if (input.action === 'granted' && !input.evidence) {
        throw badRequest('Say how consent was given (evidence) before recording it.');
    }
    const added = await addConsent(client, tenantId, leadId, actorId, { ...input, capturedAt });
    if (!added) throw conflict('That consent record is already on file.');
    await audit.record(client, {
        tenantId, actorId, action: 'consent.recorded', entityType: 'lead', entityId: leadId,
        detail: { channel: input.channel, action: input.action },
    });
    const context = { actorId, reason: `${input.channel} consent ${input.action}` };
    await lifecycle.settle(client, tenantId, leadId, context);
    // An email opt-out follows the address, so other records sharing it must settle too.
    if (input.channel === 'email' && lead.email) {
        const others = await client.query(
            'SELECT id FROM leads WHERE tenant_id = $1 AND email = $2 AND id <> $3', [tenantId, lead.email, leadId],
        );
        for (const other of others.rows) await lifecycle.settle(client, tenantId, other.id, context);
    }
    return load(client, tenantId, leadId);
});

const update = (tenantId, actorId, leadId, { timezone }) => inWorkspace(tenantId, async (client) => {
    await lockWorkspace(client, tenantId);
    await lifecycle.findLead(client, tenantId, leadId);
    if (timezone && !isTimeZone(timezone)) throw badRequest('That is not a known time zone.');
    await client.query(
        'UPDATE leads SET timezone = $3, updated_at = now() WHERE tenant_id = $1 AND id = $2', [tenantId, leadId, timezone],
    );
    await audit.record(client, { tenantId, actorId, action: 'lead.updated', entityType: 'lead', entityId: leadId });
    return load(client, tenantId, leadId);
});

module.exports = { list, get, update, recordConsent, addConsent };
