'use strict';
// "Delete my data" for someone who has used everything: one missed link between tables would
// make it fail for exactly the customers with the most to delete.
const { token } = require('./auth');

process.env.FAL_KEY = 'test-fal-key';
process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_UPLOAD_PER_MIN = '1000';
process.env.RATE_LIMIT_COUPON_PER_MIN = '1000';

const request = require('supertest');
const { db, resetSchema, openForCustomers } = require('./helpers');
const app = require('../index');
const posts = require('../service/posts');
const workflows = require('../service/workflows');
const moderation = require('../service/moderation');

const as = (t) => ({
    get: (url) => request(app).get(url).set('Authorization', t),
    post: (url, body) => request(app).post(url).set('Authorization', t).send(body),
});
const png = (salt) => {
    const b = Buffer.alloc(97);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
    b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(512, 16); b.writeUInt32BE(512, 20); b[96] = salt;
    return b;
};
const upload = (t, url, salt) => request(app).post(url).set('Authorization', t).set('Content-Type', 'application/octet-stream').send(png(salt)).expect(201);

const LEAVER = token('heavy-user');
const BOSS = token('their-boss');
const W = '/v1/workspaces/personal';

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
});
afterAll(() => db.pool.end());

test('erasure succeeds, removes what is theirs and keeps what is the team\'s', async () => {
    const userId = (await as(LEAVER).get('/v1/me').expect(200)).body.data.userId;
    await as(BOSS).get('/v1/me').expect(200);

    // Everything in their own workspace.
    const folder = (await as(LEAVER).post(`${W}/folders`, { name: 'f' }).expect(201)).body.data;
    const logo = (await upload(LEAVER, `${W}/files?folderId=${folder.id}`, 1)).body.data;
    const brand = (await as(LEAVER).post(`${W}/brands`, { name: 'Mine', logoUploadId: logo.id }).expect(201)).body.data;
    await as(LEAVER).post(`${W}/snippets`, { kind: 'prompt', name: 'n', body: 'private words', brandId: brand.id }).expect(201);
    await as(LEAVER).post(`${W}/hashtag-sets`, { name: 'h', tags: ['x'] }).expect(201);
    await as(LEAVER).post(`${W}/social-accounts`, { platform: 'x', handle: 'mine' }).expect(201);
    const queue = (await as(LEAVER).post(`${W}/queues`, { name: 'q', slots: [{ day: 1, time: '09:00' }] }).expect(201)).body.data[0];
    const post = (await as(LEAVER).post(`${W}/posts`, { title: 'private title', brandId: brand.id, mediaIds: [logo.id], targets: [{ platform: 'linkedin' }] }).expect(201)).body.data;
    await as(LEAVER).post(`${W}/posts/${post.id}/queue`, { queueId: queue.id }).expect(200);
    const flow = (await as(LEAVER).post(`${W}/workflows`, { name: 'w', definition: { steps: [{ key: 'a', type: 'text', config: { template: 'private text' } }, { key: 'b', type: 'approval', config: {} }] } }).expect(201)).body.data;
    await as(LEAVER).post(`${W}/workflows/${flow.id}/runs`, {}).expect(202);
    await workflows.runOnce();
    await workflows.runOnce();
    await as(LEAVER).post('/v1/reports', { targetType: 'upload', targetId: logo.id, reason: 'testing' }).expect(201);
    await as(LEAVER).post('/v1/developer/keys', { name: 'k' }).expect(201);
    await db.query('INSERT INTO support_notes (user_id, author_id, body) VALUES ($1, $1, $2)', [userId, 'note']);
    await db.query("INSERT INTO user_preferences (user_id) VALUES ($1)", [userId]);

    // And content added to somebody else's team.
    const team = (await as(BOSS).post('/v1/workspaces', { name: 'Company' }).expect(201)).body.data.id;
    const invite = (await as(BOSS).post(`/v1/workspaces/${team}/invites`, { role: 'editor' }).expect(201)).body.data;
    await as(LEAVER).post('/v1/workspaces/invites/accept', { token: invite.token }).expect(200);
    const shared = (await upload(LEAVER, `/v1/workspaces/${team}/files`, 2)).body.data;
    const teamPost = (await as(LEAVER).post(`/v1/workspaces/${team}/posts`, { title: 'company post', mediaIds: [shared.id] }).expect(201)).body.data;
    await as(LEAVER).post('/v1/projects', { name: 'Company project', workspaceId: team }).expect(201);

    await as(LEAVER).post('/v1/me/erase', { confirm: 'DELETE MY DATA' }).expect(200);

    const count = async (sql) => (await db.query(sql, [userId])).rows.length;
    const own = "organization_id IN (SELECT id FROM organizations WHERE owner_id = $1)";
    for (const table of ['brands', 'brand_snippets', 'hashtag_sets', 'social_profiles', 'publishing_queues', 'posts', 'workflows', 'workflow_runs', 'content_folders']) {
        expect([table, await count(`SELECT 1 FROM ${table} WHERE ${own}`)]).toEqual([table, 0]);
    }
    expect(await count('SELECT 1 FROM uploads WHERE user_id = $1 AND workspace_id IS NULL')).toBe(0);
    for (const table of ['support_notes', 'user_preferences', 'notifications', 'organization_members']) {
        expect([table, await count(`SELECT 1 FROM ${table} WHERE user_id = $1`)]).toEqual([table, 0]);
    }
    expect(await count("SELECT 1 FROM api_keys WHERE user_id = $1 AND revoked_at IS NULL")).toBe(0);

    // The team still has its work.
    await as(BOSS).get(`/v1/workspaces/${team}/posts/${teamPost.id}`).expect(200);
    expect((await as(BOSS).get(`/v1/workspaces/${team}/files`).expect(200)).body.data.items.map((f) => f.id)).toContain(shared.id);
    expect((await as(BOSS).get('/v1/projects').expect(200)).body.data.map((p) => p.name)).toContain('Company project');

    // Signing in again is a new, empty account.
    const again = (await as(LEAVER).get('/v1/me').expect(200)).body.data;
    expect(again.userId).not.toBe(userId);
    expect((await as(LEAVER).get(`${W}/posts`).expect(200)).body.data).toEqual([]);
    expect(await posts.releaseDue()).toBe(0);
    await expect(moderation.openReports()).resolves.toEqual([]);
});
