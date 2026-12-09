'use strict';
const db = require('../models');

const record = (req, { action, targetType, targetId, before = null, after = null, note = null }, transaction) =>
    db.AuditEvent.create({
        actor_id: String(req.auth.userId),
        actor_role: req.staff.role,
        action,
        target_type: targetType,
        target_id: String(targetId),
        before,
        after,
        note,
    }, { transaction });

module.exports = { record };
