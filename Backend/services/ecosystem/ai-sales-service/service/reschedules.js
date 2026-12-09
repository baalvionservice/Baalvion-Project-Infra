'use strict';
const { inWorkspace, transaction } = require('../db');
const { readVoiceConfig } = require('../config/voice');
const { createExotel } = require('../providers/exotel');
const rules = require('../domain/reschedule');
const callRules = require('../domain/call');
const { evaluate } = require('../domain/gate');
const { backoffMinutes } = require('../domain/contactWindow');
const { AppError, badRequest, conflict, notFound } = require('../utils/errors');
const { lockWorkspace } = require('./lock');
const lifecycle = require('./lifecycle');
const compliance = require('./compliance');
const appointments = require('./appointments');
const calls = require('./calls');
const workspaces = require('./workspaces');
const subscriptions = require('./subscriptions');
const audit = require('./audit');

const AT_ONCE = 3;
// A call with no result after this long is left for a person, never redialled.
const SILENT_MINUTES = 30;
const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * 60_000);

/** The same contact rules as every other call, asked about one appointment. */
async function check(client, workspace, appointment, now) {
    const { rows: [lead] } = appointment.leadId
        ? await client.query('SELECT id, timezone, phone_e164 AS phone, email FROM leads WHERE tenant_id = $1 AND id = $2', [workspace.id, appointment.leadId])
        : { rows: [] };
    const person = { phone: appointment.phone, email: lead?.email ?? null, timezone: lead?.timezone ?? null, stage: 'new', duplicateReview: null };
    const recorded = lead ? (await lifecycle.effectiveConsent(client, workspace.id, { ...person, id: lead.id })).voice.status : 'unknown';
    const verdict = evaluate({
        workspace,
        lead: person,
        channel: 'voice',
        now,
        consent: { voice: { status: rules.agreement(appointment.mayCall, recorded) } },
        suppressed: await lifecycle.isSuppressed(client, workspace.id, person),
        compliance: await compliance.phoneState(client, workspace, person.phone, now),
    });
    const blockers = [...verdict.blockers];
    const { rows: [entry] } = await client.query('SELECT agent_books AS open FROM calendars WHERE tenant_id = $1 AND id = $2', [workspace.id, appointment.calendarId]);
    if (!entry.open) blockers.push('assistant_may_not_book');
    const config = readVoiceConfig();
    if (!config.released && !config.testNumbers.includes(appointment.phone)) blockers.push('not_a_test_number');
    return { blockers, nextAllowedAt: verdict.nextAllowedAt };
}

const hard = (blockers) => blockers.filter((b) => !rules.WAITABLE.includes(b));

async function agentFor(client, workspace, agentId, now) {
    const agent = await calls.assertAgentReady(client, workspace, agentId, now);
    if (!rules.USE_CASES.includes(agent.config.useCase)) throw conflict('Calls about appointments need a service assistant, not a promotional one.');
    return agent;
}

const waitingAppointments = async (client, tenantId) => (await client.query(
    `SELECT a.id, a.calendar_id AS "calendarId", c.name AS "calendarName", a.lead_id AS "leadId", a.person_name AS name,
            a.phone_e164 AS phone, a.starts_at AS "startsAt", a.may_call AS "mayCall"
     FROM appointments a JOIN calendars c ON c.tenant_id = a.tenant_id AND c.id = a.calendar_id
     WHERE a.tenant_id = $1 AND a.status = 'needs_new_time' ORDER BY a.starts_at LIMIT 200`,
    [tenantId],
)).rows;

/** Everyone waiting for a new time, whether the assistant may ring them, and how that is going. */
const overview = (workspace, now = new Date()) => inWorkspace(workspace.id, async (client) => {
    const config = readVoiceConfig();
    const ready = config.ready && !workspace.isDemo;
    const agents = ready ? (await calls.callableAgents(client, workspace, now, rules.USE_CASES)) : [];
    const people = [];
    for (const appointment of await waitingAppointments(client, workspace.id)) {
        const { rows: [request] } = await client.query(
            `SELECT id, status, attempts, not_before AS "notBefore", note, call_id AS "callId" FROM reschedules
             WHERE tenant_id = $1 AND appointment_id = $2 ORDER BY created_at DESC LIMIT 1`,
            [workspace.id, appointment.id],
        );
        const { blockers } = await check(client, workspace, appointment, now);
        const { leadId, calendarId, ...shown } = appointment;
        people.push({ ...shown, request: request ?? null, cannot: hard(blockers).length ? rules.describe(hard(blockers)) : null });
    }
    return { ready, testNumbersOnly: ready && !config.released, agents, people };
});

