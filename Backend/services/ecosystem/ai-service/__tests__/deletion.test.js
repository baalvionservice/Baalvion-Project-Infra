'use strict';
// "Delete" must mean the bytes are gone when the request returns, for every way of deleting.
const { token } = require('./auth');

process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_UPLOAD_PER_MIN = '1000';
process.env.RATE_LIMIT_COUPON_PER_MIN = '1000';

const request = require('supertest');
const { db, resetSchema, makeUser } = require('./helpers');
const app = require('../index');
const storage = require('../service/storage');
const moderation = require('../service/moderation');

const png = (salt) => {
    const b = Buffer.alloc(97);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
    b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(512, 16); b.writeUInt32BE(512, 20); b[96] = salt;
    return b;
};
const USER = token('deleter');
const W = '/v1/workspaces/personal';
let userId;

beforeAll(async () => {
    await resetSchema();
    userId = (await request(app).get('/v1/me').set('Authorization', USER).expect(200)).body.data.userId;
});
afterAll(() => db.pool.end());

const upload = async (url, salt) => (await request(app).post(url).set('Authorization', USER).set('Content-Type', 'application/octet-stream').send(png(salt)).expect(201)).body.data;
const linkStatus = async (url) => (await request(app).get(new URL(url).pathname)).status;
const del = (url) => request(app).delete(url).set('Authorization', USER).expect(200);

// A finished generation, written directly: no provider is connected.
async function output() {
    const { rows: [job] } = await db.query(
        `INSERT INTO generation_jobs (user_id, model_id, category, task, status, input, provider, provider_model_id, estimated_credits, completed_at)
         VALUES ($1, 'flux-schnell', 'image', 'text_to_image', 'succeeded', '{"params":{}}', 'fal', 'x', 1, now()) RETURNING id`,
        [userId],
    );
    const key = `outputs/${userId}/${job.id}/0.png`;
    await storage.put(key, png(9), 'image/png');
    const { rows: [o] } = await db.query(
        "INSERT INTO generation_outputs (job_id, user_id, kind, storage_key, content_type, bytes) VALUES ($1, $2, 'image', $3, 'image/png', 97) RETURNING id",
        [job.id, userId, key],
    );
    return { id: o.id, jobId: job.id, url: await storage.signedUrl(key) };
}

test('a deleted upload cannot be downloaded the moment the request returns', async () => {
    const f = await upload('/v1/uploads', 1);
    expect(await linkStatus(f.url)).toBe(200);
    await del(`/v1/uploads/${f.id}`);
    expect(await linkStatus(f.url)).toBe(404);
});

test('the same for a library file', async () => {
    const f = await upload(`${W}/files`, 2);
    await del(`${W}/files/${f.id}`);
    expect(await linkStatus(f.url)).toBe(404);
});

test('deleting a result from history removes its file, not only the listing', async () => {
    const o = await output();
    expect(await linkStatus(o.url)).toBe(200);
    await del(`/v1/outputs/${o.id}`);
    expect(await linkStatus(o.url)).toBe(404);
    const { rows: [row] } = await db.query('SELECT storage_key, deleted_at FROM generation_outputs WHERE id = $1', [o.id]);
    expect(row.storage_key).toBeNull();
    expect(row.deleted_at).not.toBeNull();
    const job = (await request(app).get(`/v1/generations/${o.jobId}`).set('Authorization', USER).expect(200)).body.data;
    expect(job.outputs).toEqual([]);
});

test('removal by staff and deleting a team take effect at once', async () => {
    const reported = await upload('/v1/uploads', 3);
    await moderation.takeDown(await makeUser(), 'upload', reported.id, 'unlawful');
    expect(await linkStatus(reported.url)).toBe(404);

    const team = (await request(app).post('/v1/workspaces').set('Authorization', USER).send({ name: 'T' }).expect(201)).body.data.id;
    const shared = await upload(`/v1/workspaces/${team}/files`, 4);
    await del(`/v1/workspaces/${team}`);
    expect(await linkStatus(shared.url)).toBe(404);
});

test('a storage failure leaves the file queued for the worker and still hides it', async () => {
    const f = await upload('/v1/uploads', 5);
    const spy = jest.spyOn(storage, 'remove').mockRejectedValue(new Error('storage is down'));
    await del(`/v1/uploads/${f.id}`);
    spy.mockRestore();
    expect((await request(app).get('/v1/uploads').set('Authorization', USER).expect(200)).body.data.map((x) => x.id)).not.toContain(f.id);
    const { rows } = await db.query('SELECT attempts, last_error FROM storage_deletions');
    expect(rows).toEqual([{ attempts: 1, last_error: 'storage is down' }]);
});
