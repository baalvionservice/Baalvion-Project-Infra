'use strict';
const { inWorkspace } = require('../db');
const { normalizePhone } = require('../domain/phone');
const { badRequest, conflict, notFound } = require('../utils/errors');
const { lockWorkspace } = require('./lock');
const lifecycle = require('./lifecycle');
const suppressions = require('./suppressions');
const audit = require('./audit');

const COLUMNS = `id, lead_id AS "leadId", phone_e164 AS phone, email, description, status, resolution,
    received_at AS "receivedAt", resolved_at AS "resolvedAt"`;

const list = (workspace) => inWorkspace(workspace.id, async (client) => (await client.query(
    `SELECT ${COLUMNS} FROM complaints WHERE tenant_id = $1 ORDER BY (status = 'open') DESC, received_at DESC LIMIT 200`,
    [workspace.id],
)).rows);

/** Records a complaint and, unless told otherwise, stops contact with that person at once. */
const add = (workspace, actorId, { leadId = null, phone = null, description, stopContact = true }) => inWorkspace(workspace.id, async (client) => {
    const tenantId = workspace.id;
    await lockWorkspace(client, tenantId);
    const lead = leadId ? await lifecycle.findLead(client, tenantId, leadId) : null;
    let number = lead?.phone ?? null;
    if (!lead) {
        const parsed = normalizePhone(phone, workspace.defaultCallingCode);
        if (!parsed.ok) throw badRequest('Give the lead or a usable phone number.');
        number = parsed.e164;
    }
    const { rows: [made] } = await client.query(
        `INSERT INTO complaints (tenant_id, lead_id, phone_e164, email, description, recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLUMNS}`,
        [tenantId, leadId, number, lead?.email ?? null, description, actorId],
    );
    await audit.record(client, {
        tenantId, actorId, action: 'complaint.received', entityType: 'complaint', entityId: made.id, detail: { stopContact },
    });
    if (stopContact) {
        for (const entry of [{ kind: 'phone', value: number }, { kind: 'email', value: lead?.email }]) {
            if (entry.value) await suppressions.insert(client, tenantId, actorId, { ...entry, reason: 'complaint received' });
        }
    }
    return made;
});

const resolve = (workspace, actorId, complaintId, { resolution }) => inWorkspace(workspace.id, async (client) => {
    const tenantId = workspace.id;
    const { rows } = await client.query(
        `UPDATE complaints SET status = 'resolved', resolution = $3, resolved_by = $4, resolved_at = now()
         WHERE tenant_id = $1 AND id = $2 AND status = 'open' RETURNING ${COLUMNS}`,
        [tenantId, complaintId, resolution, actorId],
    );
    if (!rows[0]) {
        const known = await client.query('SELECT 1 FROM complaints WHERE tenant_id = $1 AND id = $2', [tenantId, complaintId]);
        if (!known.rowCount) throw notFound('Complaint');
        throw conflict('This complaint is already resolved.');
    }
    await audit.record(client, { tenantId, actorId, action: 'complaint.resolved', entityType: 'complaint', entityId: complaintId });
    return rows[0];
});

module.exports = { list, add, resolve };
