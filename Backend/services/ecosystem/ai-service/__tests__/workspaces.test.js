'use strict';
const { token } = require('./auth');

process.env.FAL_KEY = 'test-fal-key';
process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_GENERATE_PER_MIN = '1000';
process.env.RATE_LIMIT_COUPON_PER_MIN = '1000';
process.env.MAX_ACTIVE_JOBS_PER_USER = '100';

const request = require('supertest');
const { db, resetSchema, openForCustomers } = require('./helpers');
const app = require('../index');
const wallet = require('../service/wallet');

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
});
afterAll(() => db.pool.end());

const as = (t) => ({
    get: (url) => request(app).get(url).set('Authorization', t),
    post: (url, body) => request(app).post(url).set('Authorization', t).send(body),
    put: (url, body) => request(app).put(url).set('Authorization', t).send(body),
    patch: (url, body) => request(app).patch(url).set('Authorization', t).send(body),
    delete: (url) => request(app).delete(url).set('Authorization', t),
});

const OWNER = token('ws-owner');
const ADMIN = token('ws-admin');
const EDITOR = token('ws-editor');
const VIEWER = token('ws-viewer');
const OUTSIDER = token('ws-outsider');
const id = {};
let team;

async function join(who, role, monthlyCreditLimit) {
    const inv = await as(OWNER).post(`/v1/workspaces/${team}/invites`, { role, monthlyCreditLimit, label: role }).expect(201);
    await as(who).post('/v1/workspaces/invites/accept', { token: inv.body.data.token }).expect(200);
    return inv.body.data.token;
}
const me = async (t) => (await as(t).get('/v1/me').expect(200)).body.data;
const balance = async (t) => (await as(t).get('/v1/credits').expect(200)).body.data.available;
const generate = (t, extra = {}) => as(t).post('/v1/generations', { modelId: 'flux-dev', params: { prompt: 'a tower' }, workspaceId: team, ...extra });

beforeAll(async () => {
    for (const [name, t] of Object.entries({ owner: OWNER, admin: ADMIN, editor: EDITOR, viewer: VIEWER, outsider: OUTSIDER })) id[name] = (await me(t)).userId;
    team = (await as(OWNER).post('/v1/workspaces', { name: 'Studio North' }).expect(201)).body.data.id;
    await join(ADMIN, 'admin', 0);
    await join(EDITOR, 'editor', 25);
    await join(VIEWER, 'viewer', 0);
});