/** Asks the assistant to ring those waiting, or the ones named. Those who may not be rung are listed with why. */
const request = (workspace, actorId, { agentId, appointmentIds }, now = new Date()) => inWorkspace(workspace.id, async (client) => {
    if (!readVoiceConfig().ready) throw new AppError('VOICE_UNAVAILABLE', 'Agent calling is not switched on.', 503);
    await lockWorkspace(client, workspace.id);
    await agentFor(client, workspace, agentId, now);
    const wanted = (await waitingAppointments(client, workspace.id)).filter((a) => !appointmentIds || appointmentIds.includes(a.id));
    if (!wanted.length) throw badRequest('Nobody there is waiting for a new time.');
    const queued = [];
    const skipped = [];
    for (const appointment of wanted) {
        const { blockers } = await check(client, workspace, appointment, now);
        if (hard(blockers).length) {
            skipped.push({ appointmentId: appointment.id, name: appointment.name, reason: rules.describe(hard(blockers)) });
            continue;
        }
        const { rowCount } = await client.query(
            `INSERT INTO reschedules (tenant_id, appointment_id, agent_id, not_before, requested_by, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $4, $4)
             ON CONFLICT (tenant_id, appointment_id) WHERE status IN ('waiting','calling') DO NOTHING`,
            [workspace.id, appointment.id, agentId, now, actorId],
        );
        if (rowCount) queued.push(appointment.id);
    }
    await audit.record(client, { tenantId: workspace.id, actorId, action: 'reschedule.requested', entityType: 'workspace', entityId: workspace.id, detail: { queued: queued.length, skipped: skipped.length } });
    return { queued, skipped };
});

const stop = (workspace, actorId, id) => inWorkspace(workspace.id, async (client) => {
    await lockWorkspace(client, workspace.id);
    const { rowCount } = await client.query(
        `UPDATE reschedules SET status = 'stopped', note = 'Stopped by the business.', updated_at = now()
         WHERE tenant_id = $1 AND id = $2 AND status = 'waiting'`,
        [workspace.id, id],
    );
    if (!rowCount) throw conflict('Only a call that has not started can be stopped.');
    await audit.record(client, { tenantId: workspace.id, actorId, action: 'reschedule.stopped', entityType: 'reschedule', entityId: id });
    return { id };
});

const update = (client, tenantId, id, { status, note = '', notBefore = null, callId = null, attempted = false }, now) => client.query(
    `UPDATE reschedules SET status = $3, note = $4, not_before = coalesce($5, not_before), call_id = coalesce($6, call_id),
            attempts = attempts + $7, updated_at = $8
     WHERE tenant_id = $1 AND id = $2`,
    [tenantId, id, status, note, notBefore, callId, attempted ? 1 : 0, now],
);

const RETRY = { no_answer: 'Nobody answered.', busy: 'The line was busy.', failed: 'The call did not go through.' };

/** Reads the result of a call that was placed. */
async function follow(client, workspace, row, now) {
    const { rows: [call] } = await client.query(
        'SELECT status, started_at AS "startedAt" FROM calls WHERE tenant_id = $1 AND id = $2', [workspace.id, row.callId],
    );
    if (!callRules.isFinal(call.status)) {
        if (addMinutes(call.startedAt, SILENT_MINUTES) > now) return;
        await update(client, workspace.id, row.id, { status: 'gave_up', note: 'No result came back from the call. Please ring them.' }, now);
    } else if (RETRY[call.status] && row.attempts < workspace.maxAttempts) {
        const next = addMinutes(now, backoffMinutes(row.attempts, workspace.retryBaseMinutes));
        await update(client, workspace.id, row.id, { status: 'waiting', note: `${RETRY[call.status]} Will try again.`, notBefore: next }, now);
    } else {
        const note = RETRY[call.status] ? `${RETRY[call.status]} Please ring them.` : 'The call ended without a new time. Please ring them.';
        await update(client, workspace.id, row.id, { status: 'gave_up', note }, now);
    }
}

