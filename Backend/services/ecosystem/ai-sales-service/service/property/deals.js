'use strict';
const property = require('../../domain/property');
const { badRequest, conflict, notFound } = require('../../utils/errors');
const lifecycle = require('../lifecycle');
const inventory = require('./inventory');
const { inWorkspace, locked, note, todayIn } = require('./common');

const DEAL = `d.id, d.lead_id AS "leadId", l.full_name AS "fullName", l.phone_e164 AS phone,
    d.unit_id AS "unitId", u.code, u.configuration, p.name AS "projectName", u.price AS "listPrice",
    d.status, d.hold_until::text AS "holdUntil", d.agreed_price AS "agreedPrice", d.currency,
    d.token_amount AS "tokenAmount", d.token_reference AS "tokenReference", d.token_on::text AS "tokenOn",
    d.checklist, d.cancel_reason AS "cancelReason", d.created_at AS "createdAt"`;
const FROM = `FROM deals d
    JOIN leads l ON l.tenant_id = d.tenant_id AND l.id = d.lead_id
    JOIN units u ON u.tenant_id = d.tenant_id AND u.id = d.unit_id
    JOIN projects p ON p.tenant_id = u.tenant_id AND p.id = u.project_id`;
const REQUEST = `r.id, r.deal_id AS "dealId", r.kind, r.detail, r.due_on::text AS "dueOn", r.status, r.resolution,
    r.created_at AS "createdAt", r.closed_at AS "closedAt"`;
const WON_FROM = ['new', 'consent_pending', 'eligible', 'queued', 'contacting', 'connected', 'qualified', 'follow_up', 'visit_booked', 'visit_completed', 'lost'];

async function find(client, tenantId, id) {
    const { rows: [row] } = await client.query(`SELECT ${DEAL} ${FROM} WHERE d.tenant_id = $1 AND d.id = $2`, [tenantId, id]);
    if (!row) throw notFound('Booking');
    return row;
}

const setUnit = (client, tenantId, unitId, status) => client.query(
    'UPDATE units SET status = $3, updated_at = now() WHERE tenant_id = $1 AND id = $2', [tenantId, unitId, status],
);

const shaped = (workspace, now) => (deal) => ({
    ...deal, holdExpired: deal.status === 'held' && deal.holdUntil !== null && deal.holdUntil < todayIn(workspace, now),
});

const list = (workspace, { leadId = null } = {}, now = new Date()) => inWorkspace(workspace.id, async (client) => (await client.query(
    `SELECT ${DEAL} ${FROM} WHERE d.tenant_id = $1 AND ($2::uuid IS NULL OR d.lead_id = $2)
     ORDER BY array_position(ARRAY['held','booked','agreement','completed','cancelled'], d.status), d.created_at DESC LIMIT 500`,
    [workspace.id, leadId],
)).rows.map(shaped(workspace, now)));

const get = (workspace, id, now = new Date()) => inWorkspace(workspace.id, async (client) => {
    const deal = shaped(workspace, now)(await find(client, workspace.id, id));
    const { rows: requests } = await client.query(
        `SELECT ${REQUEST} FROM service_requests r WHERE r.tenant_id = $1 AND r.deal_id = $2 ORDER BY r.status DESC, r.due_on NULLS LAST, r.created_at`,
        [workspace.id, id],
    );
    return { ...deal, requests };
});

