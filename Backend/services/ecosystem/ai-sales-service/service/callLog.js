'use strict';
const { STATUS_FOR } = require('../domain/call');

/**
 * Notes the result a person recorded for a phone attempt. A hand-dialled call gets its own
 * record, without a duration, since nobody timed it.
 */
const noteResult = (client, tenantId, actorId, attempt, { outcome, note }) => client.query(
    `INSERT INTO calls (tenant_id, lead_id, attempt_id, direction, source, phone_e164, status, outcome, note, handled_by, started_at)
     SELECT $1, l.id, $2, 'outbound', 'manual', l.phone_e164, $3, $4, $5, $6, $7
     FROM leads l WHERE l.tenant_id = $1 AND l.id = $8
     ON CONFLICT (tenant_id, attempt_id) WHERE attempt_id IS NOT NULL
     DO UPDATE SET outcome = EXCLUDED.outcome, note = EXCLUDED.note WHERE calls.outcome IS NULL`,
    [tenantId, attempt.id, STATUS_FOR[outcome], outcome, note, actorId, attempt.started_at, attempt.lead_id],
);

module.exports = { noteResult };
