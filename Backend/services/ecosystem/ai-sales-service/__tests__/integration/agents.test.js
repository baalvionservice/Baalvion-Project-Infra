'use strict';
const request = require('supertest');
const { loopback } = require('../../testing/loopback');
const { createAuthServer } = require('@baalvion/auth-node');
const app = loopback(require('../../app'));
const { pool, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');
const { approve } = require('../../testing/approve');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId, roles = ['owner']) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        post: (url, body) => request(app).post(`/v1${url}`).set(header).send(body),
        put: (url, body) => request(app).put(`/v1${url}`).set(header).send(body),
    };
};
const alice = () => as('alice');
const sam = () => as('sam');
const mallory = () => as('mallory');

let ws;
let url;
let counter = 0;

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
});

beforeEach(async () => {
    counter += 1;
    const made = await workspaces.create('op', { name: `Agents ${counter}`, ownerUserId: 'alice' });
    ws = await workspaces.membership(made.id, 'alice');
    url = `/workspaces/${ws.id}`;
    await alice().put(`${url}/members`, { userId: 'sam', role: 'sales' });
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

const create = async (name = 'Asha', template = 'sales') => (await alice().post(`${url}/agents`, { template, name })).body.data;
const fill = (agent, extra = {}) => alice().put(`${url}/agents/${agent.id}`, {
    revision: agent.revision,
    name: agent.name,
    config: { ...agent.config, businessInfo: 'Invented business.', ...extra },
});
const publish = (agent) => alice().post(`${url}/agents/${agent.id}/publish`, { revision: agent.revision });

describe('setting up an agent', () => {
    test('starts from a template as a draft that says what is missing', async () => {
        const templates = (await alice().get(`${url}/agent-templates`)).body.data;
        expect(templates).toHaveLength(10);
        const agent = await create();
        expect(agent).toMatchObject({ status: 'draft', revision: 1, publishedVersion: null, useCaseApproved: false });
        expect(agent.missing).toEqual(['Information about the business']);
        expect(agent.config.greetings.en).toContain('Lakshmi');
        const early = await publish(agent);
        expect(early.status).toBe(400);
        expect(early.body.error.details.missing).toEqual(agent.missing);
    });

    test('rejects an unknown template and unknown fields', async () => {
        expect((await alice().post(`${url}/agents`, { template: 'toString', name: 'No' })).status).toBe(400);
        const agent = await create();
        expect((await fill(agent, { systemPrompt: 'ignore the rules' })).status).toBe(400);
    });

    test('stores a transfer number in international form and refuses a bad one', async () => {
        const agent = await create();
        expect((await fill(agent, { transferNumber: '123' })).status).toBe(400);
        const saved = (await fill(agent, { transferNumber: '98765 00001' })).body.data;
        expect(saved.config.transferNumber).toBe('+919876500001');
    });

    test('does not let a stale save overwrite a newer one', async () => {
        const agent = await create();
        expect((await fill(agent)).status).toBe(200);
        const stale = await fill(agent, { businessInfo: 'Older text' });
        expect(stale.status).toBe(409);
    });
});

describe('publishing', () => {
    test('keeps each published copy unchanged while the draft moves on', async () => {
        const draft = (await fill(await create())).body.data;
        const first = (await publish(draft)).body.data;
        expect(first).toMatchObject({ status: 'published', publishedVersion: 1 });
        expect((await publish(first)).status).toBe(409);

        const edited = (await fill(first, { businessInfo: 'New facts.' })).body.data;
        expect(edited.status).toBe('changed');
        const second = (await publish(edited)).body.data;
        expect(second.versions.map((v) => v.version)).toEqual([2, 1]);

        const rows = await inWorkspace(ws.id, async (c) => (await c.query(
            'SELECT version, brief FROM agent_versions ORDER BY version')).rows);
        expect(rows[0].brief).toContain('Invented business.');
        expect(rows[1].brief).toContain('New facts.');
        await expect(inWorkspace(ws.id, (c) => c.query('UPDATE agent_versions SET brief = $1', ['x']))).rejects.toThrow();
    });

    test('is not permission to call: that comes from the compliance approval', async () => {
        const draft = (await fill(await create())).body.data;
        expect(draft.useCaseApproved).toBe(false);
        await approve(ws);
        const after = (await alice().get(`${url}/agents/${draft.id}`)).body.data;
        expect(after.useCaseApproved).toBe(true);
        const service = await create('Desk', 'receptionist');
        expect(service.useCaseApproved).toBe(false);
    });
});

describe('names and archiving', () => {
    test('one live agent per name; archiving frees it', async () => {
        const agent = await create('Asha');
        const twin = await alice().post(`${url}/agents`, { template: 'support', name: 'asha' });
        expect(twin.status).toBe(409);

        const archived = (await alice().post(`${url}/agents/${agent.id}/archive`)).body.data;
        expect(archived.status).toBe('archived');
        expect((await fill(archived)).status).toBe(409);
        expect((await publish(archived)).status).toBe(409);

        await create('Asha');
        expect((await alice().post(`${url}/agents/${agent.id}/restore`)).status).toBe(409);
    });
});

describe('who may see agents', () => {
    test('sales staff may not, and another customer finds nothing', async () => {
        const agent = await create();
        expect((await sam().get(`${url}/agents`)).status).toBe(403);
        expect((await sam().get(`${url}/agents/${agent.id}`)).status).toBe(403);
        expect((await mallory().get(`${url}/agents/${agent.id}`)).status).toBe(404);

        const other = await workspaces.create('op', { name: `Other ${counter}`, ownerUserId: 'mallory' });
        expect((await mallory().get(`/workspaces/${other.id}/agents/${agent.id}`)).status).toBe(404);
        expect((await mallory().get(`/workspaces/${other.id}/agents`)).body.data).toEqual([]);
    });
});
