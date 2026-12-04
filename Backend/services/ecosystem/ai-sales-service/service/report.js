'use strict';
const { inWorkspace } = require('../db');
const slots = require('../domain/slots');

const GAP_DAYS = 7;

/** What still needs a person, whatever day is being looked at. */
async function attention(client, tenantId) {
    const { rows: [row] } = await client.query(
        `SELECT
           (SELECT count(*)::int FROM knowledge_documents WHERE tenant_id = $1 AND removed_at IS NULL AND to_check) AS "toCheck",
           (SELECT count(*)::int FROM call_messages WHERE tenant_id = $1 AND done_at IS NULL) AS messages,
           (SELECT count(*)::int FROM call_messages WHERE tenant_id = $1 AND done_at IS NULL AND urgent) AS urgent,
           (SELECT count(*)::int FROM appointments WHERE tenant_id = $1 AND status = 'needs_new_time') AS "needNewTime",
           (SELECT count(*)::int FROM appointments a WHERE a.tenant_id = $1 AND a.status = 'needs_new_time'
              AND (SELECT status FROM reschedules r WHERE r.tenant_id = a.tenant_id AND r.appointment_id = a.id
                   ORDER BY created_at DESC LIMIT 1) = 'gave_up') AS "toRingYourself"`,
        [tenantId],
    );
    return row;
}

/** One day on the business's own clock. Every figure is counted from stored records. */
const day = (workspace, date) => inWorkspace(workspace.id, async (client) => {
    const params = [workspace.id, workspace.timezone, date];
    const on = (column) => `(${column} AT TIME ZONE $2)::date = $3::date`;

    const { rows: [totals] } = await client.query(
        `SELECT
           count(*) FILTER (WHERE source = 'provider' AND direction = 'inbound')::int AS "incoming",
           count(*) FILTER (WHERE source = 'provider' AND direction = 'inbound' AND (answered_at IS NOT NULL OR status = 'completed'))::int AS "incomingAnswered",
           count(*) FILTER (WHERE source = 'provider' AND direction = 'outbound')::int AS "outgoing",
           count(*) FILTER (WHERE source = 'provider' AND direction = 'outbound' AND (answered_at IS NOT NULL OR status = 'completed'))::int AS "outgoingAnswered",
           count(*) FILTER (WHERE source = 'manual')::int AS "byHand",
           coalesce(sum(duration_seconds) FILTER (WHERE source = 'provider' AND status = 'completed'), 0)::int AS "talkSeconds",
           count(*) FILTER (WHERE source = 'provider' AND status = 'completed' AND duration_seconds IS NULL)::int AS "unmeasured"
         FROM calls WHERE tenant_id = $1 AND ${on('started_at')}`,
        params,
    );
    const { rows: [booked] } = await client.query(
        `SELECT count(*) FILTER (WHERE source = 'agent')::int AS "byAssistant", count(*) FILTER (WHERE source = 'desk')::int AS "byStaff"
         FROM appointments WHERE tenant_id = $1 AND ${on('created_at')}`,
        params,
    );
    const { rows: [acted] } = await client.query(
        `SELECT count(*) FILTER (WHERE tool = 'move_appointment' AND ok)::int AS moved,
                count(*) FILTER (WHERE tool = 'cancel_appointment' AND ok)::int AS cancelled,
                count(*) FILTER (WHERE tool = 'take_message' AND ok)::int AS messages,
                count(*) FILTER (WHERE tool = 'stop_calling' AND ok)::int AS stopped
         FROM agent_actions WHERE tenant_id = $1 AND ${on('happened_at')}`,
        params,
    );
    const { rows: calls } = await client.query(
        `SELECT c.id, c.started_at AS "startedAt", c.direction, c.source, c.status, c.phone_e164 AS phone, c.summary,
                coalesce(l.full_name, ap.person_name) AS name,
                coalesce((SELECT json_agg(x.summary ORDER BY x.happened_at) FROM agent_actions x
                          WHERE x.tenant_id = c.tenant_id AND x.call_id = c.id AND x.summary IS NOT NULL), '[]') AS did
         FROM calls c
         LEFT JOIN leads l ON l.tenant_id = c.tenant_id AND l.id = c.lead_id
         LEFT JOIN appointments ap ON ap.tenant_id = c.tenant_id AND ap.id = c.appointment_id
         WHERE c.tenant_id = $1 AND ${on('c.started_at')} ORDER BY c.started_at DESC LIMIT 100`,
        params,
    );
    const { rows: unanswered } = await client.query(
        `SELECT min(unanswered) AS question, count(*)::int AS times, max(happened_at) AS "lastAsked"
         FROM agent_actions WHERE tenant_id = $1 AND unanswered IS NOT NULL
           AND (happened_at AT TIME ZONE $2)::date BETWEEN $3::date - ${GAP_DAYS - 1} AND $3::date
         GROUP BY lower(trim(trailing ' ?.!' FROM unanswered)) ORDER BY times DESC, "lastAsked" DESC LIMIT 20`,
        params,
    );
    const next = slots.addDays(date, 1);
    const { rows: coming } = await client.query(
        `SELECT a.id, a.person_name AS name, c.name AS "calendarName", a.starts_at AS "startsAt", a.source
         FROM appointments a JOIN calendars c ON c.tenant_id = a.tenant_id AND c.id = a.calendar_id
         WHERE a.tenant_id = $1 AND a.status = 'booked' AND ${on('a.starts_at')} ORDER BY a.starts_at LIMIT 200`,
        [workspace.id, workspace.timezone, next],
    );
    return { day: date, totals, booked, acted, calls, unanswered, unansweredDays: GAP_DAYS, nextDay: next, coming, attention: await attention(client, workspace.id) };
});

const now = (workspace) => inWorkspace(workspace.id, (client) => attention(client, workspace.id));

module.exports = { day, now };
