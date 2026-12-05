'use strict';
const { inWorkspace } = require('../../db');
const slots = require('../../domain/slots');
const audit = require('../audit');
const { lockWorkspace } = require('../lock');

const locked = (workspace, fn) => inWorkspace(workspace.id, async (client) => {
    await lockWorkspace(client, workspace.id);
    return fn(client, workspace.id);
});

const note = (client, tenantId, actorId, action, entityType, entityId, detail = {}) => audit.record(client, {
    tenantId, actorId, action, entityType, entityId, detail,
});

const todayIn = (workspace, now) => slots.localDate(now, workspace.timezone);

/** A colleague's name for a user id, or null when they never gave one. */
const memberName = (column) => `(SELECT display_name FROM workspace_members m WHERE m.tenant_id = $1 AND m.user_id = ${column})`;

module.exports = { inWorkspace, locked, note, todayIn, memberName };
