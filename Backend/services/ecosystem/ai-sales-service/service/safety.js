'use strict';
const alerts = require('./alerts');
const audit = require('./audit');

/**
 * Puts an urgent message in front of the staff when a call used warning words, unless the
 * call already has one. Called inside the transaction that holds the workspace lock.
 */
async function raise(client, workspace, call, said, now) {
    const { rowCount } = await client.query(
        'SELECT 1 FROM call_messages WHERE tenant_id = $1 AND call_id = $2 AND urgent', [workspace.id, call.id],
    );
    if (rowCount) return;
    const body = `Words on this call may mean something urgent. Please check it now. Heard: “${said.slice(0, 600)}”`;
    const { rows: [saved] } = await client.query(
        `INSERT INTO call_messages (tenant_id, call_id, person_name, phone_e164, body, urgent, created_at)
         VALUES ($1, $2, '', $3, $4, true, $5) RETURNING id`,
        [workspace.id, call.id, call.phone, body, now],
    );
    await alerts.queue(client, workspace, saved.id, now);
    await audit.record(client, { tenantId: workspace.id, actorId: 'agent', action: 'safety.raised', entityType: 'call', entityId: call.id });
}

module.exports = { raise };
