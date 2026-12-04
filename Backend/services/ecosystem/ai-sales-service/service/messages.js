'use strict';
const { inWorkspace } = require('../db');
const { notFound } = require('../utils/errors');
const audit = require('./audit');

const COLUMNS = `id, call_id AS "callId", person_name AS name, phone_e164 AS phone, body, urgent,
    created_at AS "takenAt", done_at AS "doneAt"`;

/** Everything still waiting, urgent first, then what was dealt with lately. */
const list = (workspace) => inWorkspace(workspace.id, async (client) => ({
    open: (await client.query(
        `SELECT ${COLUMNS} FROM call_messages WHERE tenant_id = $1 AND done_at IS NULL ORDER BY urgent DESC, created_at DESC LIMIT 200`,
        [workspace.id],
    )).rows,
    done: (await client.query(
        `SELECT ${COLUMNS} FROM call_messages WHERE tenant_id = $1 AND done_at IS NOT NULL ORDER BY done_at DESC LIMIT 20`,
        [workspace.id],
    )).rows,
}));

const setDone = (workspace, actorId, id, done) => inWorkspace(workspace.id, async (client) => {
    const { rows } = await client.query(
        `UPDATE call_messages SET done_at = CASE WHEN $3 THEN now() END, done_by = CASE WHEN $3 THEN $4 END
         WHERE tenant_id = $1 AND id = $2 RETURNING ${COLUMNS}`,
        [workspace.id, id, done, actorId],
    );
    if (!rows[0]) throw notFound('Message');
    await audit.record(client, { tenantId: workspace.id, actorId, action: done ? 'message.done' : 'message.reopened', entityType: 'message', entityId: id });
    return rows[0];
});

module.exports = { list, setDone };
