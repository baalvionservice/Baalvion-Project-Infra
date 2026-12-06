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
const knowledge = require('../../service/knowledge');
const appointments = require('../../service/appointments');
const actions = require('../../service/agentActions');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId, roles = ['owner']) => {
    const bearer = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(bearer),
        post: (url, body) => request(app).post(`/v1${url}`).set(bearer).send(body),
    };
};
const operator = () => as('op', ['super_admin']);

let ws;
let bare;

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
    ws = await workspaces.membership((await workspaces.create('drrao', { name: 'Rao Clinic', ownerUserId: 'drrao' })).id, 'drrao');
    bare = await workspaces.create('drsen', { name: 'Sen Clinic', ownerUserId: 'drsen' });
    await workspaces.create('op', { name: 'Demo Clinic', ownerUserId: 'op', isDemo: true });
    const draft = await agents.create(ws, 'drrao', { template: 'clinic', name: 'Lakshmi' });
    const saved = await agents.save(ws, 'drrao', draft.id, {
        revision: draft.revision, name: draft.name, config: { ...draft.config, businessInfo: 'Invented.', afterHoursMessage: 'Closed.' },
    });
    const agent = await agents.publish(ws, 'drrao', saved.id, { revision: saved.revision });
    await knowledge.save(ws, 'drrao', null, { title: 'Fees', format: 'text', content: 'Check-up 500.', inUse: true });
    await appointments.calendars.save(ws, 'drrao', null, { name: 'Dr Rao', slotMinutes: 30, agentBooks: true, hours: [{ day: 1, start: 600, end: 780 }] });
    const call = await calls.registerInbound(ws, { agentId: agent.id, provider: 'exotel', providerCallId: 'c1', phone: '+919870001234' });
    await actions.run(ws, call.id, { id: 'a', name: 'take_message', parameters: { message: 'Severe pain', name: 'Private Person', urgent: true } });
    await actions.run(ws, call.id, { id: 'b', name: 'search_knowledge', parameters: { question: 'do you fit implants' } });
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

test('shows set-up and activity for real businesses without anything a caller said', async () => {
    const res = await operator().get('/platform/activity');
    expect(res.status).toBe(200);
    expect(res.body.data.businesses.map((b) => b.name)).toEqual(['Rao Clinic', 'Sen Clinic']);
    const [rao, sen] = res.body.data.businesses;
    expect(rao.setup).toEqual({ plan: false, agent: true, knowledge: true, calendar: true, number: false, approval: false });
    expect(rao.week).toMatchObject({ incoming: 1, unanswered: 1, failed: 0 });
    expect(rao.waiting).toMatchObject({ messages: 1, urgent: 1, toRing: 0 });
    expect(rao.live).toEqual([expect.objectContaining({ direction: 'inbound', status: 'ringing' })]);
    expect(Object.values(sen.setup).some(Boolean)).toBe(false);
    for (const secret of ['Private Person', 'Severe pain', '9870001234', 'implants']) expect(res.text).not.toContain(secret);
});

test('staff can record what kind of business each account is', async () => {
    expect((await operator().get('/platform/activity')).body.data.sectors).toContainEqual({ id: 'dental', label: 'Dentist' });
    expect((await operator().post(`/platform/activity/${bare.id}/sector`, { industry: 'astrology' })).status).toBe(400);
    expect((await as('drsen').post(`/platform/activity/${bare.id}/sector`, { industry: 'dental' })).status).toBe(403);
    expect((await operator().post(`/platform/activity/${bare.id}/sector`, { industry: 'dental' })).status).toBe(200);
    expect((await operator().get(`/platform/activity/${bare.id}`)).body.data.industry).toBe('dental');

    const made = await operator().post('/workspaces', { name: 'Skyline Homes', ownerUserId: 'dev', industry: 'real_estate' });
    expect(made.body.data.industry).toBe('real_estate');
});

test('is for Baalvion staff only', async () => {
    expect((await as('drrao').get('/platform/activity')).status).toBe(403);
    expect((await as('drrao').get(`/platform/activity/${ws.id}`)).status).toBe(403);
    expect((await operator().get(`/platform/activity/${bare.id}`)).body.data.name).toBe('Sen Clinic');
});
