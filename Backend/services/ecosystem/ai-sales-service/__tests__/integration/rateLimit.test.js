'use strict';
process.env.RATE_LIMIT_MAX = '3';
const request = require('supertest');
const { loopback } = require('../../testing/loopback');
const { createAuthServer } = require('@baalvion/auth-node');
const app = loopback(require('../../app'));
const { pool } = require('../../db');
const { migrate } = require('../../migrate');

const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const get = (userId) => request(app).get('/v1/workspaces')
    .set('Authorization', `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles: [] })}`);

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${process.env.DB_SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${process.env.DB_SCHEMA} CASCADE`);
    await pool.end();
});

test('one busy person does not use up a colleague\'s allowance', async () => {
    const mine = [];
    for (let i = 0; i < 4; i += 1) mine.push((await get('busy')).status);
    expect(mine).toEqual([200, 200, 200, 429]);
    expect((await get('colleague')).status).toBe(200);
});
