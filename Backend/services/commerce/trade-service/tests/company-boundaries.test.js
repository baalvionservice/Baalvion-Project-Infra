'use strict';
/** What two separate companies, and a visitor with no account, can reach of each other. */
const request = require('supertest');
const app = require('../index');
const db = require('../models');
const { gatewayHeaders } = require('./helpers/gatewayAuth');

const A = 'bbbbbbbb-0000-4000-8000-00000000000a';
const B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const C = 'bbbbbbbb-0000-4000-8000-00000000000c';
const as = (userId, orgId, type = 'buyer') => ({ ...gatewayHeaders({ userId, orgId, roles: ['owner'] }), 'x-org-type': type });
const claimant = as('301', A);
const respondent = as('302', B, 'seller');
const outsider = as('303', C);
const noCompany = as('304', '');

const stamp = Date.now();
let orgId; let disputeId; let shipmentId;

beforeAll(async () => {
    const org = await request(app).post('/v1/organizations').set(claimant).send({
        code: `BND-${stamp}`, name: 'Boundary Co', type: 'buyer', country: 'IN',
        contact_email: 'private@example.test', registration_number: 'SECRET-REG',
    });
    expect(org.status).toBe(201);
    orgId = org.body.data.id;
    const d = await request(app).post('/v1/disputes').set(claimant).send({
        type: 'quality', reason: 'boundary', description: `boundary-${stamp}`,
        claimant_org_id: A, respondent_org_id: B,
    });
    expect(d.status).toBe(201);
    disputeId = d.body.data.id;
    const s = await request(app).post('/v1/shipments').set(claimant).send({ tracking_number: `TRK-${stamp}`, status: 'booked' });
    expect(s.status).toBe(201);
    shipmentId = s.body.data.id;
});

afterAll(async () => {
    const anyTenant = { [require('sequelize').Op.ne]: null };
    await db.Dispute.destroy({ where: { id: disputeId, tenant_id: anyTenant } });
    await db.Shipment.destroy({ where: { id: shipmentId, tenant_id: anyTenant } });
    await db.Organization.destroy({ where: { id: orgId } });
});

describe('a visitor with no account', () => {
    it.each([
        ['get', () => `/v1/shipments/${shipmentId}/track`],
        ['post', () => `/v1/shipments/${shipmentId}/track/refresh`],
        ['post', () => '/v1/shipments/tracking/sweep'],
        ['get', () => '/v1/carbon_footprints'],
        ['get', () => '/v1/carbon_footprints/report'],
        ['post', () => '/v1/carbon_footprints'],
        ['get', () => '/v1/shipping_quotes'],
        ['post', () => '/v1/shipping_selections'],
        ['get', () => '/v1/organizations'],
    ])('is refused %s', async (method, path) => {
        const r = await request(app)[method](path()).send({});
        expect(r.status).toBe(401);
    });
});

describe('shipment tracking', () => {
    it('works for the owner and not for another company', async () => {
        expect((await request(app).get(`/v1/shipments/${shipmentId}/track`).set(claimant)).status).toBe(200);
        expect((await request(app).get(`/v1/shipments/${shipmentId}/track`).set(outsider)).status).toBe(404);
        expect((await request(app).get(`/v1/shipments/${shipmentId}/track`).set(noCompany)).status).toBe(404);
    });

    it('lets only platform staff sweep every shipment', async () => {
        expect((await request(app).post('/v1/shipments/tracking/sweep').set(claimant)).status).toBe(403);
    });
});

describe('company records', () => {
    it('lists only my own company by default', async () => {
        const mine = await request(app).get('/v1/organizations?limit=200').set(claimant);
        expect(mine.body.data.items.map((o) => o.id)).toContain(orgId);
        const theirs = await request(app).get('/v1/organizations?limit=200').set(outsider);
        expect(theirs.body.data.items.map((o) => o.id)).not.toContain(orgId);
    });

    it('shows another company only its public profile', async () => {
        const one = await request(app).get(`/v1/organizations/${orgId}`).set(outsider);
        const directory = await request(app).get('/v1/organizations?directory=true&limit=200').set(outsider);
        for (const seen of [one.body.data, directory.body.data.items.find((o) => o.id === orgId)]) {
            expect(seen.name).toBe('Boundary Co');
            expect(seen).not.toHaveProperty('contact_email');
            expect(seen).not.toHaveProperty('registration_number');
            expect(seen).not.toHaveProperty('tenant_id');
        }
        const own = await request(app).get(`/v1/organizations/${orgId}`).set(claimant);
        expect(own.body.data.contact_email).toBe('private@example.test');
    });

    it('refuses a company code that imitates an account id', async () => {
        const r = await request(app).post('/v1/organizations').set(outsider).send({ code: A, name: 'Imitator', type: 'buyer' });
        expect(r.status).toBe(400);
    });
});

describe('disputes', () => {
    const list = async (who) => (await request(app).get('/v1/disputes?limit=200').set(who)).body.data.items.map((d) => d.id);

    it('can be read by both companies named in it, and nobody else', async () => {
        for (const who of [claimant, respondent]) {
            expect((await request(app).get(`/v1/disputes/${disputeId}`).set(who)).status).toBe(200);
            expect(await list(who)).toContain(disputeId);
        }
        for (const who of [outsider, noCompany]) {
            expect((await request(app).get(`/v1/disputes/${disputeId}`).set(who)).status).toBe(404);
            expect(await list(who)).not.toContain(disputeId);
        }
    });

    it('takes evidence from the other side, stamped with who sent it', async () => {
        const r = await request(app).post(`/v1/disputes/${disputeId}/evidence`).set(respondent)
            .send({ note: 'our proof', submitted_by_org: A });
        expect(r.status).toBe(201);
        expect(r.body.data.evidence.at(-1).submitted_by_org).toBe(B);
        expect((await request(app).post(`/v1/disputes/${disputeId}/evidence`).set(outsider).send({})).status).toBe(404);
    });

    it('can only be changed or closed by the company that opened it', async () => {
        for (const who of [respondent, outsider]) {
            expect((await request(app).patch(`/v1/disputes/${disputeId}`).set(who).send({ reason: 'x' })).status).toBe(404);
            expect((await request(app).patch(`/v1/disputes/${disputeId}/resolve`).set(who).send({})).status).toBe(404);
        }
        expect((await request(app).patch(`/v1/disputes/${disputeId}/resolve`).set(claimant).send({ resolution: 'agreed' })).status).toBe(200);
    });
});
