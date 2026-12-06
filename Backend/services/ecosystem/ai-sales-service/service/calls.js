'use strict';
const { inWorkspace } = require('../db');
const rules = require('../domain/call');
const { conflict, notFound } = require('../utils/errors');
const compliance = require('./compliance');
const safety = require('./safety');
const medical = require('../domain/medical');
const outreach = require('./outreach');
const lifecycle = require('./lifecycle');
const { lockWorkspace } = require('./lock');
const audit = require('./audit');

const SELECT = `SELECT c.id, c.lead_id AS "leadId", l.full_name AS "leadName", c.phone_e164 AS phone, c.direction,
    c.source, c.provider, c.agent_id AS "agentId", c.agent_version AS "agentVersion", v.name AS "agentName",
    c.status, c.outcome, c.note, c.handled_by AS "handledBy", c.started_at AS "startedAt",
    c.answered_at AS "answeredAt", c.ended_at AS "endedAt", c.duration_seconds AS "durationSeconds",
    c.failure_reason AS "failureReason"`;
const FROM = `FROM calls c
    LEFT JOIN leads l ON l.tenant_id = c.tenant_id AND l.id = c.lead_id
    LEFT JOIN agent_versions v ON v.tenant_id = c.tenant_id AND v.agent_id = c.agent_id AND v.version = c.agent_version`;

const list = (workspace, { status, page, pageSize }) => inWorkspace(workspace.id, async (client) => {
    const params = [workspace.id, status ?? null];
    const where = 'WHERE c.tenant_id = $1 AND ($2::text IS NULL OR c.status = $2)';
    const total = await client.query(`SELECT count(*)::int AS n FROM calls c ${where}`, params);
    const { rows } = await client.query(
        `${SELECT} ${FROM} ${where} ORDER BY c.started_at DESC, c.id LIMIT $3 OFFSET $4`,
        [...params, pageSize, (page - 1) * pageSize],
    );
    return { items: rows, total: total.rows[0].n, page, pageSize };
});

const read = async (client, tenantId, callId) => {
    const { rows } = await client.query(
        `${SELECT}, c.transcript, c.summary ${FROM} WHERE c.tenant_id = $1 AND c.id = $2`, [tenantId, callId],
    );
    if (!rows[0]) throw notFound('Call');
    const events = await client.query(
        `SELECT type, happened_at AS "at", applied FROM call_events WHERE tenant_id = $1 AND call_id = $2
         ORDER BY happened_at, received_at`,
        [tenantId, callId],
    );
    return { ...rows[0], events: events.rows };
};

const get = (workspace, callId) => inWorkspace(workspace.id, (client) => read(client, workspace.id, callId));

const PUBLISHED = `SELECT a.id, a.name, v.version, v.config FROM agents a
    JOIN agent_versions v ON v.tenant_id = a.tenant_id AND v.agent_id = a.id AND v.version = a.published_version
    WHERE a.tenant_id = $1 AND a.archived_at IS NULL`;

const publishedAgent = async (client, tenantId, agentId) => {
    const { rows } = await client.query(`${PUBLISHED} AND a.id = $2`, [tenantId, agentId]);
    return rows[0];
};

/** The published agent, if it may ring people for this workspace right now. */
async function assertAgentReady(client, workspace, agentId, now) {
    const agent = await publishedAgent(client, workspace.id, agentId);
    if (!agent) throw conflict('Publish the agent before it makes calls.');
    if (agent.config.direction === 'inbound') throw conflict('This agent only answers calls.');
    const approved = await compliance.approvedUseCases(client, workspace, now);
    if (!approved.includes(agent.config.useCase)) {
        throw conflict('This kind of call is not approved.', { blockers: ['use_case_not_approved'] });
    }
    return agent;
}

async function answeringAgent(client, tenantId, agentId) {
    const agent = await publishedAgent(client, tenantId, agentId);
    if (!agent) throw conflict('Publish the agent before giving it a number.');
    if (agent.config.direction === 'outbound') throw conflict('This agent only makes calls.');
    return agent;
}

async function callableAgents(client, workspace, now, useCases = null) {
    const approved = await compliance.approvedUseCases(client, workspace, now);
    const { rows } = await client.query(`${PUBLISHED} ORDER BY lower(a.name)`, [workspace.id]);
    return rows.filter((a) => a.config.direction !== 'inbound' && approved.includes(a.config.useCase) && (!useCases || useCases.includes(a.config.useCase)))
        .map((a) => ({ id: a.id, name: a.name, version: a.version }));
}

