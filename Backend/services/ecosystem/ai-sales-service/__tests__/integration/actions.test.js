'use strict';
const request = require('supertest');
const { createAuthServer } = require('@baalvion/auth-node');
const { loopback } = require('../../testing/loopback');
const app = loopback(require('../../app'));
const { pool } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');
const agents = require('../../service/agents');
const calls = require('../../service/calls');
const appointments = require('../../service/appointments');
const knowledge = require('../../service/knowledge');
const messages = require('../../service/messages');
const actions = require('../../service/agentActions');
const suppressions = require('../../service/suppressions');
const slots = require('../../domain/slots');
const { definitions, TOOLS } = require('../../domain/agentTools');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles: ['owner'] })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        post: (url, body) => request(app).post(`/v1${url}`).set(header).send(body),
    };
};

// A Wednesday morning in India.
const now = new Date('2026-12-09T09:00:00+05:30');
const TODAY = '2026-12-09';
const TOMORROW = '2026-12-10';
const everyDay = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: 600, end: 780 }));

let ws;
let agent;
let rao;
let counter = 0;

async function incoming(phone = `+91987000${String(1000 + (counter += 1))}`) {
    const call = await calls.registerInbound(ws, { agentId: agent.id, provider: 'exotel', providerCallId: `in-${(counter += 1)}`, phone }, now);
    return { id: call.id, phone };
}
const use = (call, name, parameters = {}, id = `t${(counter += 1)}`) => actions.run(ws, call.id, { id, name, parameters }, now);

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
    const made = await workspaces.create('drrao', { name: 'Rao Clinic', ownerUserId: 'drrao' });
    ws = await workspaces.membership(made.id, 'drrao');
    const draft = await agents.create(ws, 'drrao', { template: 'clinic', name: 'Lakshmi' });
    const saved = await agents.save(ws, 'drrao', draft.id, {
        revision: draft.revision, name: draft.name, config: { ...draft.config, businessInfo: 'Invented.', afterHoursMessage: 'Closed.' },
    });
    agent = await agents.publish(ws, 'drrao', saved.id, { revision: saved.revision });
    rao = await appointments.calendars.save(ws, 'drrao', null, { name: 'Dr Rao', slotMinutes: 30, hours: everyDay, agentBooks: true });
    await appointments.calendars.save(ws, 'drrao', null, { name: 'Dr Private', slotMinutes: 30, hours: everyDay });
    await knowledge.save(ws, 'drrao', null, { title: 'Fees', format: 'text', content: 'Check-up fee is 500 rupees.', inUse: true });
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

describe('looking things up', () => {
    test('answers from the library and keeps what it could not answer', async () => {
        const call = await incoming();
        expect(await use(call, 'search_knowledge', { question: 'what is the check-up fee' })).toMatchObject({ isError: false, text: expect.stringContaining('500 rupees') });
        expect((await use(call, 'search_knowledge', { question: 'do you do hair transplants' })).text).toContain('do not know');
        expect((await actions.forCall(ws, call.id)).map((a) => a.unanswered)).toEqual([null, 'do you do hair transplants']);
    });

    test('offers times only from calendars the business opened to the assistant', async () => {
        const call = await incoming();
        const free = (await use(call, 'check_free_times', { date: TOMORROW })).text;
        expect(free).toContain('Dr Rao, Thursday 10 December (2026-12-10): 10:00, 10:30');
        expect(free).not.toContain('Private');
        expect((await use(call, 'check_free_times', { doctor: 'private' })).isError).toBe(true);
        expect((await use(call, 'check_free_times')).text).toContain(TODAY);
    });
});

