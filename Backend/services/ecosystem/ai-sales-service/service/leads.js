'use strict';
const { inWorkspace } = require('../db');
const { currentConsent, isFuture } = require('../domain/consent');
const { notFound, badRequest, conflict } = require('../utils/errors');
const audit = require('./audit');

const COLUMNS = 'id, full_name, phone_e164, email, source, notes, status, possible_duplicate_of, created_at, updated_at';

const shape = (r) => ({
    id: r.id,
    fullName: r.full_name,
    phone: r.phone_e164,
    email: r.email,
    source: r.source,
    notes: r.notes,
    status: r.status,
    possibleDuplicateOf: r.possible_duplicate_of,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
});

const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

const list = (tenantId, { search, projectId, page, pageSize }) => inWorkspace(tenantId, async (client) => {
    const params = [tenantId];
    const where = ['l.tenant_id = $1'];
    if (search) {
        params.push(`%${escapeLike(search)}%`);
        where.push(`(l.full_name ILIKE $${params.length} OR l.phone_e164 ILIKE $${params.length} OR l.email ILIKE $${params.length})`);
    }
    if (projectId) {
        params.push(projectId);
        where.push(`EXISTS (SELECT 1 FROM lead_projects p WHERE p.tenant_id = l.tenant_id AND p.lead_id = l.id AND p.project_id = $${params.length})`);
    }
    const filter = where.join(' AND ');
    const total = await client.query(`SELECT count(*)::int AS n FROM leads l WHERE ${filter}`, params);
    const { rows } = await client.query(
        `SELECT ${COLUMNS} FROM leads l WHERE ${filter}
         ORDER BY created_at DESC, id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, (page - 1) * pageSize],
    );
    return { items: rows.map(shape), total: total.rows[0].n, page, pageSize };
});

async function consentHistory(client, tenantId, leadId) {
    const { rows } = await client.query(
        `SELECT channel, action, source, evidence, captured_at, recorded_by, recorded_at
         FROM consent_records WHERE tenant_id = $1 AND lead_id = $2 ORDER BY captured_at, id`,
        [tenantId, leadId],
    );
    return rows;
}

async function load(client, tenantId, leadId) {
    const { rows } = await client.query(`SELECT ${COLUMNS} FROM leads WHERE tenant_id = $1 AND id = $2`, [tenantId, leadId]);
    if (!rows[0]) throw notFound('Lead');
    const projects = await client.query(
        `SELECT p.id, p.name FROM lead_projects lp JOIN projects p ON p.tenant_id = lp.tenant_id AND p.id = lp.project_id
         WHERE lp.tenant_id = $1 AND lp.lead_id = $2 ORDER BY lower(p.name)`,
        [tenantId, leadId],
    );
    const history = await consentHistory(client, tenantId, leadId);
    return { ...shape(rows[0]), projects: projects.rows, consent: currentConsent(history), consentHistory: history };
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
    await load(client, tenantId, leadId);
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
    return load(client, tenantId, leadId);
});

module.exports = { list, get, recordConsent, addConsent, consentHistory };