async function answeringAgents(client, tenantId) {
    const { rows } = await client.query(`${PUBLISHED} ORDER BY lower(a.name)`, [tenantId]);
    return rows.filter((a) => a.config.direction !== 'outbound').map((a) => ({ id: a.id, name: a.name, version: a.version }));
}

/**
 * A call to someone about their appointment, inside a locked transaction. The caller must have
 * checked the contact rules for this person in the same transaction.
 */
async function insertAboutAppointment(client, workspace, { agent, appointment, provider }, now) {
    const { rows: [made] } = await client.query(
        `INSERT INTO calls (tenant_id, lead_id, appointment_id, agent_id, agent_version, direction, source, provider,
             phone_e164, status, handled_by, started_at)
         VALUES ($1, $2, $3, $4, $5, 'outbound', 'provider', $6, $7, 'queued', 'system', $8) RETURNING id`,
        [workspace.id, appointment.leadId, appointment.id, agent.id, agent.version, provider, appointment.phone, now],
    );
    await audit.record(client, { tenantId: workspace.id, actorId: 'system', action: 'call.registered', entityType: 'call', entityId: made.id, detail: { provider } });
    return made.id;
}

/** An incoming call being answered by an agent. A repeated connection finds the same record. */
const registerInbound = (workspace, { agentId, provider, providerCallId, phone }, now = new Date()) => inWorkspace(workspace.id, async (client) => {
    const tenantId = workspace.id;
    await lockWorkspace(client, tenantId);
    const agent = await answeringAgent(client, tenantId, agentId);
    const { rows: [made] } = await client.query(
        `INSERT INTO calls (tenant_id, lead_id, agent_id, agent_version, direction, source, provider, provider_call_id,
             phone_e164, status, handled_by, started_at)
         VALUES ($1, (SELECT id FROM leads WHERE tenant_id = $1 AND phone_e164 = $6), $2, $3, 'inbound', 'provider', $4, $5,
             $6, 'ringing', 'system', $7) RETURNING id`,
        [tenantId, agentId, agent.version, provider, providerCallId, phone, now],
    );
    await audit.record(client, { tenantId, actorId: 'system', action: 'call.received', entityType: 'call', entityId: made.id, detail: { provider } });
    return { id: made.id };
});

/** The published wording a call runs with, while the call is still open. */
const script = (workspace, callId) => inWorkspace(workspace.id, async (client) => {
    const { rows } = await client.query(
        `SELECT v.brief, v.config, c.status FROM calls c
         JOIN agent_versions v ON v.tenant_id = c.tenant_id AND v.agent_id = c.agent_id AND v.version = c.agent_version
         WHERE c.tenant_id = $1 AND c.id = $2`,
        [workspace.id, callId],
    );
    return rows[0] && !rules.isFinal(rows[0].status) ? rows[0] : null;
});

/** Stores the provider's reference once; a different one for the same call is refused. */
const setProviderCallId = (workspace, callId, providerCallId) => inWorkspace(workspace.id, async (client) => {
    const { rows } = await client.query(
        `UPDATE calls SET provider_call_id = coalesce(provider_call_id, $3)
         WHERE tenant_id = $1 AND id = $2 AND source = 'provider' RETURNING provider_call_id AS ref`,
        [workspace.id, callId, providerCallId],
    );
    if (!rows[0]) throw notFound('Call');
    if (rows[0].ref !== providerCallId) throw conflict('That reference belongs to a different call.');
});

/**
 * Records that a voice agent is about to ring a claimed lead. A provider connection must call
 * this before dialling: it re-checks every contact rule and that this kind of call is approved.
 */
