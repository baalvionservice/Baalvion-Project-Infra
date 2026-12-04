'use strict';
const request = require('supertest');
const { loopback } = require('../../testing/loopback');
const { createAuthServer } = require('@baalvion/auth-node');
const app = loopback(require('../../app'));
const { pool } = require('../../db');
const { migrate } = require('../../migrate');

const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId, roles) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles })}` };
    return {
        get: (url) => request(app).get(`/v1/platform/costs${url}`).set(header),
        post: (url, body) => request(app).post(`/v1/platform/costs${url}`).set(header).send(body),
    };
};
const operator = () => as('op', ['super_admin']);

const telephony = { component: 'telephony', provider: 'Example', label: 'Per pulse', currency: 'INR', amountPerMinute: '0.60', pulseSeconds: 30, source: 'test figure' };
const voice = { component: 'voice_agent', provider: 'Example', label: 'Agent minute', currency: 'USD', amountPerMinute: '0.05', pulseSeconds: 1, source: 'test figure', verified: true };

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${process.env.DB_SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${process.env.DB_SCHEMA} CASCADE`);
    await pool.end();
});

test('costs are closed to customers, whatever their token calls them', async () => {
    for (const who of [as('alice', ['owner']), as('admin', ['admin'])]) {
        expect((await who.get('/rates')).status).toBe(403);
        expect((await who.post('/rates', telephony)).status).toBe(403);
        expect((await who.get('/tiers')).status).toBe(403);
    }
});

test('rates make a tier, and a tier prices a call', async () => {
    const a = (await operator().post('/rates', telephony)).body.data;
    const b = (await operator().post('/rates', voice)).body.data;
    expect(a.amountPerMinute).toBe('0.600000');

    const body = { name: 'Standard', pricePerMinute: '8', pricePulseSeconds: 60, rateIds: [a.id, b.id] };
    expect((await operator().post('/tiers', body)).status).toBe(400);
    const tier = (await operator().post('/tiers', { ...body, usdInr: '90' })).body.data;

    const quote = (await operator().post('/quote', { tierId: tier.id, durationSeconds: 90 })).body.data;
    // 90 s of telephony at 0.60, plus 90 s at $0.05 and 90 rupees to the dollar; sold as 2 minutes.
    expect(quote).toMatchObject({ cost: '7.65', revenue: '16.00', margin: '8.35' });
    expect(quote.warnings).toContain('unverified_rates');

    expect((await operator().post(`/rates/${a.id}/retire`)).status).toBe(200);
    expect((await operator().post(`/rates/${a.id}/retire`)).status).toBe(409);
    expect((await operator().post('/quote', { tierId: tier.id, durationSeconds: 60 })).body.data.warnings).toContain('retired_rates');
    expect((await operator().post('/tiers', { ...body, usdInr: '90' })).status).toBe(400);
});

test('amounts must be written plainly', async () => {
    for (const amountPerMinute of ['-1', '1e3', '0.1234567', 0.5]) {
        expect((await operator().post('/rates', { ...telephony, amountPerMinute })).status).toBe(400);
    }
});
