'use strict';
const property = require('../../domain/property');
const { badRequest, conflict, notFound } = require('../../utils/errors');
const lifecycle = require('../lifecycle');
const { homesFor, FITS } = require('./matching');
const { inWorkspace, locked, note, todayIn, memberName } = require('./common');

const NEEDS = {
    configurations: 'configurations', budgetMin: 'budget_min', budgetMax: 'budget_max', currency: 'currency', area: 'area',
    timeline: 'timeline', financing: 'financing', purpose: 'purpose', callback: 'callback', nextStep: 'next_step', nextStepOn: 'next_step_on',
};
const PROFILE = `configurations, budget_min AS "budgetMin", budget_max AS "budgetMax", currency, area, timeline, financing,
    purpose, callback, next_step AS "nextStep", next_step_on::text AS "nextStepOn", updated_by AS "updatedBy", updated_at AS "updatedAt"`;
const HANDOFF = `h.id, h.lead_id AS "leadId", h.call_id AS "callId", h.reason, h.status, h.outcome,
    h.taken_by AS "takenBy", ${memberName('h.taken_by')} AS "takenByName", h.taken_at AS "takenAt",
    h.created_by AS "createdBy", h.created_at AS "createdAt", h.closed_at AS "closedAt"`;
// Buyers still being won. Those who bought, were lost or may not be contacted are left out.
const OPEN_STAGES = ['eligible', 'queued', 'contacting', 'connected', 'qualified', 'follow_up', 'visit_booked', 'visit_completed'];
const RANKED = 2000;

async function profileOf(client, tenantId, leadId) {
    const { rows: [row] } = await client.query(`SELECT ${PROFILE} FROM buyer_profiles WHERE tenant_id = $1 AND lead_id = $2`, [tenantId, leadId]);
    return row ?? null;
}

/** Records what a buyer said. Answers not given this time stay as they were; null clears one. */
async function writeNeeds(client, tenantId, actorId, leadId, fields) {
    const given = Object.keys(NEEDS).filter((k) => fields[k] !== undefined);
    const columns = given.map((k) => NEEDS[k]);
    const blank = { configurations: [], currency: 'INR', area: '', callback: '', nextStep: '' };
    const values = given.map((k) => fields[k] ?? blank[k] ?? null);
    try {
        await client.query(
            `INSERT INTO buyer_profiles (tenant_id, lead_id, updated_by${columns.map((c) => `, ${c}`).join('')})
             VALUES ($1, $2, $3${values.map((_, i) => `, $${i + 4}`).join('')})
             ON CONFLICT (tenant_id, lead_id) DO UPDATE SET updated_by = $3, updated_at = now()${columns.map((c) => `, ${c} = excluded.${c}`).join('')}`,
            [tenantId, leadId, actorId, ...values],
        );
    } catch (err) {
        if (err.code === '23514') throw badRequest('Check the budget: the lowest cannot be above the highest.');
        throw err;
    }
    await note(client, tenantId, actorId, 'buyer.needs', 'lead', leadId, { fields: given });
}

const saveNeeds = (workspace, actorId, leadId, fields) => locked(workspace, async (client, tenantId) => {
    await lifecycle.findLead(client, tenantId, leadId);
    await writeNeeds(client, tenantId, actorId, leadId, fields);
    return view(client, workspace, leadId);
});

async function view(client, workspace, leadId) {
    const tenantId = workspace.id;
    const lead = await lifecycle.findLead(client, tenantId, leadId);
    const profile = await profileOf(client, tenantId, leadId);
    const matches = profile ? await homesFor(client, tenantId, profile) : [];
    const { rows: handoffs } = await client.query(
        `SELECT ${HANDOFF} FROM handoffs h WHERE h.tenant_id = $1 AND h.lead_id = $2 ORDER BY h.created_at DESC LIMIT 20`,
        [tenantId, leadId],
    );
    const { rows: visits } = await client.query(
        `SELECT a.id, a.starts_at AS "startsAt", a.status, c.name AS "calendarName", a.source FROM appointments a
         JOIN calendars c ON c.tenant_id = a.tenant_id AND c.id = a.calendar_id
         WHERE a.tenant_id = $1 AND a.lead_id = $2 ORDER BY a.starts_at DESC LIMIT 20`,
        [tenantId, leadId],
    );
    const { rows: calls } = await client.query(
        `SELECT id, started_at AS "startedAt", direction, status, summary FROM calls
         WHERE tenant_id = $1 AND lead_id = $2 ORDER BY started_at DESC LIMIT 10`,
        [tenantId, leadId],
    );
    const fitting = profile?.budgetMax ? matches.length : 0;
    return { profile, score: property.score({ stage: lead.stage, profile, matches: fitting }), matches, handoffs, visits, calls };
}

const get = (workspace, leadId) => inWorkspace(workspace.id, (client) => view(client, workspace, leadId));

