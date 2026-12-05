'use strict';
const request = require('supertest');
const crypto = require('node:crypto');
const app = require('../../app');
const config = require('../../config/appConfig');
const { pool, query, transaction, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const audits = require('../../service/audits');
const sites = require('../../service/sites');

const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
function token(sub, email, roles = ['owner']) {
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ sub, email, roles, org_id: 'o', sid: 's', jti: crypto.randomUUID(), iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 600 })}`;
    return `${unsigned}.${crypto.createSign('RSA-SHA256').update(unsigned).sign(process.env.JWT_PRIVATE_KEY, 'base64url')}`;
}
function as(t, workspace) {
    const send = (method) => (path, body) => {
        const call = request(app)[method](`/v1${path}`).set('Authorization', `Bearer ${t}`);
        if (workspace) call.set('X-Workspace-Id', workspace);
        return body ? call.send(body) : call;
    };
    return { get: send('get'), post: send('post'), patch: send('patch'), delete: send('delete') };
}

const aToken = token('10', 'a@example.com');
const bToken = token('20', 'b@example.com');
const staffToken = token('1', 'boss@example.com', ['super_admin']);
let a, b, aSite, aIssue, company;

beforeAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await migrate({ log: () => {} });
    config.signup.open = true;
    config.signup.sites = 2;
    a = (await as(aToken).post('/workspaces', { name: 'Alpha' }).expect(201)).body.data;
    b = (await as(bToken).post('/workspaces', { name: 'Beta' }).expect(201)).body.data;
    company = (await as(staffToken).get('/me').expect(200)).body.data.workspace;
    aSite = (await as(aToken).post('/sites', { name: 'Shop', url: 'shop.example.com' }).expect(201)).body.data;
});
afterAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await pool.end();
});

test('one person gets one workspace, and only while sign-up is open', async () => {
    await as(aToken).post('/workspaces', { name: 'Second' }).expect(409);
    config.signup.open = false;
    await as(token('30', 'c@example.com')).post('/workspaces', { name: 'Gamma' }).expect(403);
    config.signup.open = true;
    config.adminOnly = true;
    await as(aToken).get('/sites').expect(403);
    await as(staffToken).get('/sites').expect(200);
    config.adminOnly = false;
});

test('a new website is not audited until it is shown to be the customer\'s', async () => {
    expect(aSite.verified).toBe(false);
    await as(aToken).post(`/sites/${aSite.id}/audits`).expect(409);
    await inWorkspace(a, async () => {
        await expect(sites.verify(aSite.id, async () => [['something else']])).rejects.toThrow('not found yet');
        expect((await sites.verify(aSite.id, async () => [[`rankdesk-verify=${aSite.verifyToken}`]])).verified).toBe(true);
    });
    await as(aToken).post(`/sites/${aSite.id}/audits`).expect(202);
    await audits.runNext({ engine: async () => ({ complete: true, checkedUrls: ['https://shop.example.com/'], findings: [{ checkId: 'missing-title', severity: 'high', url: 'https://shop.example.com/', subject: '', message: 'No title.', evidence: '' }] }) });
    aIssue = (await as(aToken).get('/issues').expect(200)).body.data.items[0];
    expect(aIssue.siteId).toBe(aSite.id);
});

test('another customer sees and changes nothing', async () => {
    const other = as(bToken);
    expect((await other.get('/sites').expect(200)).body.data).toEqual([]);
    expect((await other.get('/issues').expect(200)).body.data.total).toBe(0);
    expect((await other.get(`/issues?siteId=${aSite.id}`).expect(200)).body.data.total).toBe(0);
    for (const path of ['', '/overview', '/audits', '/data', '/keywords', '/research', '/report']) {
        const response = await other.get(`/sites/${aSite.id}${path}`);
        // A list of audits for an unknown site is empty; everything else says it does not exist.
        if (path === '/audits') expect(response.body.data).toEqual([]);
        else expect(response.status).toBe(404);
    }
    await other.get(`/issues/${aIssue.id}`).expect(404);
    await other.patch(`/issues/${aIssue.id}`, { status: 'ignored' }).expect(404);
    await other.patch(`/sites/${aSite.id}`, { name: 'Taken' }).expect(404);
    await other.post(`/sites/${aSite.id}/audits`).expect(404);
    await other.post(`/sites/${aSite.id}/keywords`, { keywords: ['x'] }).expect(404);
    await other.delete(`/sites/${aSite.id}`).expect(404);
    expect((await other.get('/team').expect(200)).body.data.members.map((m) => m.email)).toEqual(['b@example.com']);
    await other.patch('/team/members/10', { active: false }).expect(404);
    // Naming someone else's workspace is no access at all.
    await as(bToken, a.id).get('/sites').expect(403);
    await as(bToken, company.id).get('/sites').expect(403);
});

test('platform staff are not members of customer workspaces', async () => {
    expect((await as(staffToken).get('/sites').expect(200)).body.data).toEqual([]);
    await as(staffToken, a.id).get('/sites').expect(403);
});

test('the database itself refuses to cross workspaces', async () => {
    await inWorkspace(b, async () => {
        // Queries with no filter at all: only row-level security stands between the two.
        expect((await query('SELECT * FROM sites')).rows).toEqual([]);
        expect((await query('SELECT * FROM issues')).rows).toEqual([]);
        expect((await query('SELECT * FROM audits')).rows).toEqual([]);
        expect((await query('SELECT name FROM workspaces')).rows).toEqual([{ name: 'Beta' }]);
        expect((await query('UPDATE issues SET status = $1', ['ignored'])).rowCount).toBe(0);
        expect((await query('DELETE FROM sites')).rowCount).toBe(0);
        await expect(query('INSERT INTO sites (workspace_id, name, url) VALUES ($1, $2, $3)', [a.id, 'x', 'https://x.example/'])).rejects.toThrow('row-level security');
        await expect(query('INSERT INTO keywords (site_id, keyword) VALUES ($1, $2)', [aSite.id, 'x'])).rejects.toThrow('row-level security');
        await expect(query('UPDATE workspaces SET max_sites = 1000')).rejects.toThrow('permission denied');
        await expect(query('SELECT * FROM api_usage')).rejects.toThrow('permission denied');
        expect((await transaction((db) => db.query('SELECT current_user AS who'))).rows[0].who).toBe('seo_test_tenant');
    });
    await expect(query('SELECT 1')).rejects.toThrow('No workspace selected');
});

test('plan limits hold, and company accounts stay with the company', async () => {
    const customer = as(aToken);
    await customer.post('/sites', { name: 'Big', url: 'big.example.com', maxPages: 500 }).expect(400);
    await customer.post('/sites', { name: 'Two', url: 'two.example.com' }).expect(201);
    await customer.post('/sites', { name: 'Three', url: 'three.example.com' }).expect(409);
    // The same address may be followed by two customers.
    await as(bToken).post('/sites', { name: 'Shop', url: 'shop.example.com' }).expect(201);
    await customer.get('/google').expect(403);
    await customer.get('/connections').expect(403);
    await customer.post(`/sites/${aSite.id}/sync`, { source: 'search' }).expect(403);
    await customer.post(`/sites/${aSite.id}/sync`, { source: 'bing' }).expect(403);
});

test('a customer without paid lookups spends nothing', async () => {
    const budget = require('../../service/budget');
    await inWorkspace(a, async () => {
        await expect(budget.spend('dataforseo', 5)).rejects.toThrow('does not include');
    });
    await inWorkspace(company, async () => {
        await budget.spend('dataforseo', 1);
        await expect(budget.spend('dataforseo', 1)).rejects.toThrow('limit of 1');
        expect((await budget.today()).dataforseo).toBe(1);
    });
});

test('the client report shows what is open and what an audit confirmed fixed', async () => {
    const first = (await as(aToken).get(`/sites/${aSite.id}/report`).expect(200)).body.data;
    expect(first.open.map((g) => g.checkId)).toEqual(['missing-title']);
    expect(first.previous).toBeNull();
    await as(aToken).post(`/sites/${aSite.id}/audits`).expect(202);
    await audits.runNext({ engine: async () => ({ complete: true, checkedUrls: ['https://shop.example.com/'], findings: [] }) });
    const second = (await as(aToken).get(`/sites/${aSite.id}/report`).expect(200)).body.data;
    expect(second.open).toEqual([]);
    expect(second.fixed).toEqual([{ checkId: 'missing-title', severity: 'high', count: 1 }]);
    expect(second.latest.score).toBe(100);
    expect(second.brand.name).toBe('Alpha');
});

test('a customer has a daily number of audits', async () => {
    await pool.query('UPDATE workspaces SET audits_daily = 1 WHERE id = $1', [a.id]);
    const response = await as(aToken).post(`/sites/${aSite.id}/audits`).expect(429);
    expect(response.body.error.message).toContain('1 audits a day');
});

test('an invitation joins its own workspace only', async () => {
    const invited = (await as(aToken).post('/team/invitations', { email: 'b@example.com', role: 'viewer' }).expect(201)).body.data;
    await as(bToken).post('/invitations/accept', { token: invited.token }).expect(201);
    const me = (await as(bToken, a.id).get('/me').expect(200)).body.data;
    expect(me.role).toBe('viewer');
    expect(me.workspaces).toHaveLength(2);
    await as(bToken, a.id).post('/sites', { name: 'No', url: 'no.example.com' }).expect(403);
    await as(bToken, b.id).get('/team').expect(200);
});
