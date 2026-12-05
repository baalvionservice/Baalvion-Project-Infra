'use strict';
const { pool } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');
const agents = require('../../service/agents');
const calls = require('../../service/calls');
const appointments = require('../../service/appointments');
const messages = require('../../service/messages');
const actions = require('../../service/agentActions');

const SCHEMA = process.env.DB_SCHEMA;
const now = new Date('2026-12-09T09:00:00+05:30');
const TOMORROW = '2026-12-10';

let ws;
let agent;
let n = 0;

const incoming = async (phone = `+91987100${String(1000 + (n += 1))}`) => ({
    phone, id: (await calls.registerInbound(ws, { agentId: agent.id, provider: 'exotel', providerCallId: `m-${(n += 1)}`, phone }, now)).id,
});
const use = (call, name, parameters = {}) => actions.run(ws, call.id, { id: `t${(n += 1)}`, name, parameters }, now);
const about = async (call) => (await messages.list(ws)).open.filter((m) => m.callId === call.id);

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
    const made = await workspaces.create('drshah', { name: 'Shah Clinic', ownerUserId: 'drshah', industry: 'healthcare' });
    ws = await workspaces.membership(made.id, 'drshah');
    const draft = await agents.create(ws, 'drshah', { template: 'womens_clinic', name: 'Lakshmi' });
    expect(draft.safetyRules.join(' ')).toContain('Never diagnose');
    const saved = await agents.save(ws, 'drshah', draft.id, {
        revision: draft.revision, name: draft.name, config: { ...draft.config, businessInfo: 'Invented.', afterHoursMessage: 'Closed.' },
    });
    agent = await agents.publish(ws, 'drshah', saved.id, { revision: saved.revision });
    await appointments.calendars.save(ws, 'drshah', null, {
        name: 'Dr Shah', slotMinutes: 30, agentBooks: true, hours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: 600, end: 780 })),
    });
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

test('a message with warning words is made urgent, once, and the assistant is told what to say', async () => {
    const call = await incoming();
    const result = await use(call, 'take_message', { message: 'Pregnant, there is bleeding since morning' });
    expect(result.text).toMatch(/^SAFETY FIRST.*112/);
    expect(await about(call)).toEqual([expect.objectContaining({ urgent: true, body: expect.stringContaining('bleeding') })]);
});

test('warning words in another request still reach the staff', async () => {
    const call = await incoming();
    expect((await use(call, 'search_knowledge', { question: 'what to do for chest pain' })).text).toContain('SAFETY FIRST');
    await use(call, 'search_knowledge', { question: 'chest pain is worse' });
    expect(await about(call)).toEqual([expect.objectContaining({ urgent: true })]);
});

test('warning words that only the transcript holds raise a message when the call ends', async () => {
    const call = await incoming();
    const finish = () => calls.applyEvent(ws, call.id, {
        eventId: 'end', status: 'completed', at: now,
        transcript: [{ speaker: 'agent', text: 'Is it an emergency?' }, { speaker: 'caller', text: 'mujhe saans nahi aa rahi' }],
    }, now);
    await finish();
    await finish();
    expect(await about(call)).toEqual([expect.objectContaining({ urgent: true, body: expect.stringContaining('saans') })]);
    const quiet = await incoming();
    await calls.applyEvent(ws, quiet.id, { eventId: 'end', status: 'completed', at: now, transcript: [{ speaker: 'agent', text: 'Any emergency or chest pain?' }, { speaker: 'caller', text: 'No, only a check-up' }] }, now);
    expect(await about(quiet)).toEqual([]);
});

test('a shared phone hears only about the name given', async () => {
    const call = await incoming('+919871009999');
    await use(call, 'book_appointment', { date: TOMORROW, time: '10:00', name: 'Meena Shah' });
    await use(call, 'book_appointment', { date: TOMORROW, time: '10:30', name: 'Rita Rao' });
    expect(await use(call, 'find_my_appointments')).toMatchObject({ isError: true, text: expect.stringContaining('patient’s name') });
    const mine = (await use(call, 'find_my_appointments', { patient_name: 'Meena' })).text;
    expect(mine).toContain('Meena Shah');
    expect(mine).not.toContain('Rita');
    const other = (await use(call, 'find_my_appointments', { patient_name: 'Sunil' })).text;
    expect(other).not.toMatch(/Meena|Rita/);
});

test('will not book finding out the sex of a baby', async () => {
    const call = await incoming();
    const result = await use(call, 'book_appointment', { date: TOMORROW, time: '11:00', name: 'Asha', reason: 'scan to know ladka ya ladki' });
    expect(result).toMatchObject({ isError: true, text: expect.stringContaining('not offered') });
});