/** Open buyers, the most promising first, each with the reasons for its place. */
async function ranked(client, tenantId, limit) {
    const { rows } = await client.query(
        `SELECT l.id, l.full_name AS "fullName", l.phone_e164 AS phone, l.email, l.source, l.status AS stage,
                b.configurations, b.budget_max AS "budgetMax", b.currency, b.timeline, b.financing,
                b.next_step AS "nextStep", b.next_step_on::text AS "nextStepOn",
                EXISTS (SELECT 1 FROM enquiries e WHERE e.tenant_id = l.tenant_id AND e.lead_id = l.id AND e.received_at > now() - interval '3 days') AS fresh,
                CASE WHEN b.budget_max IS NULL THEN 0 ELSE
                  (SELECT count(*) FROM units u WHERE u.tenant_id = l.tenant_id AND ${FITS})::int END AS matches
         FROM leads l LEFT JOIN buyer_profiles b ON b.tenant_id = l.tenant_id AND b.lead_id = l.id
         WHERE l.tenant_id = $1 AND l.status = ANY($2) ORDER BY l.updated_at DESC LIMIT ${RANKED}`,
        [tenantId, OPEN_STAGES],
    );
    return rows
        .map(({ matches, fresh, ...lead }) => ({ ...lead, matches, score: property.score({ stage: lead.stage, profile: lead, matches, fresh }) }))
        .filter((lead) => lead.score.points > 0)
        .sort((a, b) => b.score.points - a.score.points)
        .slice(0, limit);
}

const priority = (workspace) => inWorkspace(workspace.id, (client) => ranked(client, workspace.id, 100));

/** Opens a handover inside an open transaction. One buyer waits only once. */
async function openHandoff(client, tenantId, actorId, leadId, { reason, callId = null }) {
    const { rows: [made] } = await client.query(
        `INSERT INTO handoffs (tenant_id, lead_id, call_id, reason, created_by) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (tenant_id, lead_id) WHERE status <> 'done' DO NOTHING RETURNING id`,
        [tenantId, leadId, callId, reason, actorId],
    );
    if (made) await note(client, tenantId, actorId, 'handoff.opened', 'lead', leadId);
    return made?.id ?? null;
}

const handoffs = {
    open: (workspace, actorId, leadId, fields) => locked(workspace, async (client, tenantId) => {
        await lifecycle.findLead(client, tenantId, leadId);
        if (!await openHandoff(client, tenantId, actorId, leadId, fields)) throw conflict('This buyer is already waiting for, or with, a salesperson.');
        return view(client, workspace, leadId);
    }),

    /** Everything a salesperson needs before ringing: who is waiting and why. */
    list: (workspace) => inWorkspace(workspace.id, async (client) => (await client.query(
        `SELECT ${HANDOFF}, l.full_name AS "fullName", l.phone_e164 AS phone, l.status AS stage
         FROM handoffs h JOIN leads l ON l.tenant_id = h.tenant_id AND l.id = h.lead_id
         WHERE h.tenant_id = $1 AND (h.status <> 'done' OR h.closed_at > now() - interval '7 days')
         ORDER BY array_position(ARRAY['open','taken','done'], h.status), h.created_at LIMIT 200`,
        [workspace.id],
    )).rows),

    take: (workspace, actorId, id) => locked(workspace, async (client, tenantId) => {
        const { rowCount } = await client.query(
            `UPDATE handoffs SET status = 'taken', taken_by = $3, taken_at = now() WHERE tenant_id = $1 AND id = $2 AND status = 'open'`,
            [tenantId, id, actorId],
        );
        if (!rowCount) throw conflict('Somebody else has taken this buyer, or the handover is closed.');
        await note(client, tenantId, actorId, 'handoff.taken', 'handoff', id);
        return { id };
    }),

    finish: (workspace, actorId, id, { outcome }) => locked(workspace, async (client, tenantId) => {
        const { rows: [row] } = await client.query(
            `SELECT status, taken_by AS "takenBy" FROM handoffs WHERE tenant_id = $1 AND id = $2`, [tenantId, id],
        );
        if (!row) throw notFound('Handover');
        if (row.status === 'done') throw conflict('This handover is already closed.');
        if (workspace.role === 'sales' && row.takenBy !== actorId) throw conflict('Take this buyer before closing the handover.');
        await client.query(
            `UPDATE handoffs SET status = 'done', outcome = $3, closed_by = $4, closed_at = now() WHERE tenant_id = $1 AND id = $2`,
            [tenantId, id, outcome, actorId],
        );
        await note(client, tenantId, actorId, 'handoff.closed', 'handoff', id);
        return { id };
    }),
};

/** Next steps the team wrote down for today or earlier. */
async function stepsDue(client, workspace, now) {
    const { rows } = await client.query(
        `SELECT l.id AS "leadId", l.full_name AS "fullName", l.phone_e164 AS phone, b.next_step AS "nextStep", b.next_step_on::text AS "nextStepOn"
         FROM buyer_profiles b JOIN leads l ON l.tenant_id = b.tenant_id AND l.id = b.lead_id
         WHERE b.tenant_id = $1 AND b.next_step <> '' AND b.next_step_on <= $2 AND l.status = ANY($3)
         ORDER BY b.next_step_on LIMIT 20`,
        [workspace.id, todayIn(workspace, now), OPEN_STAGES],
    );
    return rows;
}

module.exports = { get, saveNeeds, writeNeeds, priority, ranked, handoffs, openHandoff, stepsDue, profileOf };