const register = (workspace, actorId, { attemptId, agentId, provider, providerCallId = null }, now = new Date()) => inWorkspace(workspace.id, async (client) => {
    const tenantId = workspace.id;
    await lockWorkspace(client, tenantId);
    const attempt = (await client.query(
        'SELECT * FROM contact_attempts WHERE tenant_id = $1 AND id = $2', [tenantId, attemptId],
    )).rows[0];
    if (!attempt) throw notFound('Contact attempt');
    if (attempt.channel !== 'voice' || attempt.outcome) throw conflict('Only an open phone attempt can be dialled.');
    const known = await client.query('SELECT 1 FROM calls WHERE tenant_id = $1 AND attempt_id = $2', [tenantId, attemptId]);
    if (known.rowCount) throw conflict('This attempt already has a call.');

    const agent = await assertAgentReady(client, workspace, agentId, now);
    const lead = await lifecycle.findLead(client, tenantId, attempt.lead_id);
    const verdict = await outreach.check(client, workspace, lead, 'voice', now);
    if (!verdict.allowed) throw conflict('This lead cannot be contacted now.', { blockers: verdict.blockers });

    const { rows: [made] } = await client.query(
        `INSERT INTO calls (tenant_id, lead_id, attempt_id, agent_id, agent_version, direction, source, provider,
             provider_call_id, phone_e164, status, handled_by, started_at)
         VALUES ($1, $2, $3, $4, $5, 'outbound', 'provider', $6, $7, $8, 'queued', $9, $10) RETURNING id`,
        [tenantId, lead.id, attemptId, agentId, agent.version, provider, providerCallId, lead.phone, actorId, now],
    );
    await audit.record(client, { tenantId, actorId, action: 'call.registered', entityType: 'call', entityId: made.id, detail: { provider } });
    return read(client, tenantId, made.id);
});

/**
 * Applies one verified provider report. Callers must have checked the callback's signature.
 * Safe to repeat: each event is stored once, and the queue result is recorded once.
 */
async function applyEvent(workspace, callId, { eventId, status, at, durationSeconds, failureReason, transcript, summary }, now = new Date()) {
    const tenantId = workspace.id;
    const call = await inWorkspace(tenantId, async (client) => {
        await lockWorkspace(client, tenantId);
        const row = (await client.query(
            `SELECT status, answered_at AS "answeredAt", attempt_id AS "attemptId" FROM calls
             WHERE tenant_id = $1 AND id = $2 AND source = 'provider'`,
            [tenantId, callId],
        )).rows[0];
        if (!row) throw notFound('Call');
        const seen = await client.query(
            'SELECT 1 FROM call_events WHERE tenant_id = $1 AND call_id = $2 AND event_id = $3', [tenantId, callId, eventId],
        );
        if (seen.rowCount) return row;

        const next = status ? rules.advance(row, { status, at, reportedDuration: durationSeconds, failureReason }) : null;
        const hasText = Boolean(transcript || summary);
        await client.query(
            'INSERT INTO call_events (tenant_id, call_id, event_id, type, happened_at, applied) VALUES ($1, $2, $3, $4, $5, $6)',
            [tenantId, callId, eventId, status ?? 'transcript', at, Boolean(next) || hasText],
        );
        if (next) {
            await client.query(
                `UPDATE calls SET status = $3, answered_at = $4, ended_at = $5, duration_seconds = $6, failure_reason = $7
                 WHERE tenant_id = $1 AND id = $2`,
                [tenantId, callId, next.status, next.answeredAt, next.endedAt, next.durationSeconds, next.failureReason],
            );
            // A live call must not be handed out again while it is still going on.
            if (!rules.isFinal(next.status)) await outreach.extendLease(client, tenantId, row.attemptId, now);
        }
        if (hasText) {
            await client.query(
                `UPDATE calls SET transcript = coalesce($3::jsonb, transcript), summary = coalesce($4, summary)
                 WHERE tenant_id = $1 AND id = $2`,
                [tenantId, callId, transcript ? JSON.stringify(transcript) : null, summary ?? null],
            );
        }
        // The safety net for a call on which the assistant noted nothing urgent.
        const heard = medical.isMedical(workspace) ? (transcript ?? []).filter((t) => t.speaker === 'caller').map((t) => String(t.text ?? '')) : [];
        const worrying = heard.filter((line) => medical.warningIn([line]));
        if (worrying.length) {
            const { rows: [about] } = await client.query('SELECT id, phone_e164 AS phone FROM calls WHERE tenant_id = $1 AND id = $2', [tenantId, callId]);
            await safety.raise(client, workspace, about, worrying.join(' / '), now);
        }
        return { ...row, status: next?.status ?? row.status };
    });

    // Repeated on every report of a finished call, in case an earlier delivery stopped halfway.
    const outcome = rules.OUTCOME_FOR[call.status];
    if (outcome && call.attemptId) {
        try {
            await outreach.report(workspace, 'system', call.attemptId, { outcome }, now);
        } catch (err) {
            // A person already recorded a different result, which stands.
            if (err.status !== 409) throw err;
        }
    }
    return get(workspace, callId);
}

module.exports = {
    list, get, register, registerInbound, insertAboutAppointment, applyEvent, script, setProviderCallId, assertAgentReady, answeringAgent, answeringAgents, callableAgents,
};
