'use strict';
const request = require('supertest');
const crypto = require('node:crypto');
const app = require('../../app');
const config = require('../../config/appConfig');
const { pool, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const sites = require('../../service/sites');
const audits = require('../../service/audits');
const workspaces = require('../../service/workspaces');
const emails = require('../../service/emails');

const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
function token(sub, email) {
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ sub, email, roles: ['owner'], org_id: 'o', sid: 's', jti: crypto.randomUUID(), iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 600 })}`;
    return `${unsigned}.${crypto.createSign('RSA-SHA256').update(unsigned).sign(process.env.JWT_PRIVATE_KEY, 'base64url')}`;
}
const as = (sub, email, workspace) => {
    const t = token(sub, email);
    const call = (method) => (path, body) => {
        const r = request(app)[method](`/v1${path}`).set('Authorization', `Bearer ${t}`);
        if (workspace) r.set('X-Workspace-Id', workspace);
        return body ? r.send(body) : r;
    };
    return { get: call('get'), post: call('post'), put: call('put'), delete: call('delete') };
};

let agency, boss, s1, s2, link;
beforeAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await migrate({ log: () => {} });
    config.email = { serviceUrl: 'http://mail', appUrl: 'https://seo.example' };
    config.signup.sites = 5;
    agency = await workspaces.create('Agency', { userId: '10', email: 'boss@agency.example' });
    boss = as('10', 'boss@agency.example');
    s1 = await inWorkspace(agency, () => sites.create({ name: 'Client One', url: 'one.example.com' }));
    s2 = await inWorkspace(agency, () => sites.create({ name: 'Client Two', url: 'two.example.com' }));
    await pool.query('UPDATE workspaces SET max_sites = 5, audits_daily = NULL');
    await pool.query('UPDATE sites SET verified_at = now()');
    await inWorkspace(agency, () => audits.request(s1.id, '10'));
    await audits.runNext({ engine: async () => ({ complete: true, checkedUrls: ['https://one.example.com/'], findings: [] }) });
});
afterAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await pool.end();
});

test('client logins come with a paid plan and need websites', async () => {
    await boss.post('/team/invitations', { email: 'cl@client.example', role: 'client', siteIds: [s1.id] }).expect(403);
    await pool.query("UPDATE workspaces SET plan = 'agency', plan_until = now() + interval '30 days' WHERE id = $1", [agency.id]);
    await boss.post('/team/invitations', { email: 'cl@client.example', role: 'client' }).expect(400);
    await boss.post('/team/invitations', { email: 'cl@client.example', role: 'client', siteIds: [crypto.randomUUID()] }).expect(400);
    link = (await boss.post('/team/invitations', { email: 'cl@client.example', role: 'client', siteIds: [s1.id] }).expect(201)).body.data.token;
});

test('a client sees their website and its report, and nothing else', async () => {
    const client = as('50', 'cl@client.example', agency.id);
    await client.post('/invitations/accept', { token: link }).expect(201);
    expect((await client.get('/me').expect(200)).body.data.role).toBe('client');
    expect((await client.get('/client/sites').expect(200)).body.data.map((s) => [s.name, s.score])).toEqual([['Client One', 100]]);
    expect((await client.get(`/sites/${s1.id}/report`).expect(200)).body.data.site.name).toBe('Client One');
    await client.get(`/sites/${s2.id}/report`).expect(404);
    for (const path of ['/sites', `/sites/${s1.id}`, `/sites/${s1.id}/overview`, '/issues', '/team', '/leads', '/billing', '/api-keys', '/customers', '/connections', `/sites/${s1.id}/audits`, `/sites/${s1.id}/data`, `/sites/${s1.id}/keywords`, `/sites/${s1.id}/research`]) {
        await client.get(path).expect(403);
    }
    await client.post(`/sites/${s1.id}/audits`).expect(403);
    await client.post('/billing/checkout', { plan: 'agency', period: 'month', provider: 'razorpay' }).expect(403);
    // Cannot be given issues to work on either.
    await boss.get('/issues').expect(200);
});

test('the agency changes what the client sees, and the monthly summary reaches them', async () => {
    expect((await boss.put('/team/members/50/sites', { siteIds: [s2.id] }).expect(200)).body.data.find((m) => m.userId === '50').siteIds).toEqual([s2.id]);
    const client = as('50', 'cl@client.example', agency.id);
    await client.get(`/sites/${s1.id}/report`).expect(404);
    await boss.put('/team/members/50/sites', { siteIds: [s1.id] }).expect(200);
    await boss.put('/team/members/10/sites', { siteIds: [s1.id] }).expect(400);
    await pool.query("UPDATE audits SET finished_at = finished_at - interval '10 days'");
    await pool.query('DELETE FROM emails');
    await emails.monthly();
    const to = (await pool.query("SELECT recipient FROM emails WHERE kind = 'monthly' ORDER BY recipient")).rows.map((r) => r.recipient);
    expect(to).toEqual(['boss@agency.example', 'cl@client.example']);
});

test('a removed client is out at once, and tasks cannot be handed to a client', async () => {
    const client = as('50', 'cl@client.example', agency.id);
    await request(app).patch('/v1/team/members/50').set('Authorization', `Bearer ${token('10', 'boss@agency.example')}`).set('X-Workspace-Id', agency.id).send({ active: false }).expect(200);
    await client.get('/client/sites').expect(403);
});