describe('membership and roles', () => {
    // The team page fills its name field from this, so Save cannot blank a name the user never saw.
    test('the saved team name can be read back', async () => {
        await as(OWNER).put('/v1/workspaces/profile', { displayName: 'Priya' }).expect(200);
        expect((await as(OWNER).get('/v1/workspaces/profile').expect(200)).body.data).toEqual({ displayName: 'Priya' });
        expect((await as(OUTSIDER).get('/v1/workspaces/profile').expect(200)).body.data).toEqual({ displayName: null });
        await as(OWNER).put('/v1/workspaces/profile', { displayName: '' }).expect(200);
    });

    test('everyone has a personal workspace', async () => {
        const list = (await as(OUTSIDER).get('/v1/workspaces').expect(200)).body.data;
        expect(list).toEqual([expect.objectContaining({ kind: 'personal', role: 'owner' })]);
        await as(OUTSIDER).get('/v1/workspaces/personal/dashboard').expect(200);
        await as(OUTSIDER).post('/v1/workspaces/personal/invites', { role: 'editor' }).expect(400);
    });

    test('a team does not exist for someone outside it', async () => {
        for (const url of ['', '/members', '/dashboard', '/activity', '/invites']) await as(OUTSIDER).get(`/v1/workspaces/${team}${url}`).expect(404);
        await as(OUTSIDER).patch(`/v1/workspaces/${team}`, { name: 'mine now' }).expect(404);
        await as(OUTSIDER).delete(`/v1/workspaces/${team}`).expect(404);
        await as(OUTSIDER).get('/v1/workspaces/not-a-uuid').expect(404);
    });

    test('an invitation works once and only the hash is stored', async () => {
        const used = (await as(OWNER).post(`/v1/workspaces/${team}/invites`, { role: 'viewer' }).expect(201)).body.data.token;
        const { rows } = await db.query('SELECT token_hash FROM workspace_invites');
        expect(rows.some((r) => r.token_hash === used)).toBe(false);
        const guest = token('ws-guest');
        await as(guest).post('/v1/workspaces/invites/accept', { token: used }).expect(200);
        const again = await as(token('ws-guest-2')).post('/v1/workspaces/invites/accept', { token: used }).expect(400);
        expect(again.body.error.code).toBe('INVITE_INVALID');
        await as(OWNER).delete(`/v1/workspaces/${team}/members/${(await me(guest)).userId}`).expect(200);
    });

    test('a withdrawn or expired invitation does not work', async () => {
        const a = (await as(OWNER).post(`/v1/workspaces/${team}/invites`, { role: 'viewer' }).expect(201)).body.data;
        await as(OWNER).delete(`/v1/workspaces/${team}/invites/${a.id}`).expect(200);
        await as(token('late-1')).post('/v1/workspaces/invites/accept', { token: a.token }).expect(400);
        const b = (await as(OWNER).post(`/v1/workspaces/${team}/invites`, { role: 'viewer' }).expect(201)).body.data;
        await db.query("UPDATE workspace_invites SET expires_at = now() - interval '1 minute' WHERE id = $1", [b.id]);
        await as(token('late-2')).post('/v1/workspaces/invites/accept', { token: b.token }).expect(400);
    });

    test('only the owner hands out spending or admin rights', async () => {
        await as(ADMIN).post(`/v1/workspaces/${team}/invites`, { role: 'editor' }).expect(201);
        await as(ADMIN).post(`/v1/workspaces/${team}/invites`, { role: 'editor', monthlyCreditLimit: 10 }).expect(403);
        await as(ADMIN).post(`/v1/workspaces/${team}/invites`, { role: 'admin' }).expect(403);
        await as(ADMIN).patch(`/v1/workspaces/${team}/members/${id.editor}`, { monthlyCreditLimit: 1000 }).expect(403);
        await as(ADMIN).patch(`/v1/workspaces/${team}/members/${id.admin}`, { monthlyCreditLimit: 1000 }).expect(403);
        await as(ADMIN).patch(`/v1/workspaces/${team}/members/${id.viewer}`, { role: 'admin' }).expect(403);
        await as(ADMIN).patch(`/v1/workspaces/${team}/members/${id.owner}`, { role: 'viewer' }).expect(403);
        await as(ADMIN).patch(`/v1/workspaces/${team}`, { monthlyCreditCap: 5 }).expect(403);
        await as(EDITOR).post(`/v1/workspaces/${team}/invites`, { role: 'viewer' }).expect(403);
        await as(VIEWER).patch(`/v1/workspaces/${team}`, { name: 'x' }).expect(403);
    });

    test('members see their own spending; managers see everyone\'s', async () => {
        const seen = (await as(VIEWER).get(`/v1/workspaces/${team}/members`).expect(200)).body.data;
        expect(seen.find((m) => m.userId === id.editor).monthlyCreditLimit).toBeUndefined();
        expect(seen.find((m) => m.you).monthlyCreditLimit).toBe(0);
        const managed = (await as(ADMIN).get(`/v1/workspaces/${team}/members`).expect(200)).body.data;
        expect(managed.find((m) => m.userId === id.editor).monthlyCreditLimit).toBe(25);
    });
});

describe('spending in a team', () => {
    beforeAll(() => db.tx((c) => wallet.grant(c, { userId: id.owner, credits: 100, source: 'purchase', originRef: 'test:team', reason: 'test' })));

    test('the owner pays and the member\'s own credits are untouched', async () => {
        const [ownerBefore, editorBefore] = [await balance(OWNER), await balance(EDITOR)];
        const job = (await generate(EDITOR).expect(202)).body.data;
        expect(await balance(OWNER)).toBe(ownerBefore - job.estimatedCredits);
        expect(await balance(EDITOR)).toBe(editorBefore);
        await as(EDITOR).post(`/v1/generations/${job.id}/cancel`).expect(200);
        expect(await balance(OWNER)).toBe(ownerBefore);
    });

    test('a viewer and an outsider cannot spend', async () => {
        await generate(VIEWER).expect(403);
        await generate(OUTSIDER).expect(404);
    });

    test('the monthly limit holds even when requests arrive together', async () => {
        const results = await Promise.all(Array.from({ length: 8 }, () => generate(EDITOR)));
        const accepted = results.filter((r) => r.status === 202);
        const spent = accepted.reduce((s, r) => s + r.body.data.estimatedCredits, 0);
        expect(spent).toBeLessThanOrEqual(25);
        expect(accepted.length).toBeGreaterThan(0);
        expect(results.filter((r) => r.status === 402).every((r) => r.body.error.code === 'TEAM_LIMIT')).toBe(true);
        expect(results.some((r) => r.status === 402)).toBe(true);
    });

    test('a limit of zero means no spending, and the team cap binds the owner too', async () => {
        const res = await generate(ADMIN).expect(402);
        expect(res.body.error.code).toBe('TEAM_LIMIT');
        await as(OWNER).patch(`/v1/workspaces/${team}`, { monthlyCreditCap: 1 }).expect(200);
        expect((await generate(OWNER).expect(402)).body.error.code).toBe('TEAM_CAP');
        await as(OWNER).patch(`/v1/workspaces/${team}`, { monthlyCreditCap: null }).expect(200);
    });

    test('a member is not told the owner\'s balance when it runs out', async () => {
        const { rows } = await db.query('SELECT id, remaining FROM credit_buckets WHERE user_id = $1', [id.owner]);
        await db.query('UPDATE credit_buckets SET remaining = 0 WHERE user_id = $1', [id.owner]);
        await as(OWNER).patch(`/v1/workspaces/${team}/members/${id.editor}`, { monthlyCreditLimit: null }).expect(200);
        const res = await generate(EDITOR).expect(402);
        expect(res.body.error.code).toBe('TEAM_OUT_OF_CREDITS');
        expect(JSON.stringify(res.body)).not.toMatch(/available/);
        for (const b of rows) await db.query('UPDATE credit_buckets SET remaining = $2 WHERE id = $1', [b.id, b.remaining]);
    });

    test('the dashboard shows a member only their own spending', async () => {
        const viewer = (await as(VIEWER).get(`/v1/workspaces/${team}/dashboard`).expect(200)).body.data;
        expect(viewer.scope).toBe('you');
        expect(viewer.month.credits).toBe(0);
        const owner = (await as(OWNER).get(`/v1/workspaces/${team}/dashboard`).expect(200)).body.data;
        expect(owner.scope).toBe('team');
        expect(owner.month.credits).toBeGreaterThan(0);
    });
});

