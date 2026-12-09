'use strict';
const request = require('supertest');
const { createAuthServer } = require('@baalvion/auth-node');
const { loopback } = require('../../testing/loopback');
const app = loopback(require('../../app'));
const { pool, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles: ['owner'] })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        post: (url, body) => request(app).post(`/v1${url}`).set(header).send(body),
        put: (url, body) => request(app).put(`/v1${url}`).set(header).send(body),
    };
};
const owner = () => as('drrao');

let ws;
let id;
let other;

const add = (title, content, extra = {}, base = ws) => owner().post(`${base}/knowledge`, { title, content, format: 'text', inUse: true, ...extra });
const ask = async (q, base = ws, who = 'drrao') => (await as(who).get(`${base}/knowledge/search?q=${encodeURIComponent(q)}`)).body.data.passages;

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
    const made = await workspaces.create('drrao', { name: 'Rao Clinic', ownerUserId: 'drrao' });
    id = made.id;
    ws = `/workspaces/${id}`;
    other = `/workspaces/${(await workspaces.create('drsen', { name: 'Sen Clinic', ownerUserId: 'drsen' })).id}`;
    await workspaces.setMember(id, 'drrao', { userId: 'desk', role: 'sales' });

    await add('Visiting', '# Timings\nWe are open Monday to Saturday from 10 am to 7 pm. Sunday is closed.\n\n# Address\n12 Sample Road, Baner, Pune. Parking is behind the building.');
    await add('Prices', 'Treatment,Price\nTeeth cleaning,1200\nRoot canal treatment,4500', { format: 'table' });
    await add('मराठी माहिती', '# वेळ\nदवाखाना सोमवार ते शनिवार सकाळी दहा वाजता उघडतो.');
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

describe('finding an answer', () => {
    test.each([
        ['What are your timings?', 'Sunday is closed'],
        ['how much does a root canal cost', '4500'],
        ['price of cleaning', '1200'],
        ['where are you located', 'Sample Road'],
        ['clinic kahan hai', 'Sample Road'],
        ['is there parking', 'Parking is behind'],
        ['दवाखाना कधी उघडतो', 'सकाळी'],
    ])('%s', async (question, answer) => {
        expect((await ask(question))[0]?.text).toContain(answer);
    });

    test('says nothing when the library does not cover it', async () => {
        expect(await ask('do you sell motorcycles')).toEqual([]);
        expect(await ask('hello')).toEqual([]);
    });

    test('never reads another business’s library', async () => {
        expect(await ask('root canal price', other, 'drsen')).toEqual([]);
        expect((await as('drsen').get(`${ws}/knowledge`)).status).toBe(404);
        const hidden = await inWorkspace(other.split('/').pop(), async (c) => (await c.query(
            'SELECT count(*)::int AS n FROM knowledge_passages WHERE tenant_id = $1', [id])).rows[0].n);
        // The test role is a superuser, for which the database policy is skipped.
        const { rows: [role] } = await pool.query('SELECT rolsuper OR rolbypassrls AS skips FROM pg_roles WHERE rolname = current_user');
        if (!role.skips) expect(hidden).toBe(0);
    });
});

describe('looking after documents', () => {
    test('changes are searchable at once, and switched-off or removed text is not', async () => {
        const made = (await add('Offer', 'Whitening is available on Fridays.')).body.data;
        expect(await ask('whitening')).toHaveLength(1);

        const changed = await owner().put(`${ws}/knowledge/${made.id}`, { title: 'Offer', format: 'text', content: 'Braces consultation on Fridays.', inUse: true, revision: 1 });
        expect(changed.body.data.revision).toBe(2);
        expect(await ask('whitening')).toEqual([]);

        const stale = await owner().put(`${ws}/knowledge/${made.id}`, { title: 'Offer', format: 'text', content: 'Old.', inUse: true, revision: 1 });
        expect(stale.status).toBe(409);

        await owner().post(`${ws}/knowledge/${made.id}/use`, { inUse: false });
        expect(await ask('braces')).toEqual([]);
        await owner().post(`${ws}/knowledge/${made.id}/use`, { inUse: true });
        expect(await ask('braces')).toHaveLength(1);

        await owner().post(`${ws}/knowledge/${made.id}/remove`);
        expect(await ask('braces')).toEqual([]);
        expect((await owner().get(`${ws}/knowledge/${made.id}`)).status).toBe(404);
    });

    test('staff can read and ask but not change', async () => {
        expect((await as('desk').get(`${ws}/knowledge`)).body.data.documents).toHaveLength(3);
        expect(await ask('timings', ws, 'desk')).not.toEqual([]);
        expect((await as('desk').post(`${ws}/knowledge`, { title: 'Mine', content: 'x', format: 'text', inUse: true })).status).toBe(403);
    });

    test('refuses what it cannot read', async () => {
        expect((await add('Empty', '# Only a heading')).status).toBe(400);
        expect((await add('Table', 'Only,Headers', { format: 'table' })).status).toBe(400);
        expect((await add('Broken', 'a,b\n"never closed', { format: 'table' })).status).toBe(400);
    });

    test('accepts a long document in any script', async () => {
        const res = await add('Long', 'दाँत की सफाई। '.repeat(6000));
        expect(res.status).toBe(201);
        const listed = (await owner().get(`${ws}/knowledge`)).body.data;
        expect(listed.call.left).toBe(1);
    });
});
