'use strict';
const request = require('supertest');
const jwt = require('node:crypto');
const app = require('../../app');
const { pool } = require('../../db');
const { migrate } = require('../../migrate');
const audits = require('../../service/audits');

const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
function token(sub, email, roles = ['owner']) {
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ sub, email, roles, org_id: 'o', sid: 's', jti: jwt.randomUUID(), iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 600 })}`;
    return `${unsigned}.${jwt.createSign('RSA-SHA256').update(unsigned).sign(process.env.JWT_PRIVATE_KEY, 'base64url')}`;
}
const as = (t) => ({
    get: (p) => request(app).get(`/v1${p}`).set('Authorization', `Bearer ${t}`),
    post: (p, b) => request(app).post(`/v1${p}`).set('Authorization', `Bearer ${t}`).send(b),
    patch: (p, b) => request(app).patch(`/v1${p}`).set('Authorization', `Bearer ${t}`).send(b),
});
const admin = as(token('1', 'boss@example.com', ['super_admin']));
const viewer = as(token('2', 'view@example.com'));
const stranger = as(token('3', 'other@example.com'));

beforeAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await migrate({ log: () => {} });
});
afterAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await pool.end();
});

const finding = { checkId: 'missing-title', severity: 'high', url: 'https://example.com/', subject: '', message: 'No title.', evidence: '' };
const run = (findings, checkedUrls = ['https://example.com/']) => audits.runNext({ engine: async () => ({ findings, checkedUrls, complete: true }) });

test('only invited people get in, with their role', async () => {
    await stranger.get('/sites').expect(403);
    const invited = await admin.post('/team/invitations', { email: 'View@Example.com', role: 'viewer' }).expect(201);
    await stranger.post('/invitations/accept', { token: invited.body.data.token }).expect(403);
    await viewer.post('/invitations/accept', { token: invited.body.data.token }).expect(201);
    await viewer.get('/sites').expect(200);
    await viewer.post('/sites', { name: 'Nope', url: 'example.org' }).expect(403);
    await viewer.get('/google').expect(403);
});

test('an audit raises issues, and only a later check of the page resolves them', async () => {
    const site = (await admin.post('/sites', { name: 'Example', url: 'example.com' }).expect(201)).body.data;
    await viewer.post(`/sites/${site.id}/audits`).expect(403);
    await admin.post(`/sites/${site.id}/audits`).expect(202);
    await admin.post(`/sites/${site.id}/audits`).expect(409);
    await run([finding]);
    const first = (await viewer.get(`/issues?siteId=${site.id}`).expect(200)).body.data;
    expect(first.total).toBe(1);

    await admin.post(`/sites/${site.id}/audits`).expect(202);
    await run([], ['https://example.com/another']);
    expect((await admin.get(`/issues?siteId=${site.id}`)).body.data.total).toBe(1);

    await admin.post(`/sites/${site.id}/audits`).expect(202);
    await run([]);
    expect((await admin.get(`/issues?siteId=${site.id}&status=fixed`)).body.data.total).toBe(1);

    const id = first.items[0].id;
    const changed = await admin.patch(`/issues/${id}`, { status: 'ignored', assigneeId: '2', comment: 'Known.' }).expect(200);
    expect(changed.body.data.events.map((e) => e.kind)).toEqual(['status', 'assigned', 'comment']);
    await admin.post(`/sites/${site.id}/audits`).expect(202);
    await run([finding]);
    expect((await admin.get(`/issues/${id}`)).body.data.status).toBe('ignored');
});

test('removing access takes effect at once', async () => {
    await admin.patch('/team/members/2', { active: false }).expect(200);
    await viewer.get('/sites').expect(403);
});
