'use strict';
const request = require('supertest');
const { createAuthServer } = require('@baalvion/auth-node');
const { loopback } = require('../../testing/loopback');
const app = loopback(require('../../app'));
const { pool, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');
const agents = require('../../service/agents');
const calls = require('../../service/calls');
const appointments = require('../../service/appointments');
const actions = require('../../service/agentActions');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId) => ({
    get: (url) => request(app).get(`/v1${url}`).set({ Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles: ['owner'] })}` }),
});

// Half past midnight in India is still the previous day in UTC.
const justAfterMidnight = new Date('2026-12-09T00:30:00+05:30');
const morning = new Date('2026-12-09T09:00:00+05:30');

let ws;
let agent;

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
    await appointments.calendars.save(ws, 'drrao', null, {
        name: 'Dr Rao', slotMinutes: 30, agentBooks: true, hours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: 600, end: 780 })),
    });
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

async function incoming(ref, at) {
    const call = await calls.registerInbound(ws, { agentId: agent.id, provider: 'exotel', providerCallId: ref, phone: `+91987000${ref}` }, at);
    return call.id;
}

test('counts a day on the business’s own clock', async () => {
    const first = await incoming('1001', justAfterMidnight);
    const second = await incoming('1002', morning);
    await incoming('1003', new Date('2026-12-08T23:30:00+05:30'));
    let n = 0;
    const use = (callId, name, parameters, at = morning) => actions.run(ws, callId, { id: `r${(n += 1)}`, name, parameters }, at);
    await use(first, 'search_knowledge', { question: 'Do you do braces?' }, justAfterMidnight);
    await use(second, 'search_knowledge', { question: 'do you do braces' });
    await use(second, 'book_appointment', { date: '2026-12-10', time: '10:00', name: 'Meena' });
    await use(second, 'take_message', { message: 'Pain in tooth', urgent: true });
    await calls.applyEvent(ws, second, { eventId: 'a', status: 'completed', at: morning, durationSeconds: 95, summary: 'Booked a visit.' }, morning);
    await calls.applyEvent(ws, first, { eventId: 'b', status: 'no_answer', at: justAfterMidnight }, justAfterMidnight);
    // The test books "today" on a fixed clock; the row's own creation time is real, so it is set to match.
    await inWorkspace(ws.id, (c) => c.query('UPDATE appointments SET created_at = $1 WHERE tenant_id = $2', [morning, ws.id]));

    const { body } = await as('drrao').get(`/workspaces/${ws.id}/report?day=2026-12-09`);
    const report = body.data;
    expect(report.totals).toMatchObject({ incoming: 2, incomingAnswered: 1, outgoing: 0, talkSeconds: 95, unmeasured: 0 });
    expect(report.booked).toEqual({ byAssistant: 1, byStaff: 0 });
    expect(report.acted).toMatchObject({ messages: 1, moved: 0, stopped: 0 });
    expect(report.unanswered).toEqual([expect.objectContaining({ times: 2 })]);
    expect(report.coming).toEqual([expect.objectContaining({ name: 'Meena', source: 'agent' })]);
    expect(report.attention).toEqual({ messages: 1, urgent: 1, needNewTime: 0, toRingYourself: 0, toCheck: 0 });
    expect(report.calls.find((c) => c.id === second)).toMatchObject({ summary: 'Booked a visit.', did: [expect.stringContaining('Booked Meena'), 'Urgent message'] });
});

test('an empty day is all zeros, and outsiders see nothing', async () => {
    const { body } = await as('drrao').get(`/workspaces/${ws.id}/report?day=2026-01-01`);
    expect(body.data).toMatchObject({ totals: { incoming: 0, talkSeconds: 0 }, calls: [], unanswered: [], coming: [] });
    expect((await as('stranger').get(`/workspaces/${ws.id}/report?day=2026-12-09`)).status).toBe(404);
    expect((await as('drrao').get(`/workspaces/${ws.id}/report?day=2026-13-40`)).status).toBe(400);
    expect((await as('drrao').get(`/workspaces/${ws.id}/attention`)).body.data.urgent).toBe(1);
});
