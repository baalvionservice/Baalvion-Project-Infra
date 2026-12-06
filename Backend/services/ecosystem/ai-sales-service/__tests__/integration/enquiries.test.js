'use strict';
const request = require('supertest');
const { createAuthServer } = require('@baalvion/auth-node');
const { loopback } = require('../../testing/loopback');
const app = loopback(require('../../app'));
const { pool } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles: ['owner'] })}` };
    const send = (method) => (url, body) => request(app)[method](`/v1${url}`).set(header).send(body);
    return { get: send('get'), post: send('post') };
};
const boss = as('boss');

let base;
let ws;
let web;

const source = (changes = {}) => ({ name: 'Website form', projectId: null, consentText: 'You may ring me about my enquiry.', channels: ['voice'], ...changes });
const send = (key, body) => request(app).post(`/public/enquiries/${key}`).send(body);
const state = async () => (await boss.get(base)).body.data;
const leadCalled = async (name) => (await boss.get(`/workspaces/${ws.id}/leads?search=${name}`)).body.data.items[0];

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
    const made = await workspaces.create('boss', { name: 'Hill Homes', ownerUserId: 'boss', industry: 'real_estate' });
    await workspaces.setMember(made.id, 'boss', { userId: 'seller', role: 'sales' });
    ws = await workspaces.membership(made.id, 'boss');
    base = `/workspaces/${ws.id}/lead-sources`;
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

test('only a manager makes a source, and consent needs its words', async () => {
    await as('seller').get(base).expect(403);
    await as('stranger').get(base).expect(404);
    await boss.post(base, source({ consentText: '' })).expect(400);
    web = (await boss.post(base, source()).expect(201)).body.data;
    expect(web.key).toMatch(new RegExp(`^${ws.id}\\.`));
    await boss.post(base, source({ name: 'website FORM' })).expect(409);
    expect(JSON.stringify(await state())).not.toContain(web.key.split('.')[1]);
});

test('a ticked form makes a lead who may be rung', async () => {
    expect((await request(app).get(`/public/enquiries/${web.key}`).expect(200)).body.data).toEqual({ business: 'Hill Homes', consentText: 'You may ring me about my enquiry.' });
    await send(web.key, { name: 'Asha Web', phone: '98700 11111', message: 'Want a 2 BHK', consent: 'yes' }).expect(201);
    const lead = await leadCalled('Asha');
    expect(lead).toMatchObject({ phone: '+919870011111', source: 'Website form', stage: 'eligible', notes: 'Want a 2 BHK' });
});

test('without the tick nobody may be contacted', async () => {
    await send(web.key, { name: 'Quiet Person', phone: '9870022222' }).expect(201);
    expect((await leadCalled('Quiet')).stage).toBe('consent_pending');
});

test('tells the sender nothing about who is already known, and counts a repeat once', async () => {
    const first = await send(web.key, { name: 'Asha Web', phone: '+919870011111', message: 'Again', id: 'x-1' });
    const again = await send(web.key, { name: 'Asha Web', phone: '+919870011111', message: 'Again', id: 'x-1' });
    expect(again.body).toEqual(first.body);
    const { sources, recent } = await state();
    expect(sources[0].received).toBe(3);
    expect(recent[0]).toMatchObject({ outcome: 'merged', message: 'Again', fullName: 'Asha Web' });
});

test('reads a Google lead form, and records its test without making a lead', async () => {
    const answers = (id, extra = {}) => ({
        lead_id: id, google_key: 'ignored', user_column_data: [{ column_id: 'FULL_NAME', string_value: 'Gita Ads' }, { column_id: 'PHONE_NUMBER', string_value: '+919870033333' }], ...extra,
    });
    await send(web.key, answers('g-test', { is_test: true })).expect(201);
    expect(await leadCalled('Gita')).toBeUndefined();
    await send(web.key, answers('g-1')).expect(201);
    expect(await leadCalled('Gita')).toMatchObject({ phone: '+919870033333', stage: 'consent_pending' });
});

test('keeps an unusable enquiry in view and takes a plain web form', async () => {
    await send(web.key, { name: 'No Contact' }).expect(400);
    expect((await state()).recent[0]).toMatchObject({ outcome: 'rejected', leadId: null });
    await request(app).post(`/public/enquiries/${web.key}`).type('form').send('full_name=Form+Poster&mobile=9870044444').expect(201);
    expect(await leadCalled('Poster')).toBeTruthy();
});

test('a wrong, old or switched-off address does not exist', async () => {
    await send(`${ws.id}.${'a'.repeat(32)}`, { phone: '9870055555' }).expect(404);
    await send('nonsense', { phone: '9870055555' }).expect(404);
    await send(`00000000-0000-0000-0000-000000000000.${'a'.repeat(32)}`, {}).expect(404);
    const renewed = (await boss.post(`${base}/${web.id}/renew`).expect(200)).body.data;
    await send(web.key, { phone: '9870055555' }).expect(404);
    await send(renewed.key, { phone: '9870055555' }).expect(201);
    await boss.post(`${base}/${web.id}/active`, { active: false }).expect(200);
    await send(renewed.key, { phone: '9870066666' }).expect(404);
    await request(app).post(`/public/enquiries/${renewed.key}`).set('x-gateway-signature', 'x').send({}).expect(404);
});
