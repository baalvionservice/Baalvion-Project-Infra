'use strict';
const { inWorkspace } = require('../db');
const { TOOLS } = require('../domain/agentTools');
const callRules = require('../domain/call');
const slots = require('../domain/slots');
const { normalizePhone } = require('../domain/phone');
const { AppError, notFound } = require('../utils/errors');
const { lockWorkspace } = require('./lock');
const appointments = require('./appointments');
const knowledge = require('./knowledge');
const suppressions = require('./suppressions');
const alerts = require('./alerts');
const leads = require('./leads');
const audit = require('./audit');

const ACTOR = 'agent';
const PER_CALL = 60;
const BOOKINGS_PER_CALL = 3;
const AHEAD_PER_PHONE = 6;
const LOOK_AHEAD_DAYS = 14;
const OFFER = 8;

/** A reason the assistant can act on. Nothing is changed when one is raised. */
class Refused extends Error {}
const refuse = (message) => { throw new Refused(message); };

const spoken = (instant, timeZone) => new Date(instant).toLocaleString('en-GB', {
    timeZone, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
});
const clockIn = (instant, timeZone) => new Date(instant).toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });
const dayName = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

async function openCalendars(client, tenantId) {
    const { rows } = await client.query(
        `SELECT id, name, slot_minutes AS "slotMinutes", hours FROM calendars
         WHERE tenant_id = $1 AND archived_at IS NULL AND agent_books ORDER BY lower(name)`,
        [tenantId],
    );
    if (!rows.length) refuse('You may not book on this call. Take a message with the days and times that suit the caller.');
    return rows;
}

async function choose(client, tenantId, asked) {
    const all = await openCalendars(client, tenantId);
    if (!asked) return all;
    const wanted = asked.toLowerCase();
    const found = all.filter((c) => c.name.toLowerCase().includes(wanted) || wanted.includes(c.name.toLowerCase()));
    if (!found.length) refuse(`There is no calendar called "${asked}". You can book with: ${all.map((c) => c.name).join(', ')}.`);
    return found;
}

async function one(client, tenantId, asked) {
    const found = await choose(client, tenantId, asked);
    if (found.length > 1) refuse(`Ask which one the caller wants: ${found.map((c) => c.name).join(', ')}.`);
    return found[0];
}

const instantOf = (workspace, date, time) => {
    const [hour, minute] = time.split(':').map(Number);
    return slots.instantAt(date, hour * 60 + minute, workspace.timezone) ?? refuse('That time does not exist on that day.');
};

/** Only an appointment under the number on this call may be seen or changed. */
async function theirs(client, workspace, call, id) {
    if (!call.phone) refuse('The caller’s number is not known, so existing appointments cannot be changed. Take a message.');
    const { rows } = await client.query(
        `SELECT a.id, c.agent_books AS "agentBooks" FROM appointments a
         JOIN calendars c ON c.tenant_id = a.tenant_id AND c.id = a.calendar_id
         WHERE a.tenant_id = $1 AND a.id = $2 AND a.phone_e164 = $3 AND a.status IN ('booked','needs_new_time')`,
        [workspace.id, id, call.phone],
    );
    if (!rows[0]) refuse('That appointment was not found under this number.');
    if (!rows[0].agentBooks) refuse('You may not change this calendar. Take a message saying what the caller wants.');
}

