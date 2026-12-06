'use strict';
const { inWorkspace } = require('../db');
const slots = require('../domain/slots');
const { normalizePhone } = require('../domain/phone');
const { badRequest, conflict, notFound } = require('../utils/errors');
const { lockWorkspace } = require('./lock');
const audit = require('./audit');
const visits = require('./property/visits');

// A booking holds its time while it is expected to happen.
const HOLDS = ['booked'];
const CLOSE = ['attended', 'missed', 'cancelled'];

const CALENDAR = 'id, name, slot_minutes AS "slotMinutes", hours, agent_books AS "agentBooks", archived_at IS NOT NULL AS archived';
const APPOINTMENT = `a.id, a.calendar_id AS "calendarId", c.name AS "calendarName", a.lead_id AS "leadId",
    a.person_name AS name, a.phone_e164 AS phone, a.starts_at AS "startsAt", a.ends_at AS "endsAt",
    a.status, a.note, a.source, a.call_id AS "callId", a.may_call AS "mayCall"`;
const FROM = 'FROM appointments a JOIN calendars c ON c.tenant_id = a.tenant_id AND c.id = a.calendar_id';

const locked = (workspace, fn) => inWorkspace(workspace.id, async (client) => {
    await lockWorkspace(client, workspace.id);
    return fn(client, workspace.id);
});

const note = (client, tenantId, actorId, action, entityType, entityId, detail) => audit.record(client, {
    tenantId, actorId, action, entityType, entityId, detail,
});

async function calendar(client, tenantId, id, { open = false } = {}) {
    const { rows: [row] } = await client.query(`SELECT ${CALENDAR} FROM calendars WHERE tenant_id = $1 AND id = $2`, [tenantId, id]);
    if (!row) throw notFound('Calendar');
    if (open && row.archived) throw conflict('This calendar is closed.');
    return row;
}

async function find(client, tenantId, id) {
    const { rows: [row] } = await client.query(`SELECT ${APPOINTMENT} ${FROM} WHERE a.tenant_id = $1 AND a.id = $2`, [tenantId, id]);
    if (!row) throw notFound('Appointment');
    return row;
}

/** What is free on one day, ignoring `except` so that a booking can be moved within its own time. */
async function freeOn(client, workspace, entry, day, now, except = null) {
    const dayStart = new Date(`${day}T00:00:00Z`);
    const { rows: taken } = await client.query(
        `SELECT starts_at AS "startsAt", ends_at AS "endsAt" FROM appointments
         WHERE tenant_id = $1 AND calendar_id = $2 AND status = ANY($3) AND ($4::uuid IS NULL OR id <> $4)
           AND starts_at < $5::timestamptz + interval '3 days' AND ends_at > $5::timestamptz - interval '2 days'`,
        [workspace.id, entry.id, HOLDS, except, dayStart],
    );
    const off = await client.query(
        'SELECT 1 FROM days_off WHERE tenant_id = $1 AND calendar_id = $2 AND day = $3', [workspace.id, entry.id, day],
    );
    return slots.freeSlots(entry, day, workspace.timezone, { taken, daysOff: off.rowCount ? [day] : [], now });
}

async function assertFree(client, workspace, entry, startsAt, now, except) {
    const day = slots.localDate(startsAt, workspace.timezone);
    const free = await freeOn(client, workspace, entry, day, now, except);
    const slot = free.find((s) => s.startsAt.getTime() === startsAt.getTime());
    if (!slot) throw conflict('That time is not free.', { blockers: ['time_not_free'] });
    return slot;
}

