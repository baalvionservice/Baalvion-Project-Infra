'use strict';
const { inWorkspace } = require('../db');
const { notFound } = require('../utils/errors');
const audit = require('./audit');

const COLUMNS = `m.id, m.call_id AS "callId", m.person_name AS name, m.phone_e164 AS phone, m.body, m.urgent,
    m.created_at AS "takenAt", m.done_at AS "doneAt",
    (SELECT CASE WHEN bool_or(a.status = 'sent') THEN 'sent' WHEN bool_or(a.status = 'failed') THEN 'failed'
                 WHEN bool_or(a.status IN ('waiting','sending')) THEN 'waiting' END
     FROM message_alerts a WHERE a.tenant_id = m.tenant_id AND a.message_id = m.id) AS alert`;

/** Everything still waiting, urgent first, then what was dealt with lately. */
const list = (workspace) => inWorkspace(workspace.id, async (client) => ({
    open: (await client.query(
        `SELECT ${COLUMNS} FROM call_messages m WHERE tenant_id = $1 AND done_at IS NULL ORDER BY urgent DESC, created_at DESC LIMIT 200`,
        [workspace.id],
    )).rows,
    done: (await client.query(
        `SELECT ${COLUMNS} FROM call_messages m WHERE tenant_id = $1 AND done_at IS NOT NULL ORDER BY done_at DESC LIMIT 20`,
        [workspace.id],
    )).rows,
}));

const setDone = (workspace, actorId, id, done) => inWorkspace(workspace.id, async (client) => {
    const { rows } = await client.query(
        `UPDATE call_messages m SET done_at = CASE WHEN $3 THEN now() END, done_by = CASE WHEN $3 THEN $4 END
         WHERE tenant_id = $1 AND id = $2 RETURNING ${COLUMNS}`,
        [workspace.id, id, done, actorId],
    );
    if (!rows[0]) throw notFound('Message');
    await audit.record(client, { tenantId: workspace.id, actorId, action: done ? 'message.done' : 'message.reopened', entityType: 'message', entityId: id });
    return rows[0];
});

module.exports = { list, setDone };