const hold = (workspace, actorId, leadId, { unitId, holdUntil }, now = new Date()) => locked(workspace, async (client, tenantId) => {
    await lifecycle.findLead(client, tenantId, leadId);
    const unit = await inventory.unit(client, tenantId, unitId);
    if (unit.status !== 'available' || unit.inDeal) throw conflict('That home is no longer free.');
    if (holdUntil < todayIn(workspace, now)) throw badRequest('The hold cannot end before today.');
    const { rows: [made] } = await client.query(
        `INSERT INTO deals (tenant_id, lead_id, unit_id, hold_until, currency, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [tenantId, leadId, unitId, holdUntil, unit.currency, actorId],
    );
    await setUnit(client, tenantId, unitId, 'held');
    await note(client, tenantId, actorId, 'deal.held', 'deal', made.id, { holdUntil });
    return find(client, tenantId, made.id);
});

const money = (workspace, actorId, id, fields, now = new Date()) => locked(workspace, async (client, tenantId) => {
    const deal = await find(client, tenantId, id);
    if (deal.status === 'cancelled') throw conflict('This booking was cancelled.');
    if (fields.tokenOn && fields.tokenOn > todayIn(workspace, now)) throw badRequest('The day the money came in cannot be in the future.');
    if (Boolean(fields.tokenAmount) !== Boolean(fields.tokenOn)) throw badRequest('Give both the token amount and the day it came in.');
    await client.query(
        `UPDATE deals SET agreed_price = $3, token_amount = $4, token_reference = $5, token_on = $6, updated_at = now()
         WHERE tenant_id = $1 AND id = $2`,
        [tenantId, id, fields.agreedPrice, fields.tokenAmount, fields.tokenReference, fields.tokenOn],
    );
    await note(client, tenantId, actorId, 'deal.money', 'deal', id);
    return find(client, tenantId, id);
});

const tick = (workspace, actorId, id, { item, done }) => locked(workspace, async (client, tenantId) => {
    const deal = await find(client, tenantId, id);
    if (deal.status === 'cancelled') throw conflict('This booking was cancelled.');
    const items = property.CHECKLIST.filter((c) => (c === item ? done : deal.checklist.includes(c)));
    await client.query('UPDATE deals SET checklist = $3, updated_at = now() WHERE tenant_id = $1 AND id = $2', [tenantId, id, items]);
    await note(client, tenantId, actorId, 'deal.checklist', 'deal', id, { item, done });
    return find(client, tenantId, id);
});

/** Moves a booking one step forward. The home and the buyer's stage follow. */
const advance = (workspace, actorId, id, { to }) => locked(workspace, async (client, tenantId) => {
    const deal = await find(client, tenantId, id);
    const next = property.DEAL_STEPS[property.DEAL_STEPS.indexOf(deal.status) + 1];
    if (deal.status === 'cancelled' || to !== next) throw conflict('That step does not follow from where this booking is.');
    if (to === 'booked' && deal.agreedPrice === null) throw conflict('Write down the agreed price first.');
    await client.query('UPDATE deals SET status = $3, updated_at = now() WHERE tenant_id = $1 AND id = $2', [tenantId, id, to]);
    await setUnit(client, tenantId, deal.unitId, property.UNIT_STATUS_FOR_DEAL[to]);
    if (to === 'booked') {
        const lead = await lifecycle.findLead(client, tenantId, deal.leadId);
        if (WON_FROM.includes(lead.stage)) {
            await lifecycle.setStage(client, tenantId, lead, 'won', { actorId, reason: 'home booked' });
            await lifecycle.settle(client, tenantId, lead.id, { actorId, reason: 'home booked' });
        }
    }
    await note(client, tenantId, actorId, `deal.${to}`, 'deal', id);
    return find(client, tenantId, id);
});

const cancel = (workspace, actorId, id, { reason }) => locked(workspace, async (client, tenantId) => {
    const deal = await find(client, tenantId, id);
    if (['completed', 'cancelled'].includes(deal.status)) throw conflict('This booking can no longer be cancelled.');
    await client.query(
        `UPDATE deals SET status = 'cancelled', cancel_reason = $3, updated_at = now() WHERE tenant_id = $1 AND id = $2`,
        [tenantId, id, reason],
    );
    await setUnit(client, tenantId, deal.unitId, 'available');
    const lead = await lifecycle.findLead(client, tenantId, deal.leadId);
    const another = await client.query(
        `SELECT 1 FROM deals WHERE tenant_id = $1 AND lead_id = $2 AND status IN ('booked','agreement','completed')`, [tenantId, lead.id],
    );
    if (lead.stage === 'won' && !another.rowCount) {
        await lifecycle.setStage(client, tenantId, lead, 'follow_up', { actorId, reason: 'booking cancelled' });
        await lifecycle.settle(client, tenantId, lead.id, { actorId, reason: 'booking cancelled' });
    }
    await note(client, tenantId, actorId, 'deal.cancelled', 'deal', id);
    return find(client, tenantId, id);
});

const requests = {
    add: (workspace, actorId, dealId, { kind, detail, dueOn }) => locked(workspace, async (client, tenantId) => {
        const deal = await find(client, tenantId, dealId);
        if (['held', 'cancelled'].includes(deal.status)) throw conflict('After-sale requests start once a home is booked.');
        const { rows: [made] } = await client.query(
            `INSERT INTO service_requests (tenant_id, deal_id, kind, detail, due_on, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
            [tenantId, dealId, kind, detail, dueOn, actorId],
        );
        await note(client, tenantId, actorId, 'service.opened', 'deal', dealId, { kind });
        return { id: made.id };
    }),

    finish: (workspace, actorId, id, { resolution }) => locked(workspace, async (client, tenantId) => {
        const { rowCount } = await client.query(
            `UPDATE service_requests SET status = 'done', resolution = $3, closed_by = $4, closed_at = now()
             WHERE tenant_id = $1 AND id = $2 AND status = 'open'`,
            [tenantId, id, resolution, actorId],
        );
        if (!rowCount) throw notFound('Open request');
        await note(client, tenantId, actorId, 'service.closed', 'service_request', id);
        return { id };
    }),

    open: (workspace) => inWorkspace(workspace.id, (client) => openRequests(client, workspace.id)),
};

async function openRequests(client, tenantId) {
    const { rows } = await client.query(
        `SELECT ${REQUEST}, l.full_name AS "fullName", l.phone_e164 AS phone, u.code, p.name AS "projectName"
         FROM service_requests r
         JOIN deals d ON d.tenant_id = r.tenant_id AND d.id = r.deal_id
         JOIN leads l ON l.tenant_id = d.tenant_id AND l.id = d.lead_id
         JOIN units u ON u.tenant_id = d.tenant_id AND u.id = d.unit_id
         JOIN projects p ON p.tenant_id = u.tenant_id AND p.id = u.project_id
         WHERE r.tenant_id = $1 AND r.status = 'open' ORDER BY r.due_on NULLS LAST, r.created_at LIMIT 200`,
        [tenantId],
    );
    return rows;
}

module.exports = { list, get, hold, money, tick, advance, cancel, requests, openRequests, DEAL, FROM, shaped };
