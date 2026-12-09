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
const actions = require('../../service/agentActions');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles: ['owner'] })}` };
    const send = (method) => (url, body) => request(app)[method](`/v1${url}`).set(header).send(body);
    return { get: send('get'), post: send('post'), put: send('put') };
};
const builder = as('builder');
const seller = as('seller');

const now = new Date('2026-12-09T09:00:00+05:30');
let ws;
let base;
let agent;
let project;
let calendar;

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
    const made = await workspaces.create('builder', { name: 'Hill Homes', ownerUserId: 'builder', industry: 'real_estate' });
    await workspaces.setMember(made.id, 'builder', { userId: 'seller', role: 'sales' });
    ws = await workspaces.membership(made.id, 'builder');
    base = `/workspaces/${ws.id}/property`;
    const draft = await agents.create(ws, 'builder', { template: 'real_estate', name: 'Lakshmi' });
    const saved = await agents.save(ws, 'builder', draft.id, {
        revision: draft.revision, name: draft.name, config: { ...draft.config, direction: 'both', businessInfo: 'Invented.', afterHoursMessage: 'Closed.' },
    });
    agent = await agents.publish(ws, 'builder', saved.id, { revision: saved.revision });
    calendar = await appointments.calendars.save(ws, 'builder', null, {
        name: 'Site visits', slotMinutes: 60, agentBooks: true, hours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: 600, end: 1020 })),
    });
    project = (await builder.post(`/workspaces/${ws.id}/projects`, { name: 'Hill View' })).body.data;
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

const home = (changes = {}) => ({ code: 'A1', configuration: '2bhk', areaSqft: '640', price: '4800000', currency: 'INR', floor: '', note: '', ...changes });
const incoming = async (ref) => (await calls.registerInbound(ws, { agentId: agent.id, provider: 'exotel', providerCallId: ref, phone: `+9198700${ref}` }, now)).id;
let n = 0;
const act = (callId, name, parameters) => actions.run(ws, callId, { id: `t${(n += 1)}`, name, parameters }, now);
const homes = async () => (await builder.get(`${base}/homes`)).body.data;
const byCode = async (code) => (await homes()).find((h) => h.code === code);

describe('homes for sale', () => {
    test('are added by a manager, once per number', async () => {
        await builder.put(`${base}/projects/${project.id}`, {
            city: 'Pune', locality: 'Baner', registrationNumber: 'REG-1', possessionNote: 'As agreed in writing', description: '',
        }).expect(200);
        await seller.post(`${base}/projects/${project.id}/homes`, home()).expect(403);
        await builder.post(`${base}/projects/${project.id}/homes`, home()).expect(201);
        await builder.post(`${base}/projects/${project.id}/homes`, home({ code: 'a1' })).expect(409);
        await builder.post(`${base}/projects/${project.id}/homes`, home({ price: '48 lakh' })).expect(400);
    });

    test('come in from a price list, and a changed price needs approval again', async () => {
        const csv = 'unit,type,carpet area,price\nA1,2BHK,640,4800000\nA2,3BHK,900,7600000\nA3,1BHK,400,bad\n';
        const first = (await builder.post(`${base}/projects/${project.id}/price-list`, { csv, currency: 'INR' }).expect(200)).body.data;
        expect(first).toMatchObject({ added: 1, changed: 0, unchanged: 1 });
        expect(first.problems).toHaveLength(1);
        const ids = (await homes()).map((h) => h.id);
        await builder.post(`${base}/homes/approval`, { unitIds: ids, approved: true }).expect(200);
        await builder.post(`${base}/projects/${project.id}/price-list`, { csv: 'unit,type,carpet area,price\nA1,2BHK,640,4800000\nA2,3BHK,900,7700000\n', currency: 'INR' });
        expect((await byCode('A1')).approvedAt).not.toBeNull();
        expect((await byCode('A2')).approvedAt).toBeNull();
    });

    test('are quoted by the assistant only when approved and free', async () => {
        const call = await incoming('10001');
        const found = await act(call, 'find_homes', { max_budget: 10000000 });
        expect(found.text).toContain('number A1');
        expect(found.text).toContain('INR 4800000');
        expect(found.text).not.toContain('A2');
        expect((await act(call, 'find_homes', { max_budget: '1000000' })).text).toContain('No approved home');
        expect((await act(call, 'find_homes', { configuration: '2 BHK', area: 'Wakad' })).text).toContain('None of these is in the area');
    });
});

describe('a buyer', () => {
    let leadId;

    test('who rings in is written down with what they said, and consent only if they gave it', async () => {
        const call = await incoming('20001');
        await act(call, 'save_buyer_needs', { name: 'Asha', configuration: '2bhk', max_budget: '50,00,000', area: 'Baner', timeline: 'now' });
        const lead = (await builder.get(`/workspaces/${ws.id}/leads?search=Asha`)).body.data.items[0];
        leadId = lead.id;
        expect(lead).toMatchObject({ stage: 'consent_pending', source: 'Phone call' });
        await act(call, 'save_buyer_needs', { financing: 'loan_approved', may_call_back: true });
        const view = (await builder.get(`${base}/buyers/${leadId}`)).body.data;
        expect(view.profile).toMatchObject({ configurations: ['2bhk'], budgetMax: '5000000.00', timeline: 'now', financing: 'loan_approved' });
        expect(view.matches.map((m) => m.code)).toEqual(['A1']);
        expect(view.calls).toHaveLength(1);
        expect((await builder.get(`/workspaces/${ws.id}/leads/${leadId}`)).body.data.stage).toBe('eligible');
    });

    test('moves with their site visit and rises in the list', async () => {
        const visit = await appointments.book(ws, 'seller', {
            calendarId: calendar.id, startsAt: '2026-12-09T11:00:00+05:30', name: 'Asha', phone: '+919870020001',
        }, now);
        expect((await builder.get(`/workspaces/${ws.id}/leads/${leadId}`)).body.data.stage).toBe('visit_booked');
        await appointments.close(ws, 'seller', visit.id, { status: 'attended' }, new Date('2026-12-09T13:00:00+05:30'));
        expect((await builder.get(`/workspaces/${ws.id}/leads/${leadId}`)).body.data.stage).toBe('visit_completed');
        const [first] = (await seller.get(`${base}/priority`)).body.data;
        expect(first).toMatchObject({ id: leadId, score: { band: 'hot' } });
    });

    test('is handed to one salesperson at a time', async () => {
        const call = await incoming('30001');
        await act(call, 'hand_to_sales', { reason: 'Wants to discuss the price', name: 'Ravi' });
        const again = await act(call, 'hand_to_sales', { reason: 'Still waiting' });
        expect(again.text).toContain('already');
        const [waiting] = (await seller.get(`${base}/handoffs`)).body.data;
        expect(waiting).toMatchObject({ fullName: 'Ravi', status: 'open' });
        await seller.post(`${base}/handoffs/${waiting.id}/done`, { outcome: 'Spoke' }).expect(409);
        await seller.post(`${base}/handoffs/${waiting.id}/take`).expect(200);
        await builder.post(`${base}/handoffs/${waiting.id}/take`).expect(409);
        await seller.post(`${base}/handoffs/${waiting.id}/done`, { outcome: 'Spoke, will visit' }).expect(200);
    });

    test('takes a home step by step, then gets after-sale help', async () => {
        const unit = await byCode('A1');
        await seller.post(`${base}/buyers/${leadId}/bookings`, { unitId: unit.id, holdUntil: '2020-01-01' }).expect(400);
        const deal = (await seller.post(`${base}/buyers/${leadId}/bookings`, { unitId: unit.id, holdUntil: '2099-01-01' }).expect(201)).body.data;
        await seller.post(`${base}/buyers/${leadId}/bookings`, { unitId: unit.id, holdUntil: '2099-01-01' }).expect(409);
        expect((await byCode('A1')).status).toBe('held');
        await builder.put(`${base}/homes/${unit.id}`, home({ price: '1' })).expect(409);
        const at = `${base}/bookings/${deal.id}`;
        await seller.post(`${at}/advance`, { to: 'booked' }).expect(403);
        await builder.post(`${at}/advance`, { to: 'booked' }).expect(409);
        await builder.put(`${at}/money`, { agreedPrice: '4750000', tokenAmount: '100000', tokenReference: 'Cheque 1', tokenOn: null }).expect(400);
        await builder.put(`${at}/money`, { agreedPrice: '4750000', tokenAmount: '100000.50', tokenReference: 'Cheque 1', tokenOn: '2026-01-05' }).expect(200);
        await seller.post(`${at}/requests`, { kind: 'document', detail: 'Copy of the form', dueOn: null }).expect(409);
        await builder.post(`${at}/advance`, { to: 'completed' }).expect(409);
        await builder.post(`${at}/advance`, { to: 'booked' }).expect(200);
        expect((await byCode('A1')).status).toBe('booked');
        expect((await builder.get(`/workspaces/${ws.id}/leads/${leadId}`)).body.data.stage).toBe('won');
        const ticked = (await builder.post(`${at}/checklist`, { item: 'booking_form', done: true })).body.data;
        expect(ticked.checklist).toEqual(['booking_form']);
        await seller.post(`${at}/requests`, { kind: 'document', detail: 'Copy of the form', dueOn: '2020-01-01' }).expect(201);
        const summary = (await builder.get(`${base}/overview`)).body.data;
        expect(summary.requests).toEqual({ open: 1, overdue: 1 });
        expect(summary.homes).toMatchObject({ booked: 1 });
        const [open] = (await seller.get(`${base}/requests`)).body.data;
        await seller.post(`${base}/requests/${open.id}/done`, { resolution: 'Sent' }).expect(200);
        const phone = (await builder.get(`${base}/sources`)).body.data.find((s) => s.source === 'Phone call');
        expect(phone).toMatchObject({ visitBooked: 1, visited: 1, bought: 1 });
    });

    test('who cancels frees the home and goes back to follow-up', async () => {
        const [deal] = (await builder.get(`${base}/buyers/${leadId}/bookings`)).body.data;
        await builder.post(`${base}/bookings/${deal.id}/cancel`, { reason: 'Loan refused' }).expect(200);
        expect((await byCode('A1')).status).toBe('available');
        expect((await builder.get(`/workspaces/${ws.id}/leads/${leadId}`)).body.data.stage).toBe('follow_up');
    });
});

test('shows managers what each person on the team has done, and nobody else', async () => {
    await seller.get(`${base}/team`).expect(403);
    const rows = (await builder.get(`${base}/team`).expect(200)).body.data;
    expect(rows.find((r) => r.userId === 'seller')).toMatchObject({ role: 'sales', taken: 1, closed: 1, holds: 1, booked: 0 });
    expect(rows.find((r) => r.userId === 'builder')).toMatchObject({ role: 'owner', requestsDone: 0 });
});

test('belongs to property businesses and to their own team only', async () => {
    const clinic = await workspaces.create('doctor', { name: 'A Clinic', ownerUserId: 'doctor', industry: 'dental' });
    await as('doctor').get(`/workspaces/${clinic.id}/property/overview`).expect(404);
    await as('doctor').get(`${base}/overview`).expect(404);
    const other = await workspaces.create('rival', { name: 'Rival Homes', ownerUserId: 'rival', industry: 'real_estate' });
    expect((await as('rival').get(`/workspaces/${other.id}/property/homes`)).body.data).toEqual([]);
    const unit = await byCode('A2');
    await as('rival').post(`/workspaces/${other.id}/property/homes/approval`, { unitIds: [unit.id], approved: true }).expect(404);
    const clinicWs = await workspaces.membership(clinic.id, 'doctor');
    expect((await actions.run(clinicWs, '00000000-0000-0000-0000-000000000000', { id: 'x', name: 'find_homes', parameters: {} }, now)).text).toContain('no such tool');
});
