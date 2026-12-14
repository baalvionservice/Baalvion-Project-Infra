'use strict';
/**
 * Every self-service sign-up is the `owner` of its own company, and an owner can invite `admin`
 * members. Neither may ever carry authority over other companies or over the platform.
 */
const request = require('supertest');
const app = require('../index');
const db = require('../models');
const { gatewayHeaders } = require('./helpers/gatewayAuth');

const as = (userId, orgId, orgType, roles) => ({ ...gatewayHeaders({ userId, orgId, roles }), 'x-org-type': orgType });

const victim = as('101', 'T-STAFF-VICTIM', 'buyer', ['owner']);
const outsiders = {
    'a buyer owner': as('102', 'T-STAFF-ATTACKER', 'buyer', ['owner']),
    'a seller owner': as('103', 'T-STAFF-ATTACKER', 'seller', ['owner']),
    'an invited admin': as('104', 'T-STAFF-ATTACKER', 'buyer', ['admin']),
    'an owner with no company type': as('105', 'T-STAFF-ATTACKER', '', ['owner']),
};
const staff = {
    'a super admin': as('1', 'T-STAFF-HQ', 'buyer', ['super_admin', 'owner']),
    'the platform owner': as('2', 'T-STAFF-HQ', 'platform_owner', ['owner']),
};

const PLATFORM_ONLY = [
    ['get', '/v1/admin/dashboard'],
    ['get', '/v1/admin/users'],
    ['patch', '/v1/admin/users/1'],
    ['get', '/v1/admin/organizations'],
    ['delete', '/v1/admin/products/1'],
    ['post', '/v1/queues/dead-letter/replay'],
    ['patch', '/v1/queues/any/pause'],
];

let disputeId;

beforeAll(async () => {
    const r = await request(app).post('/v1/disputes').set(victim)
        .send({ type: 'quality', description: 'staff-access probe', reason: 'staff-access probe' });
    expect(r.status).toBe(201);
    disputeId = r.body.data.id;
});

afterAll(async () => {
    await db.Dispute.destroy({ where: { id: disputeId } });
});

describe.each(Object.entries(outsiders))('%s', (_label, headers) => {
    it.each(PLATFORM_ONLY)('is refused %s %s', async (method, path) => {
        const r = await request(app)[method](path).set(headers).send({});
        expect(r.status).toBe(403);
    });

    it('cannot open another company\'s dispute', async () => {
        const r = await request(app).get(`/v1/disputes/${disputeId}`).set(headers);
        expect(r.status).toBe(404);
    });

    it('does not see another company\'s dispute in the list', async () => {
        const r = await request(app).get('/v1/disputes?limit=200').set(headers);
        expect(r.status).toBe(200);
        expect(JSON.stringify(r.body)).not.toContain('T-STAFF-VICTIM');
    });

    it('cannot resolve another company\'s dispute', async () => {
        const r = await request(app).patch(`/v1/disputes/${disputeId}/resolve`).set(headers).send({ resolution: 'x' });
        expect(r.status).toBe(404);
    });
});

describe.each(Object.entries(staff))('%s', (_label, headers) => {
    it('can open the admin dashboard', async () => {
        const r = await request(app).get('/v1/admin/dashboard').set(headers);
        expect(r.status).toBe(200);
    });

    it('can open any company\'s dispute', async () => {
        const r = await request(app).get(`/v1/disputes/${disputeId}`).set(headers);
        expect(r.status).toBe(200);
    });
});

describe('a company owner still works with their own records', () => {
    it('opens and resolves their own dispute', async () => {
        const open = await request(app).get(`/v1/disputes/${disputeId}`).set(victim);
        expect(open.status).toBe(200);
        const done = await request(app).patch(`/v1/disputes/${disputeId}/resolve`).set(victim).send({ resolution: 'agreed' });
        expect(done.status).toBe(200);
    });
});