const calendars = {
    list: (workspace, today = slots.localDate(new Date(), workspace.timezone)) => inWorkspace(workspace.id, async (client) => {
        const { rows } = await client.query(
            `SELECT ${CALENDAR} FROM calendars WHERE tenant_id = $1 AND archived_at IS NULL ORDER BY lower(name)`, [workspace.id],
        );
        const { rows: off } = await client.query(
            `SELECT calendar_id AS "calendarId", day::text AS day, reason FROM days_off
             WHERE tenant_id = $1 AND day >= $2 ORDER BY day LIMIT 500`,
            [workspace.id, today],
        );
        return rows.map((c) => ({ ...c, daysOff: off.filter((o) => o.calendarId === c.id).map(({ day, reason }) => ({ day, reason })) }));
    }),

    save: (workspace, actorId, id, { name, slotMinutes, hours, agentBooks }) => locked(workspace, async (client, tenantId) => {
        if (slots.rangesClash(hours)) throw badRequest('Two sets of hours on the same day overlap.');
        if (id) await calendar(client, tenantId, id, { open: true });
        try {
            const { rows: [row] } = id
                ? await client.query(
                    `UPDATE calendars SET name = $3, slot_minutes = $4, hours = $5, agent_books = coalesce($6, agent_books)
                     WHERE tenant_id = $1 AND id = $2 RETURNING ${CALENDAR}`,
                    [tenantId, id, name, slotMinutes, JSON.stringify(hours), agentBooks ?? null],
                )
                : await client.query(
                    `INSERT INTO calendars (tenant_id, name, slot_minutes, hours, created_by, agent_books) VALUES ($1, $2, $3, $4, $5, $6)
                     RETURNING ${CALENDAR}`,
                    [tenantId, name, slotMinutes, JSON.stringify(hours), actorId, agentBooks ?? false],
                );
            await note(client, tenantId, actorId, id ? 'calendar.changed' : 'calendar.added', 'calendar', row.id, { name });
            return row;
        } catch (err) {
            if (err.constraint === 'uq_calendar_name') throw conflict('There is already a calendar with that name.');
            throw err;
        }
    }),

    archive: (workspace, actorId, id, now = new Date()) => locked(workspace, async (client, tenantId) => {
        await calendar(client, tenantId, id, { open: true });
        const ahead = await client.query(
            `SELECT count(*)::int AS n FROM appointments
             WHERE tenant_id = $1 AND calendar_id = $2 AND status IN ('booked','needs_new_time') AND ends_at > $3`,
            [tenantId, id, now],
        );
        if (ahead.rows[0].n) throw conflict('Move or cancel the coming appointments first.');
        await client.query('UPDATE calendars SET archived_at = now() WHERE tenant_id = $1 AND id = $2', [tenantId, id]);
        await note(client, tenantId, actorId, 'calendar.closed', 'calendar', id, {});
        return { id };
    }),

    removeDayOff: (workspace, actorId, id, day) => locked(workspace, async (client, tenantId) => {
        const { rowCount } = await client.query(
            'DELETE FROM days_off WHERE tenant_id = $1 AND calendar_id = $2 AND day = $3', [tenantId, id, day],
        );
        if (!rowCount) throw notFound('Day off');
        await note(client, tenantId, actorId, 'calendar.day_back', 'calendar', id, { day });
        return { day };
    }),
};

/** Closes a day. Anyone already booked on it is marked as needing a new time. */
async function takeDayOff(client, workspace, actorId, calendarId, { day, reason = '' }, now) {
    const tenantId = workspace.id;
    await calendar(client, tenantId, calendarId, { open: true });
    if (day < slots.localDate(now, workspace.timezone)) throw badRequest('That day has passed.');
    await client.query(
        `INSERT INTO days_off (tenant_id, calendar_id, day, reason, created_by) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (tenant_id, calendar_id, day) DO UPDATE SET reason = $4`,
        [tenantId, calendarId, day, reason, actorId],
    );
    const { rows } = await client.query(
        `UPDATE appointments SET status = 'needs_new_time', updated_at = $6
         WHERE tenant_id = $1 AND calendar_id = $2 AND status = 'booked' AND starts_at > $3
           AND (starts_at AT TIME ZONE $4)::date = $5
         RETURNING id`,
        [tenantId, calendarId, now, workspace.timezone, day, now],
    );
    await note(client, tenantId, actorId, 'calendar.day_off', 'calendar', calendarId, { day, affected: rows.length });
    return { day, affected: rows.map((r) => r.id) };
}

const addDayOff = (workspace, actorId, calendarId, fields, now = new Date()) => locked(workspace,
    (client) => takeDayOff(client, workspace, actorId, calendarId, fields, now));

const free = (workspace, calendarId, day, now = new Date()) => inWorkspace(workspace.id, async (client) => {
    const entry = await calendar(client, workspace.id, calendarId, { open: true });
    return (await freeOn(client, workspace, entry, day, now)).map((s) => ({ startsAt: s.startsAt, endsAt: s.endsAt }));
});

/** One day of the book: each calendar with its bookings and open times, and everything waiting for a new time. */
const dayView = (workspace, day, now = new Date()) => inWorkspace(workspace.id, async (client) => {
    const { rows: entries } = await client.query(
        `SELECT ${CALENDAR} FROM calendars WHERE tenant_id = $1 AND archived_at IS NULL ORDER BY lower(name)`, [workspace.id],
    );
    const { rows: booked } = await client.query(
        `SELECT ${APPOINTMENT} ${FROM} WHERE a.tenant_id = $1 AND (a.starts_at AT TIME ZONE $2)::date = $3 ORDER BY a.starts_at`,
        [workspace.id, workspace.timezone, day],
    );
    const { rows: waiting } = await client.query(
        `SELECT ${APPOINTMENT} ${FROM} WHERE a.tenant_id = $1 AND a.status = 'needs_new_time' ORDER BY a.starts_at LIMIT 200`,
        [workspace.id],
    );
    const result = [];
    for (const entry of entries) {
        const off = await client.query(
            'SELECT reason FROM days_off WHERE tenant_id = $1 AND calendar_id = $2 AND day = $3', [workspace.id, entry.id, day],
        );
        result.push({
            id: entry.id,
            name: entry.name,
            dayOff: off.rows[0] ? off.rows[0].reason : null,
            free: (await freeOn(client, workspace, entry, day, now)).map((s) => s.startsAt),
            appointments: booked.filter((a) => a.calendarId === entry.id),
        });
    }
    return { day, calendars: result, needsNewTime: waiting };
});