const HANDLERS = {
    async search_knowledge({ client, workspace }, { question }) {
        const passages = await knowledge.find(client, workspace.id, question);
        if (!passages.length) {
            return { text: 'Nothing written by the business answers this. Say you do not know and offer to take a message.', unanswered: question };
        }
        return { text: passages.map((p) => `${p.heading}\n${p.text}`).join('\n\n') };
    },

    async check_free_times({ client, workspace, now }, { date, doctor }) {
        const calendars = await choose(client, workspace.id, doctor);
        const today = slots.localDate(now, workspace.timezone);
        const days = date ? [date] : Array.from({ length: LOOK_AHEAD_DAYS }, (_, i) => slots.addDays(today, i));
        const lines = [];
        let offered = 0;
        for (const day of days) {
            if (offered >= OFFER) break;
            for (const calendar of calendars) {
                const free = await appointments.freeOn(client, workspace, calendar, day, now);
                if (!free.length) continue;
                const shown = date ? free.slice(0, 40) : free.slice(0, 4);
                offered += shown.length;
                lines.push(`${calendar.name}, ${dayName(day)} (${day}): ${shown.map((s) => clockIn(s.startsAt, workspace.timezone)).join(', ')}`);
            }
        }
        if (lines.length) return { text: lines.join('\n') };
        return { text: date ? `Nothing is free on ${dayName(date)}. Ask about another day.` : `Nothing is free in the next ${LOOK_AHEAD_DAYS} days. Take a message.` };
    },

    async book_appointment({ client, workspace, call, now }, input) {
        const phone = call.phone ?? normalizePhone(input.phone ?? '', workspace.defaultCallingCode).e164;
        if (!phone) refuse('Ask for the caller’s phone number, then try again.');
        const { rows: [used] } = await client.query(
            `SELECT count(*) FILTER (WHERE call_id = $2)::int AS "thisCall",
                    count(*) FILTER (WHERE phone_e164 = $3 AND status = 'booked' AND starts_at > $4)::int AS ahead
             FROM appointments WHERE tenant_id = $1`,
            [workspace.id, call.id, phone, now],
        );
        if (used.thisCall >= BOOKINGS_PER_CALL || used.ahead >= AHEAD_PER_PHONE) {
            refuse('Too many appointments are already booked for this caller. Take a message for the staff.');
        }
        const calendar = await one(client, workspace.id, input.doctor);
        const made = await appointments.insert(client, workspace, ACTOR, {
            calendarId: calendar.id, startsAt: instantOf(workspace, input.date, input.time), name: input.name, phone,
            note: input.reason, mayCall: input.may_call_if_changed,
        }, { source: 'agent', callId: call.id, now });
        const when = spoken(made.startsAt, workspace.timezone);
        return { text: `Booked: ${made.name} with ${made.calendarName}, ${when}.`, summary: `Booked ${made.name} with ${made.calendarName}, ${when}` };
    },

    async find_my_appointments({ client, workspace, call, now }) {
        if (!call.phone) refuse('The caller’s number is not known, so appointments cannot be looked up. Take a message.');
        const { rows } = await client.query(
            `SELECT a.id, a.person_name AS name, c.name AS calendar, a.starts_at AS "startsAt", a.status FROM appointments a
             JOIN calendars c ON c.tenant_id = a.tenant_id AND c.id = a.calendar_id
             WHERE a.tenant_id = $1 AND a.phone_e164 = $2 AND a.status IN ('booked','needs_new_time') AND (a.ends_at > $3 OR a.status = 'needs_new_time')
             ORDER BY a.starts_at LIMIT 10`,
            [workspace.id, call.phone, now],
        );
        if (!rows.length) return { text: 'No coming appointment is booked under this number.' };
        return {
            text: rows.map((a) => `Reference ${a.id}: ${a.name} with ${a.calendar}, ${spoken(a.startsAt, workspace.timezone)}${a.status === 'needs_new_time' ? ' (the business cannot keep this time; a new one is needed)' : ''}`).join('\n'),
        };
    },

    async move_appointment({ client, workspace, call, now }, input) {
        await theirs(client, workspace, call, input.appointment_id);
        const moved = await appointments.moveTo(client, workspace, ACTOR, input.appointment_id, {
            startsAt: instantOf(workspace, input.date, input.time), mayCall: input.may_call_if_changed,
        }, now);
        const when = spoken(moved.startsAt, workspace.timezone);
        return { text: `Moved: ${moved.name} with ${moved.calendarName} is now ${when}.`, summary: `Moved ${moved.name} to ${when}` };
    },

    async cancel_appointment({ client, workspace, call, now }, { appointment_id: id }) {
        await theirs(client, workspace, call, id);
        const gone = await appointments.closeAs(client, workspace, ACTOR, id, 'cancelled', now);
        const when = spoken(gone.startsAt, workspace.timezone);
        return { text: `Cancelled: ${gone.name}, ${when}.`, summary: `Cancelled ${gone.name}, ${when}` };
    },

    async take_message({ client, workspace, call, now }, { message, name = '', urgent = false }) {
        const { rows: [saved] } = await client.query(
            `INSERT INTO call_messages (tenant_id, call_id, person_name, phone_e164, body, urgent, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
            [workspace.id, call.id, name, call.phone, message, urgent, now],
        );
        const emailing = urgent && await alerts.queue(client, workspace, saved.id, now);
        return {
            text: emailing
                ? 'The message is saved and an email alert to the staff is being sent. Do not say they have read it, and do not promise how soon they will call.'
                : 'The message is saved where the staff will see it. Nobody is alerted at this moment, so do not promise how soon they will call.',
            summary: `${urgent ? 'Urgent message' : 'Message'}${name ? ` from ${name}` : ''}`,
        };
    },

    async stop_calling({ client, workspace, call, now }) {
        if (!call.phone) refuse('The caller’s number is not known. Take an urgent message asking the staff to stop calling.');
        if (call.leadId) {
            await leads.addConsent(client, workspace.id, call.leadId, ACTOR, {
                channel: 'voice', action: 'withdrawn', source: 'asked during a call', capturedAt: now,
            });
        }
        await suppressions.insert(client, workspace.id, ACTOR, { kind: 'phone', value: call.phone, reason: 'asked not to be contacted' });
        return { text: 'This number is now on the do-not-contact list. Apologise and end the call.', summary: 'Asked not to be called again' };
    },
};

const record = (client, workspace, callId, { id, name, input, ok, text, summary = null, unanswered = null }, now) => client.query(
    `INSERT INTO agent_actions (tenant_id, call_id, tool_call_id, tool, input, ok, outcome, summary, unanswered, happened_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT DO NOTHING`,
    [workspace.id, callId, id, name, input, ok, text, summary, unanswered, now],
);

/**
 * Carries out one request from an assistant on a live call. Always answers: `isError` marks a
 * request that changed nothing. A repeated request returns the first answer.
 */
async function run(workspace, callId, request, now = new Date()) {
    const id = String(request.id ?? '').slice(0, 200);
    const name = String(request.name ?? '').slice(0, 80);
    if (!id || !Object.hasOwn(TOOLS, name)) return { text: 'There is no such tool. Nothing was done.', isError: true };
    const parsed = TOOLS[name].input.safeParse(request.parameters ?? {});

    return inWorkspace(workspace.id, async (client) => {
        await lockWorkspace(client, workspace.id);
        const { rows: [call] } = await client.query(
            'SELECT id, lead_id AS "leadId", phone_e164 AS phone, status FROM calls WHERE tenant_id = $1 AND id = $2',
            [workspace.id, callId],
        );
        if (!call) throw notFound('Call');
        const { rows: [before] } = await client.query(
            'SELECT ok, outcome FROM agent_actions WHERE tenant_id = $1 AND call_id = $2 AND tool_call_id = $3',
            [workspace.id, callId, id],
        );
        if (before) return { text: before.outcome, isError: !before.ok };
        if (callRules.isFinal(call.status)) return { text: 'The call has ended. Nothing was done.', isError: true };
        const { rows: [{ n }] } = await client.query(
            'SELECT count(*)::int AS n FROM agent_actions WHERE tenant_id = $1 AND call_id = $2', [workspace.id, callId],
        );
        if (n >= PER_CALL) return { text: 'No more actions can be taken on this call. Say someone will call back.', isError: true };

        const entry = { id, name, input: parsed.success ? parsed.data : {} };
        let result;
        await client.query('SAVEPOINT action');
        try {
            if (!parsed.success) {
                refuse(`Check these details and try again: ${parsed.error.issues.map((i) => i.path.join('.') || 'input').join(', ')}.`);
            }
            result = { ok: true, ...await HANDLERS[name]({ client, workspace, call, now }, parsed.data) };
        } catch (err) {
            if (!(err instanceof Refused) && !(err instanceof AppError && err.status < 500)) throw err;
            await client.query('ROLLBACK TO SAVEPOINT action');
            result = { ok: false, text: `Not done. ${err.message}` };
        }
        await record(client, workspace, callId, { ...entry, ...result }, now);
        if (result.summary) {
            await audit.record(client, { tenantId: workspace.id, actorId: ACTOR, action: `agent_action.${name}`, entityType: 'call', entityId: callId });
        }
        return { text: result.text, isError: !result.ok };
    });
}

const forCall = (workspace, callId) => inWorkspace(workspace.id, async (client) => (await client.query(
    `SELECT tool, ok, summary, unanswered, outcome, happened_at AS "happenedAt" FROM agent_actions
     WHERE tenant_id = $1 AND call_id = $2 ORDER BY happened_at, tool_call_id`,
    [workspace.id, callId],
)).rows);

module.exports = { run, forCall };
