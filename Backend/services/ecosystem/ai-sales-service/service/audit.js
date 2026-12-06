'use strict';

const record = (client, { tenantId, actorId, action, entityType, entityId, detail = {} }) => client.query(
    `INSERT INTO audit_events (tenant_id, actor_id, action, entity_type, entity_id, detail)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [tenantId, actorId, action, entityType, String(entityId), detail],
);

module.exports = { record };
