'use strict';

const record = (client, actorId, action, entityId, detail = {}) => client.query(
    'INSERT INTO sales_events (actor_id, action, entity_id, detail) VALUES ($1, $2, $3, $4)',
    [actorId, action, String(entityId), detail],
);

module.exports = { record };