/** Books inside an open, locked transaction. */
async function insert(client, workspace, actorId, { calendarId, startsAt, name, phone, note: text = '', mayCall = null }, { source, callId = null, now }) {
    const tenantId = workspace.id;
    const entry = await calendar(client, tenantId, calendarId, { open: true });
    const parsed = normalizePhone(phone, workspace.defaultCallingCode);
    if (!parsed.ok) throw badRequest('That is not a usable phone number.', { reason: parsed.error });
    const slot = await assertFree(client, workspace, entry, new Date(startsAt), now);
    const twice = await client.query(
        `SELECT 1 FROM appointments WHERE tenant_id = $1 AND phone_e164 = $2 AND lower(person_name) = lower($3)
           AND status = 'booked' AND starts_at < $5 AND ends_at > $4`,
        [tenantId, parsed.e164, name, slot.startsAt, slot.endsAt],
    );
    if (twice.rowCount) throw conflict('This person already has an appointment at that time.');
    const { rows: [made] } = await client.query(
        `INSERT INTO appointments (tenant_id, calendar_id, lead_id, person_name, phone_e164, starts_at, ends_at, note, source, call_id, created_by, may_call)
         VALUES ($1, $2, (SELECT id FROM leads WHERE tenant_id = $1 AND phone_e164 = $4), $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
        [tenantId, calendarId, name, parsed.e164, slot.startsAt, slot.endsAt, text, source, callId, actorId, mayCall],
    );
    await note(client, tenantId, actorId, 'appointment.booked', 'appointment', made.id, { source });
    const booked = await find(client, tenantId, made.id);
    await visits.booked(client, workspace, actorId, booked.leadId);
    return booked;
}

const book = (workspace, actorId, fields, now = new Date()) => locked(workspace,
    (client) => insert(client, workspace, actorId, fields, { source: 'desk', now }));

async function moveTo(client, workspace, actorId, id, { startsAt, calendarId, mayCall = null }, now) {
    const tenantId = workspace.id;
    const current = await find(client, tenantId, id);
    if (CLOSE.includes(current.status)) throw conflict('This appointment is already closed.');
    const entry = await calendar(client, tenantId, calendarId ?? current.calendarId, { open: true });
    const slot = await assertFree(client, workspace, entry, new Date(startsAt), now, id);
    await client.query(
        `UPDATE appointments SET calendar_id = $3, starts_at = $4, ends_at = $5, status = 'booked', updated_at = $6,
                may_call = coalesce($7, may_call)
         WHERE tenant_id = $1 AND id = $2`,
        [tenantId, id, entry.id, slot.startsAt, slot.endsAt, now, mayCall],
    );
    await note(client, tenantId, actorId, 'appointment.moved', 'appointment', id, { from: current.startsAt, to: slot.startsAt });
    return find(client, tenantId, id);
}

const move = (workspace, actorId, id, fields, now = new Date()) => locked(workspace,
    (client) => moveTo(client, workspace, actorId, id, fields, now));

async function closeAs(client, workspace, actorId, id, status, now) {
    const current = await find(client, workspace.id, id);
    if (CLOSE.includes(current.status)) throw conflict('This appointment is already closed.');
    if (status !== 'cancelled' && new Date(current.startsAt) > now) throw conflict('That time has not come yet.');
    await client.query(
        'UPDATE appointments SET status = $3, updated_at = $4 WHERE tenant_id = $1 AND id = $2', [workspace.id, id, status, now],
    );
    await note(client, workspace.id, actorId, `appointment.${status}`, 'appointment', id, {});
    await visits.closed(client, workspace, actorId, current.leadId, status);
    return find(client, workspace.id, id);
}

const close = (workspace, actorId, id, { status }, now = new Date()) => locked(workspace,
    (client) => closeAs(client, workspace, actorId, id, status, now));

module.exports = { calendars, addDayOff, takeDayOff, free, freeOn, calendar, dayView, book, insert, move, moveTo, close, closeAs, find };
