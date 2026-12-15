'use strict';
/**
 * A name with no feature behind it must say so. It may never accept and keep whatever it is sent.
 */
const request = require('supertest');
const app = require('../index');
const db = require('../models');
const { gatewayHeaders } = require('./helpers/gatewayAuth');

const as = (userId, orgId, roles) => ({ ...gatewayHeaders({ userId, orgId, roles }), 'x-org-type': 'buyer' });
const owner = as('301', 'T-STORE-A', ['owner']);
const superAdmin = as('1', 'T-STORE-HQ', ['super_admin']);

const NO_FEATURE = [
    'letters_of_credit', 'settlements', 'contracts', 'approvals', 'governance_policies',
    'trade_finance_instruments', 'users', 'agents', 'webhooks', 'a_made_up_name',
];

describe.each(NO_FEATURE)('/v1/%s', (name) => {
    it.each([['an owner', owner], ['a super admin', superAdmin]])('is not available to %s', async (_who, headers) => {
        const writes = await Promise.all([
            request(app).post(`/v1/${name}`).set(headers).send({ amount: 1 }),
            request(app).patch(`/v1/${name}/1`).set(headers).send({ amount: 1 }),
            request(app).delete(`/v1/${name}/1`).set(headers),
        ]);
        const reads = await Promise.all([
            request(app).get(`/v1/${name}`).set(headers),
            request(app).get(`/v1/${name}/1`).set(headers),
        ]);
        for (const r of [...writes, ...reads]) {
            expect(r.status).toBe(501);
            expect(r.body.error.code).toBe('NOT_AVAILABLE');
        }
        expect(await db.Collection.count({ where: { collection: name } })).toBe(0);
    });
});

describe('the lists the server writes itself', () => {
    it('are readable when signed in', async () => {
        expect((await request(app).get('/v1/alerts').set(owner)).status).toBe(200);
        expect((await request(app).get('/v1/finance_events').set(owner)).status).toBe(200);
    });

    it('cannot be written from outside', async () => {
        expect((await request(app).post('/v1/alerts').set(owner).send({ message: 'x' })).status).toBe(501);
        expect((await request(app).post('/v1/finance_events').set(owner).send({})).status).toBe(501);
    });

    it('need a sign-in', async () => {
        expect((await request(app).get('/v1/alerts')).status).toBe(401);
    });
});
