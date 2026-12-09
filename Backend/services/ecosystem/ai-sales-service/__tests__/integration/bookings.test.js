'use strict';
const request = require('supertest');
const { createAuthServer } = require('@baalvion/auth-node');
const { loopback } = require('../../testing/loopback');
const app = loopback(require('../../app'));
const { pool } = require('../../db');
const { migrate } = require('../../migrate');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId, roles) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        post: (url, body) => request(app).post(`/v1${url}`).set(header).send(body),
    };
};
const boss = as('boss', ['platform_admin']);

let visitor = 0;
const good = (changes = {}) => ({
    businessName: 'Sample Dental', personName: 'Dr Asha', industry: 'dental', country: 'IN', phone: '98765 43210', agreed: true, ...changes,
});
const book = (body, from = `visitor-${(visitor += 1)}`) => request(app).post('/public/bookings').set('x-visitor-address', from).send(body);

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

test('takes a request without an account, once per number a day, and says the same both times', async () => {
    const first = await book(good());
    expect(first.status).toBe(201);
    const again = await book(good({ businessName: 'Other name', phone: '+919876543210' }));
    expect(again.body).toEqual(first.body);
    const { body } = await boss.get('/platform/bookings');
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({ businessName: 'Sample Dental', phone: '+919876543210', status: 'new', advance: null });
});

test('refuses what it cannot use', async () => {
    expect((await book(good({ agreed: false }))).status).toBe(400);
    expect((await book(good({ industry: 'casino' }))).status).toBe(400);
    expect((await book(good({ industry: 'education' }))).status).toBe(400);
    expect((await book(good({ country: 'GB', phone: '07700 900123' }))).status).toBe(400);
    expect((await book(good({ status: 'closed' }))).status).toBe(400);
    expect((await book(good({ email: 'nope' }))).status).toBe(400);
});

test('limits one visitor', async () => {
    const codes = [];
    for (let i = 0; i < 7; i += 1) codes.push((await book(good({ phone: `987650000${i}` }), 'one-address')).status);
    expect(codes).toEqual([201, 201, 201, 201, 201, 429, 429]);
});

test('tells a visitor only the name of a business, for its sign-in page', async () => {
    const workspaces = require('../../service/workspaces');
    const made = await workspaces.create('boss', { name: 'Hill Homes', ownerUserId: 'owner1' });
    const ask = (id, from = 'brand-visitor') => request(app).get(`/public/brand/${id}`).set('x-visitor-address', from);
    expect((await ask(made.id)).body.data).toEqual({ name: 'Hill Homes' });
    expect((await ask('00000000-0000-0000-0000-000000000000')).status).toBe(404);
    expect((await ask('not-an-id')).status).toBe(404);
    expect((await request(app).get(`/public/brand/${made.id}`).set('x-gateway-signature', '').set('x-visitor-address', 'x')).status).toBe(404);
    const demo = await workspaces.create('boss', { name: 'Demo: Dentist', ownerUserId: 'owner2', isDemo: true });
    expect((await ask(demo.id)).status).toBe(404);
});

test('refuses a request forwarded by the gateway', async () => {
    const forwarded = await book(good({ phone: '9123456780' })).set('x-gateway-signature', '');
    expect(forwarded.status).toBe(404);
});

test('only Baalvion staff see bookings, and an advance is written down once', async () => {
    expect((await as('someone', ['owner']).get('/platform/bookings')).status).toBe(403);
    expect((await request(app).get('/v1/platform/bookings')).status).toBe(401);
    const [one] = (await boss.get('/platform/bookings')).body.data;
    const advance = { amount: '5000.50', currency: 'INR', reference: 'UPI 1234', receivedOn: '2026-12-05' };
    expect((await boss.post(`/platform/bookings/${one.id}/advance`, { ...advance, amount: '0' })).status).toBe(400);
    const saved = await boss.post(`/platform/bookings/${one.id}/advance`, advance);
    expect(saved.body.data.advance).toEqual(advance);
    expect((await boss.post(`/platform/bookings/${one.id}/advance`, advance)).status).toBe(409);
    expect((await boss.post(`/platform/bookings/${one.id}`, { status: 'contacted' })).body.data.status).toBe('contacted');
});
