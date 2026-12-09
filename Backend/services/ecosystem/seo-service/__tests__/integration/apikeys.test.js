'use strict';
const request = require('supertest');
const app = require('../../app');
const config = require('../../config/appConfig');
const { pool, query, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const apiKeys = require('../../service/apiKeys');
const sites = require('../../service/sites');
const workspaces = require('../../service/workspaces');

let a, b, key, aSite, bSite;
const paid = (w) => pool.query("UPDATE workspaces SET plan = 'agency', plan_until = now() + interval '30 days' WHERE id = $1", [w.id]);
const get = (path, token) => request(app).get(`/api/v1${path}`).set('Authorization', `Bearer ${token}`);

beforeAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await migrate({ log: () => {} });
    a = await workspaces.create('Alpha', { userId: '10', email: 'a@example.com' });
    b = await workspaces.create('Beta', { userId: '20', email: 'b@example.com' });
    aSite = await inWorkspace(a, () => sites.create({ name: 'A', url: 'a.example.com' }));
    bSite = await inWorkspace(b, () => sites.create({ name: 'B', url: 'b.example.com' }));
});
afterAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await pool.end();
});

test('a key needs a paid plan and opens only its own workspace', async () => {
    await expect(inWorkspace(a, () => apiKeys.create('tool', '10'))).rejects.toThrow('paid plan');
    await paid(a);
    key = (await inWorkspace(a, () => apiKeys.create('tool', '10'))).token;
    const list = (await get('/sites', key).expect(200)).body.data;
    expect(list.map((s) => s.name)).toEqual(['A']);
    expect(list[0].verifyToken).toBeUndefined();
    await get(`/sites/${aSite.id}`, key).expect(200);
    await get(`/sites/${bSite.id}`, key).expect(404);
    await get(`/issues?siteId=${bSite.id}`, key).expect(200).expect((r) => expect(r.body.data.total).toBe(0));
    const stored = await pool.query('SELECT * FROM api_keys');
    expect(JSON.stringify(stored.rows)).not.toContain(key);
});

test('no key, a wrong key or a key used to change something gets nothing', async () => {
    await request(app).get('/api/v1/sites').expect(401);
    await get('/sites', `rk_${'x'.repeat(43)}`).expect(401);
    await request(app).post('/api/v1/sites').set('Authorization', `Bearer ${key}`).send({}).expect(404);
    await request(app).delete(`/api/v1/sites/${aSite.id}`).set('Authorization', `Bearer ${key}`).expect(404);
    await request(app).get('/v1/sites').set('Authorization', `Bearer ${key}`).expect(401);
});

test('a key stops with the plan, with removal, and in admin-only mode', async () => {
    config.adminOnly = true;
    await get('/sites', key).expect(401);
    config.adminOnly = false;
    await pool.query("UPDATE workspaces SET plan_until = now() - interval '1 minute' WHERE id = $1", [a.id]);
    await get('/sites', key).expect(401);
    await paid(a);
    const [item] = (await inWorkspace(a, () => apiKeys.list())).items;
    await expect(inWorkspace(b, () => apiKeys.revoke(item.id))).rejects.toThrow('not found');
    await expect(inWorkspace(a, () => query("UPDATE api_keys SET key_hash = 'x'"))).rejects.toThrow('permission denied');
    await inWorkspace(a, () => apiKeys.revoke(item.id));
    await get('/sites', key).expect(401);
});
