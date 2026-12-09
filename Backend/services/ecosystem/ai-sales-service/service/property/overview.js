'use strict';
const buyers = require('./buyers');
const deals = require('./deals');
const { inWorkspace, todayIn } = require('./common');

const SHOWN = 6;

/** What a sales office needs to see first. */
const overview = (workspace, now = new Date()) => inWorkspace(workspace.id, async (client) => {
    const params = [workspace.id];
    const { rows: [homes] } = await client.query(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE status = 'available')::int AS available,
                count(*) FILTER (WHERE status = 'available' AND approved_at IS NOT NULL)::int AS quotable,
                count(*) FILTER (WHERE status = 'held')::int AS held,
                count(*) FILTER (WHERE status = 'booked')::int AS booked,
                count(*) FILTER (WHERE status = 'sold')::int AS sold
         FROM units WHERE tenant_id = $1`,
        params,
    );
    const { rows: [waiting] } = await client.query(
        `SELECT count(*) FILTER (WHERE status = 'open')::int AS open, count(*) FILTER (WHERE status = 'taken')::int AS taken
         FROM handoffs WHERE tenant_id = $1`,
        params,
    );
    const { rows: active } = await client.query(
        `SELECT ${deals.DEAL} ${deals.FROM} WHERE d.tenant_id = $1 AND d.status IN ('held','booked','agreement') ORDER BY d.hold_until NULLS LAST, d.created_at LIMIT 200`,
        params,
    );
    const requests = await deals.openRequests(client, workspace.id);
    const today = todayIn(workspace, now);
    return {
        homes,
        handoffs: waiting,
        priority: await buyers.ranked(client, workspace.id, SHOWN),
        stepsDue: await buyers.stepsDue(client, workspace, now),
        deals: active.map(deals.shaped(workspace, now)),
        requests: { open: requests.length, overdue: requests.filter((r) => r.dueOn && r.dueOn < today).length },
    };
});

/** How far the buyers from each source have come. Each figure counts people, once. */
const sources = (workspace) => inWorkspace(workspace.id, async (client) => (await client.query(
    `SELECT coalesce(nullif(trim(l.source), ''), 'Not recorded') AS source,
            count(*)::int AS buyers,
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM lead_events e WHERE e.tenant_id = l.tenant_id AND e.lead_id = l.id
                AND e.to_stage IN ('connected','qualified','follow_up','visit_booked','visit_completed','won')
                AND e.reason <> 'attempt limit reached'))::int AS "spokenTo",
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM appointments a WHERE a.tenant_id = l.tenant_id AND a.lead_id = l.id
                AND a.status <> 'cancelled'))::int AS "visitBooked",
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM appointments a WHERE a.tenant_id = l.tenant_id AND a.lead_id = l.id
                AND a.status = 'attended'))::int AS visited,
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM deals d WHERE d.tenant_id = l.tenant_id AND d.lead_id = l.id
                AND d.status IN ('booked','agreement','completed')))::int AS bought
     FROM leads l WHERE l.tenant_id = $1 GROUP BY 1 ORDER BY buyers DESC, 1 LIMIT 100`,
    [workspace.id],
)).rows);

/** What each member of the team has done. Counts only, for the whole time the business has used the product. */
const team = (workspace) => inWorkspace(workspace.id, async (client) => (await client.query(
    `SELECT m.user_id AS "userId", coalesce(m.display_name, 'Team member') AS name, m.role,
            (SELECT count(*)::int FROM handoffs h WHERE h.tenant_id = m.tenant_id AND h.taken_by = m.user_id) AS taken,
            (SELECT count(*)::int FROM handoffs h WHERE h.tenant_id = m.tenant_id AND h.closed_by = m.user_id) AS closed,
            (SELECT count(*)::int FROM appointments a WHERE a.tenant_id = m.tenant_id AND a.created_by = m.user_id) AS "visitsBooked",
            (SELECT count(*)::int FROM deals d WHERE d.tenant_id = m.tenant_id AND d.created_by = m.user_id) AS holds,
            (SELECT count(*)::int FROM deals d WHERE d.tenant_id = m.tenant_id AND d.created_by = m.user_id
                AND d.status IN ('booked','agreement','completed')) AS booked,
            (SELECT count(*)::int FROM service_requests r WHERE r.tenant_id = m.tenant_id AND r.closed_by = m.user_id) AS "requestsDone"
     FROM workspace_members m WHERE m.tenant_id = $1 ORDER BY booked DESC, taken DESC, lower(coalesce(m.display_name, '')) LIMIT 100`,
    [workspace.id],
)).rows);

module.exports = { overview, sources, team };
