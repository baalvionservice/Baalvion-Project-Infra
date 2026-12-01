'use strict';
// Every route under a workspace, enumerated from the router itself so a new route cannot be
// added without being covered: strangers get 404, viewers cannot change anything.
const { token } = require('./auth');

process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_UPLOAD_PER_MIN = '1000';
process.env.RATE_LIMIT_COUPON_PER_MIN = '1000';
process.env.RATE_LIMIT_GENERATE_PER_MIN = '1000';

const request = require('supertest');
const { db, resetSchema } = require('./helpers');
const app = require('../index');
const studio = require('../routes/studio');

const OWNER = token('iso-owner');
const STRANGER = token('iso-stranger');
const VIEWER = token('iso-viewer');
const ID = '11111111-1111-4111-8111-111111111111';

const routes = studio.stack.filter((l) => l.route).flatMap((l) => Object.keys(l.route.methods).map((method) => [method, l.route.path]));

// A body that passes validation, so the answer comes from the permission check.
const BODIES = {
    'post /brands': { name: 'x' }, 'patch /brands/:brandId': { name: 'x' }, 'post /brands/:brandId/apply': { prompt: 'x' },
    'post /snippets': { kind: 'prompt', name: 'x', body: 'x' }, 'post /files/from-output': { outputId: ID }, 'patch /files/:fileId': { title: 'x' },
    'post /folders': { name: 'x' }, 'post /posts': { title: 'x' }, 'patch /posts/:postId': { title: 'x' },
    'post /posts/:postId/schedule': { at: '2099-01-01T00:00:00.000Z' }, 'post /posts/:postId/queue': { queueId: ID },
    'post /posts/:postId/targets/:targetId/outcome': { outcome: 'published' },
    'post /queues': { name: 'x', slots: [{ day: 1, time: '09:00' }] }, 'put /queues/:queueId': { name: 'x', slots: [{ day: 1, time: '09:00' }] },
    'post /social-accounts': { platform: 'x', handle: 'x' }, 'post /hashtag-sets': { name: 'x', tags: ['x'] },
    'post /workflows': { name: 'x', definition: { steps: [{ key: 'a', type: 'text', config: { template: 'x' } }] } },
    'post /workflows/estimate': { definition: { steps: [] } }, 'patch /workflows/:workflowId': { name: 'x' },
    'post /workflows/:workflowId/runs': { inputs: {} }, 'post /runs/:runId/approve': { approved: true },
    'post /copy': { action: 'caption', brief: 'x' },
    'post /workflows/:workflowId/schedules': { frequency: 'daily', time: '09:00', maxCredits: 0 }, 'patch /schedules/:scheduleId': { active: false }, 'post /copy/estimate': { action: 'caption', brief: 'x' },
};
// POSTs that only read.
const READS = new Set(['post /brands/:brandId/apply', 'post /workflows/estimate']);

let team;
const call = (who, method, path) => {
    const url = `/v1/workspaces/${team}${path.replace(/:[A-Za-z]+/g, ID)}`;
    const r = request(app)[method](url).set('Authorization', who);
    return method === 'get' || method === 'delete' ? r : r.send(BODIES[`${method} ${path}`] || {});
};

beforeAll(async () => {
    await resetSchema();
    team = (await request(app).post('/v1/workspaces').set('Authorization', OWNER).send({ name: 'Private' }).expect(201)).body.data.id;
    const invite = (await request(app).post(`/v1/workspaces/${team}/invites`).set('Authorization', OWNER).send({ role: 'viewer' }).expect(201)).body.data;
    await request(app).post('/v1/workspaces/invites/accept').set('Authorization', VIEWER).send({ token: invite.token }).expect(200);
});
afterAll(() => db.pool.end());

test('the router still holds the routes this covers', () => {
    expect(routes.length).toBeGreaterThan(45);
});

test.each(routes)('stranger: %s %s is not found', async (method, path) => {
    const res = await call(STRANGER, method, path);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
});

test.each(routes.filter(([m, p]) => m !== 'get' && !READS.has(`${m} ${p}`)))('viewer: %s %s is refused', async (method, path) => {
    const res = await call(VIEWER, method, path);
    // 403 for the role; 404 where the made-up item is looked up first.
    expect([403, 404]).toContain(res.status);
});

test('signing in is required everywhere', async () => {
    for (const [method, path] of routes) {
        const res = await request(app)[method](`/v1/workspaces/${team}${path.replace(/:[A-Za-z]+/g, ID)}`);
        expect(res.status).toBe(401);
    }
});
