'use strict';
// What Baalvion's own staff need to look after a business: whether it is set up and whether
// its assistant is working. Counts only; no names, numbers or words of anyone who rang.
const { inWorkspace, transaction } = require('../db');
const { INDUSTRIES } = require('../domain/market');
const { notFound } = require('../utils/errors');
const compliance = require('./compliance');
const workspaces = require('./workspaces');
const subscriptions = require('./subscriptions');

const WEEK = `$2::timestamptz - interval '7 days'`;

async function facts(workspace, now) {
    const lines = await transaction({}, async (client) => (await client.query(
        'SELECT count(*)::int AS n FROM inbound_lines WHERE tenant_id = $1 AND removed_at IS NULL', [workspace.id],
    )).rows[0].n);

    return inWorkspace(workspace.id, async (client) => {
        const { rows: [has] } = await client.query(
            `SELECT
               EXISTS (SELECT 1 FROM agents WHERE tenant_id = $1 AND archived_at IS NULL AND published_version IS NOT NULL) AS agent,
               EXISTS (SELECT 1 FROM calendars WHERE tenant_id = $1 AND archived_at IS NULL AND agent_books) AS calendar,
               EXISTS (SELECT 1 FROM knowledge_documents WHERE tenant_id = $1 AND removed_at IS NULL AND in_use) AS knowledge`,
            [workspace.id],
        );
        const { rows: [week] } = await client.query(
            `SELECT
               (SELECT count(*)::int FROM calls WHERE tenant_id = $1 AND source = 'provider' AND direction = 'inbound' AND started_at > ${WEEK}) AS incoming,
               (SELECT count(*)::int FROM calls WHERE tenant_id = $1 AND source = 'provider' AND direction = 'outbound' AND started_at > ${WEEK}) AS outgoing,
               (SELECT count(*)::int FROM calls WHERE tenant_id = $1 AND source = 'provider' AND status = 'failed' AND started_at > ${WEEK}) AS failed,
               (SELECT count(*)::int FROM appointments WHERE tenant_id = $1 AND source = 'agent' AND created_at > ${WEEK}) AS booked,
               (SELECT count(*)::int FROM agent_actions WHERE tenant_id = $1 AND unanswered IS NOT NULL AND happened_at > ${WEEK}) AS unanswered`,
            [workspace.id, now],
        );
        const { rows: [waiting] } = await client.query(
            `SELECT
               count(*)::int AS messages,
               count(*) FILTER (WHERE urgent)::int AS urgent,
               min(created_at) FILTER (WHERE urgent) AS "oldestUrgent",
               (SELECT count(*)::int FROM appointments a WHERE a.tenant_id = $1 AND a.status = 'needs_new_time'
                  AND (SELECT status FROM reschedules r WHERE r.tenant_id = a.tenant_id AND r.appointment_id = a.id
                       ORDER BY created_at DESC LIMIT 1) = 'gave_up') AS "toRing"
             FROM call_messages WHERE tenant_id = $1 AND done_at IS NULL`,
            [workspace.id],
        );
        // A call still open after an hour is a report that never arrived, not a conversation.
        const { rows: live } = await client.query(
            `SELECT id, direction, status, started_at AS "startedAt" FROM calls
             WHERE tenant_id = $1 AND source = 'provider' AND status IN ('queued','ringing','in_progress')
               AND started_at > $2::timestamptz - interval '1 hour' ORDER BY started_at`,
            [workspace.id, now],
        );
        return {
            id: workspace.id,
            name: workspace.name,
            industry: workspace.industry,
            setup: {
                plan: await subscriptions.covered(client, workspace.id, now),
                agent: has.agent,
                knowledge: has.knowledge,
                calendar: has.calendar,
                number: lines > 0,
                approval: (await compliance.approvedUseCases(client, workspace, now)).length > 0,
            },
            week,
            waiting,
            live,
        };
    });
}

const sectors = () => Object.entries(INDUSTRIES).map(([id, { label }]) => ({ id, label }));

/** Every real business, one at a time under its own data rules. */
async function all(now = new Date()) {
    const ids = await transaction({ 'app.platform_review': 'on' }, async (client) => (await client.query(
        'SELECT id FROM workspaces WHERE NOT is_demo ORDER BY lower(name) LIMIT 500',
    )).rows.map((r) => r.id));
    const businesses = [];
    for (const id of ids) businesses.push(await facts(await workspaces.load(id), now));
    return { businesses, sectors: sectors() };
}

async function one(id, now = new Date()) {
    const workspace = await workspaces.load(id);
    if (workspace.isDemo) throw notFound('Workspace');
    return facts(workspace, now);
}

module.exports = { all, one, sectors };