describe('the appointment book', () => {
    test('books once however often the request arrives, then moves and cancels', async () => {
        const call = await incoming();
        const wanted = { date: TOMORROW, time: '10:00', name: 'Asha Test', doctor: 'rao', may_call_if_changed: true };
        const first = await use(call, 'book_appointment', wanted, 'same');
        expect(first).toMatchObject({ isError: false, text: expect.stringContaining('Booked: Asha Test with Dr Rao') });
        expect(await use(call, 'book_appointment', wanted, 'same')).toEqual(first);

        const [mine] = (await appointments.dayView(ws, TOMORROW, now)).calendars.find((c) => c.id === rao.id).appointments;
        expect(mine).toMatchObject({ source: 'agent', callId: call.id, phone: call.phone, mayCall: true });
        expect((await use(call, 'find_my_appointments')).text).toContain(mine.id);

        expect((await use(call, 'move_appointment', { appointment_id: mine.id, date: TOMORROW, time: '11:30' })).isError).toBe(false);
        expect((await use(call, 'cancel_appointment', { appointment_id: mine.id })).isError).toBe(false);
        expect((await use(call, 'find_my_appointments')).text).toContain('No coming appointment');
        expect((await actions.forCall(ws, call.id)).filter((a) => a.summary)).toHaveLength(3);
    });

    test('will not take a time that is gone, and says so', async () => {
        await use(await incoming(), 'book_appointment', { date: TOMORROW, time: '12:00', name: 'First', doctor: 'Dr Rao' });
        const second = await use(await incoming(), 'book_appointment', { date: TOMORROW, time: '12:00', name: 'Second', doctor: 'Dr Rao' });
        expect(second).toMatchObject({ isError: true, text: 'Not done. That time is not free.' });
    });

    test('never shows or changes another caller’s appointment', async () => {
        const owner = await incoming();
        await use(owner, 'book_appointment', { date: TOMORROW, time: '12:30', name: 'Owner' });
        const mine = (await use(owner, 'find_my_appointments')).text.match(/Reference ([0-9a-f-]{36})/)[1];
        const stranger = await incoming();
        expect((await use(stranger, 'find_my_appointments')).text).not.toContain('Owner');
        expect(await use(stranger, 'cancel_appointment', { appointment_id: mine })).toMatchObject({ isError: true, text: expect.stringContaining('not found under this number') });
        const hidden = await incoming(null);
        expect((await use(hidden, 'cancel_appointment', { appointment_id: mine })).isError).toBe(true);
    });

    test('limits how many one call can take', async () => {
        const call = await incoming();
        const results = [];
        for (const time of ['10:00', '10:30', '11:00', '11:30']) {
            results.push(await use(call, 'book_appointment', { date: '2026-12-11', time, name: `Person ${time}` }));
        }
        expect(results.map((r) => r.isError)).toEqual([false, false, false, true]);
    });

    test('asks again rather than guessing at bad details', async () => {
        const call = await incoming();
        expect(await use(call, 'book_appointment', { date: 'tomorrow', time: '10', name: 'X Y' })).toMatchObject({ isError: true, text: expect.stringContaining('date, time') });
        expect((await actions.run(ws, call.id, { id: 'z', name: 'drop_everything', parameters: {} }, now)).isError).toBe(true);
    });
});

describe('messages and opting out', () => {
    test('keeps messages for staff, urgent ones first', async () => {
        const call = await incoming();
        await use(call, 'take_message', { message: 'Wants the doctor to ring.', name: 'Ravi' });
        await use(call, 'take_message', { message: 'Severe pain since morning.', urgent: true });
        const res = await as('drrao').get(`/workspaces/${ws.id}/messages`);
        expect(res.body.data.open[0]).toMatchObject({ urgent: true, phone: call.phone });
        const done = await as('drrao').post(`/workspaces/${ws.id}/messages/${res.body.data.open[0].id}`, { done: true });
        expect(done.body.data.doneAt).toBeTruthy();
        expect((await as('stranger').get(`/workspaces/${ws.id}/messages`)).status).toBe(404);
        expect((await as('drrao').get(`/workspaces/${ws.id}/calls/${call.id}/actions`)).body.data).toHaveLength(2);
    });

    test('puts a caller who asks on the do-not-contact list', async () => {
        const call = await incoming();
        expect((await use(call, 'stop_calling')).isError).toBe(false);
        expect((await suppressions.list(ws.id)).map((s) => s.value)).toContain(call.phone);
    });

    test('does nothing once the call is over', async () => {
        const call = await incoming();
        await calls.applyEvent(ws, call.id, { eventId: 'end', status: 'completed', at: now }, now);
        expect((await use(call, 'take_message', { message: 'Too late' })).isError).toBe(true);
        expect((await messages.list(ws)).open.some((m) => m.body === 'Too late')).toBe(false);
    });
});

describe('the definitions given to the voice provider', () => {
    test('describe every tool and only ask for fields the service reads', () => {
        const listed = definitions();
        expect(listed.map((d) => d.name)).toEqual(Object.keys(TOOLS));
        for (const d of listed) expect(Object.keys(d.parameters.properties).sort()).toEqual(Object.keys(TOOLS[d.name].input.shape).sort());
    });
});
