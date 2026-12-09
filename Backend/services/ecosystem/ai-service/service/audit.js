'use strict';

async function log(q, { actorId = null, action, targetType = null, targetId = null, details = {} }) {
    await q.query(
        'INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [actorId, action, targetType, targetId === null ? null : String(targetId), JSON.stringify(details)],
    );
}

module.exports = { log };