/** Moves one request on. Returns the call to place, if it is time for one. */
const step = (workspace, id, now) => inWorkspace(workspace.id, async (client) => {
    await lockWorkspace(client, workspace.id);
    const { rows: [row] } = await client.query(
        `SELECT id, appointment_id AS "appointmentId", agent_id AS "agentId", status, attempts, not_before AS "notBefore", call_id AS "callId"
         FROM reschedules WHERE tenant_id = $1 AND id = $2 AND status IN ('waiting','calling')`,
        [workspace.id, id],
    );
    if (!row) return null;
    const appointment = await appointments.find(client, workspace.id, row.appointmentId);
    if (appointment.status !== 'needs_new_time') {
        const note = appointment.status === 'cancelled' ? 'The appointment was cancelled.' : 'The appointment has a new time.';
        await update(client, workspace.id, row.id, { status: 'settled', note }, now);
        return null;
    }
    if (row.status === 'calling') {
        await follow(client, workspace, row, now);
        return null;
    }
    if (row.notBefore > now) return null;

    const wait = (note, notBefore) => update(client, workspace.id, row.id, { status: 'waiting', note, notBefore }, now);
    const { blockers, nextAllowedAt } = await check(client, workspace, appointment, now);
    if (hard(blockers).length) {
        await update(client, workspace.id, row.id, { status: 'gave_up', note: rules.describe(hard(blockers)) }, now);
        return null;
    }
    if (blockers.length) {
        await wait(rules.describe(blockers), blockers.includes('quiet_hours') ? nextAllowedAt : addMinutes(now, 60));
        return null;
    }
    const { rows: [{ n }] } = await client.query(
        `SELECT count(*)::int AS n FROM reschedules WHERE tenant_id = $1 AND status = 'calling'`, [workspace.id],
    );
    if (n >= AT_ONCE) return null;
    let agent;
    try {
        agent = await agentFor(client, workspace, row.agentId, now);
        if (readVoiceConfig().released && !(await subscriptions.covered(client, workspace.id, now))) {
            throw conflict('This account has no current plan, so agent calls are paused.');
        }
    } catch (err) {
        if (!(err instanceof AppError)) throw err;
        await wait(err.message, addMinutes(now, 60));
        return null;
    }
    const callId = await calls.insertAboutAppointment(client, workspace, { agent, appointment, provider: 'exotel' }, now);
    await update(client, workspace.id, row.id, { status: 'calling', note: 'Ringing now.', callId, attempted: true }, now);
    return { callId, phone: appointment.phone };
});

async function place(workspace, { callId, phone }, now) {
    try {
        const { providerCallId } = await createExotel(readVoiceConfig()).placeCall({ to: phone, workspaceId: workspace.id, callId });
        await calls.setProviderCallId(workspace, callId, providerCallId);
    } catch (err) {
        if (err.name !== 'ProviderError') throw err;
        // Only a clear refusal means nothing rang. Anything else waits for the provider's report.
        if (err.refused) await calls.applyEvent(workspace, callId, { eventId: 'dial-refused', status: 'failed', at: now, failureReason: err.message }, now);
    }
}

/** One round of the dialler over every business with something waiting. */
async function tick(now = new Date(), log = console) {
    if (!readVoiceConfig().ready) return;
    const { rows } = await transaction({ 'app.dialler': 'on' }, (client) => client.query(
        `SELECT tenant_id AS "tenantId", id FROM reschedules
         WHERE status = 'calling' OR (status = 'waiting' AND not_before <= $1) ORDER BY status, not_before LIMIT 100`,
        [now],
    ));
    for (const { tenantId, id } of rows) {
        try {
            const workspace = await workspaces.load(tenantId);
            const call = await step(workspace, id, now);
            if (call) await place(workspace, call, now);
        } catch (err) {
            log.error('[ai-sales] could not move a reschedule on', { id, name: err.name, code: err.code });
        }
    }
}

/** What the assistant is told when the call it is on was placed about an appointment. */
const briefing = (workspace, callId, config, language) => inWorkspace(workspace.id, async (client) => {
    const { rows: [call] } = await client.query('SELECT appointment_id AS id FROM calls WHERE tenant_id = $1 AND id = $2', [workspace.id, callId]);
    if (!call?.id) return null;
    const appointment = await appointments.find(client, workspace.id, call.id);
    if (appointment.status !== 'needs_new_time') return null;
    const when = new Date(appointment.startsAt).toLocaleString('en-GB', { timeZone: workspace.timezone, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    return {
        greeting: rules.greeting(language, config.assistantName, workspace.name, appointment.name),
        section: rules.brief({ person: appointment.name, calendar: appointment.calendarName, when, reference: appointment.id }),
    };
});

const setMayCall = (workspace, actorId, appointmentId, mayCall) => inWorkspace(workspace.id, async (client) => {
    await lockWorkspace(client, workspace.id);
    const { rowCount } = await client.query(
        'UPDATE appointments SET may_call = $3, updated_at = now() WHERE tenant_id = $1 AND id = $2', [workspace.id, appointmentId, mayCall],
    );
    if (!rowCount) throw notFound('Appointment');
    await audit.record(client, { tenantId: workspace.id, actorId, action: 'appointment.may_call', entityType: 'appointment', entityId: appointmentId, detail: { mayCall } });
    return appointments.find(client, workspace.id, appointmentId);
});

module.exports = { overview, request, stop, tick, briefing, setMayCall };