describe('shared projects', () => {
    test('members read, editors change, outsiders see nothing', async () => {
        const p = (await as(EDITOR).post('/v1/projects', { name: 'Launch', workspaceId: team }).expect(201)).body.data;
        await as(VIEWER).get(`/v1/projects/${p.id}`).expect(200);
        await as(VIEWER).patch(`/v1/projects/${p.id}`, { name: 'x' }).expect(403);
        await as(OUTSIDER).get(`/v1/projects/${p.id}`).expect(404);
        expect((await as(VIEWER).get('/v1/projects').expect(200)).body.data.map((x) => x.id)).toContain(p.id);
        expect((await as(OUTSIDER).get('/v1/projects').expect(200)).body.data).toEqual([]);
        await as(OUTSIDER).post('/v1/projects', { name: 'sneak', workspaceId: team }).expect(404);
        // The project page shows a change button only where the server would allow the change.
        const can = async (who) => (await as(who).get(`/v1/projects/${p.id}`).expect(200)).body.data.can;
        expect(await can(VIEWER)).toEqual({ edit: false, delete: false });
        expect(await can(EDITOR)).toEqual({ edit: true, delete: true });
        expect(await can(OWNER)).toEqual({ edit: true, delete: true });
        const theirs = (await as(OWNER).post('/v1/projects', { name: 'Owner only', workspaceId: team }).expect(201)).body.data;
        expect((await as(EDITOR).get(`/v1/projects/${theirs.id}`).expect(200)).body.data.can).toEqual({ edit: true, delete: false });
        await as(EDITOR).delete(`/v1/projects/${theirs.id}`).expect(403);
    });
});

describe('leaving, transferring and erasing', () => {
    test('an owner with a team cannot erase their data, and a member who leaves loses access', async () => {
        const res = await as(OWNER).post('/v1/me/erase', { confirm: 'DELETE MY DATA' }).expect(409);
        expect(res.body.error.code).toBe('TEAM_OWNERSHIP');
        await as(VIEWER).delete(`/v1/workspaces/${team}/members/${id.viewer}`).expect(200);
        await as(VIEWER).get(`/v1/workspaces/${team}`).expect(404);
    });

    test('transferring ownership resets every spending right', async () => {
        await as(OWNER).post(`/v1/workspaces/${team}/transfer`, { userId: id.admin }).expect(200);
        const w = (await as(ADMIN).get(`/v1/workspaces/${team}`).expect(200)).body.data;
        expect(w).toMatchObject({ role: 'owner', monthlyCreditCap: 0 });
        const members = (await as(ADMIN).get(`/v1/workspaces/${team}/members`).expect(200)).body.data;
        expect(members.filter((m) => m.role !== 'owner').every((m) => m.monthlyCreditLimit === 0)).toBe(true);
        await as(OWNER).delete(`/v1/workspaces/${team}`).expect(403);
    });

    test('erasing a former member removes them from the team', async () => {
        await db.query("UPDATE generation_jobs SET status = 'canceled' WHERE status IN ('queued','submitted','running')");
        await as(EDITOR).post('/v1/me/erase', { confirm: 'DELETE MY DATA' }).expect(200);
        const { rows } = await db.query('SELECT 1 FROM organization_members WHERE user_id = $1', [id.editor]);
        expect(rows).toHaveLength(0);
    });

    test('deleting a team removes access and its files', async () => {
        await as(ADMIN).delete(`/v1/workspaces/${team}`).expect(200);
        await as(ADMIN).get(`/v1/workspaces/${team}`).expect(404);
        await as(OWNER).get(`/v1/workspaces/${team}`).expect(404);
    });
});
