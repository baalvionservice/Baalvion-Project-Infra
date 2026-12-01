'use strict';
const { token } = require('./auth');

process.env.FAL_KEY = 'test-fal-key';
process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_UPLOAD_PER_MIN = '1000';
process.env.RATE_LIMIT_GENERATE_PER_MIN = '1000';
process.env.RATE_LIMIT_COUPON_PER_MIN = '1000';

const request = require('supertest');
const { db, resetSchema, openForCustomers } = require('./helpers');
const app = require('../index');
const processor = require('../service/processor');
const workflows = require('../service/workflows');
const wallet = require('../service/wallet');
const { validate } = require('../workflows/definition');
const { TEMPLATES } = require('../workflows/templates');
const store = require('../registry/store');

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const png = (salt) => {
    const b = Buffer.alloc(97);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
    b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(512, 16); b.writeUInt32BE(512, 20); b[96] = salt;
    return b;
};
const realFetch = global.fetch;
const fal = { mode: 'ok', submits: 0 };

const as = (t) => ({
    get: (url) => request(app).get(url).set('Authorization', t),
    post: (url, body) => request(app).post(url).set('Authorization', t).send(body),
    patch: (url, body) => request(app).patch(url).set('Authorization', t).send(body),
    delete: (url) => request(app).delete(url).set('Authorization', t),
});
const W = '/v1/workspaces/personal';
const USER = token('wf-user');
const OTHER = token('wf-other');
let userId;
let picture;

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
    global.fetch = async (input, init = {}) => {
        const url = new URL(String(input));
        if (url.hostname === 'queue.fal.run') {
            if (init.method === 'POST') {
                fal.submits += 1;
                if (fal.mode === 'reject') return json(422, { detail: 'bad input' });
                const id = `r${fal.submits}`;
                return json(200, { request_id: id, status_url: `https://queue.fal.run/a/b/requests/${id}/status`, response_url: `https://queue.fal.run/a/b/requests/${id}`, cancel_url: `https://queue.fal.run/a/b/requests/${id}/cancel` });
            }
            if (url.pathname.endsWith('/status')) return json(200, { status: 'COMPLETED' });
            return json(200, { images: [{ url: 'https://v3.fal.media/files/o.png', width: 512, height: 512 }], image: { url: 'https://v3.fal.media/files/o.png', width: 512, height: 512 } });
        }
        if (url.hostname === 'v3.fal.media') return new Response(png(200), { status: 200 });
        return realFetch(input, init);
    };
    userId = (await as(USER).get('/v1/me').expect(200)).body.data.userId;
    await as(OTHER).get('/v1/me').expect(200);
    picture = (await request(app).post(`${W}/files`).set('Authorization', USER).set('Content-Type', 'application/octet-stream').send(png(1)).expect(201)).body.data;
});
afterAll(async () => {
    global.fetch = realFetch;
    await db.pool.end();
});

// Both loops, as the worker would run them, until nothing more happens.
async function drain() {
    for (let i = 0; i < 20; i += 1) {
        await db.query('UPDATE generation_jobs SET next_poll_at = now(), locked_until = NULL');
        await db.query('UPDATE workflow_runs SET next_check_at = now(), locked_until = NULL');
        await processor.runOnce();
        await workflows.runOnce();
    }
}

const GENERATING = {
    inputs: [{ key: 'subject', label: 'Subject', type: 'text' }],
    steps: [
        { key: 'art', type: 'generate', name: 'Paint', config: { model: 'flux-schnell', prompt: 'A painting of {{input.subject}}' } },
        { key: 'draft', type: 'create_post', name: 'Draft', config: { title: '{{input.subject}}', body: 'New: {{input.subject}}', media: ['steps.art'], platforms: ['linkedin'] } },
    ],
};
const create = async (definition, name = 'Flow') => (await as(USER).post(`${W}/workflows`, { name, definition }).expect(201)).body.data;
const run = async (id, body) => (await as(USER).post(`${W}/workflows/${id}/runs`, body).expect(202)).body.data;
const view = async (id) => (await as(USER).get(`${W}/runs/${id}`).expect(200)).body.data;

describe('definitions', () => {
    test('every ready-made workflow is valid', async () => {
        const models = [...(await store.all()).values()];
        for (const t of TEMPLATES) expect(() => validate(t.definition, { models })).not.toThrow();
    });

    test('a step cannot use something that is not there yet, or of the wrong kind', async () => {
        const res = await as(USER).post(`${W}/workflows`, { name: 'bad', definition: { inputs: [{ key: 'photo', label: 'Photo', type: 'image' }], steps: [
            { key: 'a', type: 'text', config: { template: '{{steps.b}} and {{input.photo}}' } },
            { key: 'b', type: 'text', config: { template: 'hello' } },
            { key: 'c', type: 'save_to_library', config: { from: 'steps.b' } },
            { key: 'd', type: 'launch_rocket', config: {} },
        ] } }).expect(400);
        expect(res.body.error.details.definition).toHaveLength(4);
    });

    test('a brand or queue from another workspace is refused', async () => {
        const brand = (await as(OTHER).post(`${W}/brands`, { name: 'Theirs' }).expect(201)).body.data;
        await as(USER).post(`${W}/workflows`, { name: 'x', definition: { steps: [{ key: 'p', type: 'create_post', config: { title: 't', brandId: brand.id } }] } }).expect(400);
    });

    test('cost is estimated from listed prices and says whether it can run', async () => {
        const e = (await as(USER).post(`${W}/workflows/estimate`, { definition: GENERATING }).expect(200)).body.data;
        expect(e.steps).toEqual([expect.objectContaining({ key: 'art', ready: true })]);
        expect(e.minCredits).toBeGreaterThan(0);
        await db.query('UPDATE providers SET allow_app = false');
        require('../service/providers').invalidate();
        const off = (await as(USER).post(`${W}/workflows/estimate`, { definition: GENERATING }).expect(200)).body.data;
        expect(off.canRun).toBe(false);
        const f = await create(GENERATING);
        const res = await as(USER).post(`${W}/workflows/${f.id}/runs`, { inputs: { subject: 'x' } }).expect(503);
        expect(res.body.error.code).toBe('WORKFLOW_NOT_READY');
        await db.query('UPDATE providers SET allow_app = true');
        require('../service/providers').invalidate();
    });
});

describe('running', () => {
    test('generates, charges once, and drafts a post with the result', async () => {
        fal.mode = 'ok';
        const before = (await as(USER).get('/v1/credits').expect(200)).body.data.available;
        const submits = fal.submits;
        const r = await run((await create(GENERATING)).id, { inputs: { subject: 'a harbour' } });
        await drain();
        const done = await view(r.id);
        expect(done.status).toBe('succeeded');
        expect(fal.submits).toBe(submits + 1);
        expect(done.spentCredits).toBeGreaterThan(0);
        expect((await as(USER).get('/v1/credits').expect(200)).body.data.available).toBe(before - done.spentCredits);
        const post = (await as(USER).get(`${W}/posts/${done.steps[1].postId}`).expect(200)).body.data;
        expect(post.body).toBe('New: a harbour');
        expect(post.media).toHaveLength(1);
        expect(post.status).toBe('draft');
    });

    test('a failed step stops the run, refunds, and retry runs only that step again', async () => {
        fal.mode = 'reject';
        const before = (await as(USER).get('/v1/credits').expect(200)).body.data.available;
        const r = await run((await create(GENERATING)).id, { inputs: { subject: 'a storm' } });
        await drain();
        const failed = await view(r.id);
        expect(failed.status).toBe('failed');
        expect(failed.steps[0]).toMatchObject({ status: 'failed' });
        expect(failed.steps[1].status).toBe('pending');
        expect(failed.spentCredits).toBe(0);
        expect((await as(USER).get('/v1/credits').expect(200)).body.data.available).toBe(before);
        await as(OTHER).post(`${W}/runs/${r.id}/retry`).expect(404);
        fal.mode = 'ok';
        await as(USER).post(`${W}/runs/${r.id}/retry`).expect(200);
        await drain();
        const again = await view(r.id);
        expect(again.status).toBe('succeeded');
        expect(again.steps[0].attempt).toBe(2);
    });

    test('approval pauses the run until someone decides', async () => {
        const f = await create(TEMPLATES.find((t) => t.id === 'announcement').definition, 'Announce');
        const r = await run(f.id, { inputs: { headline: 'We moved', detail: 'New address.', picture: picture.id } });
        await drain();
        const waiting = await view(r.id);
        expect(waiting.status).toBe('waiting_approval');
        expect(waiting.steps[0].text).toBe('We moved\n\nNew address.');
        await as(USER).post(`${W}/runs/${r.id}/approve`, { approved: true }).expect(200);
        await drain();
        expect((await view(r.id)).status).toBe('succeeded');
        await as(USER).post(`${W}/runs/${r.id}/approve`, { approved: true }).expect(409);
        const second = await run(f.id, { inputs: { headline: 'a', detail: 'b', picture: picture.id } });
        await drain();
        const rejected = (await as(USER).post(`${W}/runs/${second.id}/approve`, { approved: false }).expect(200)).body.data;
        expect(rejected.status).toBe('canceled');
        expect(rejected.steps[2].status).toBe('pending');
    });

    test('inputs are checked before anything is spent', async () => {
        const f = await create(TEMPLATES.find((t) => t.id === 'announcement').definition);
        await as(USER).post(`${W}/workflows/${f.id}/runs`, { inputs: { headline: 'x' } }).expect(400);
        await as(USER).post(`${W}/workflows/${f.id}/runs`, { inputs: { headline: 'x', detail: 'y', picture: '00000000-0000-4000-8000-000000000000' } }).expect(404);
    });

    test('a credit limit refuses a run that cannot fit, and stops one that runs out', async () => {
        fal.mode = 'ok';
        await db.tx((c) => wallet.grant(c, { userId, credits: 100, source: 'purchase', originRef: 'wf:test', reason: 'test' }));
        const two = { inputs: [], steps: [1, 2].map((n) => ({ key: `s${n}`, type: 'generate', name: `S${n}`, config: { model: 'flux-pro-1.1', prompt: 'x' } })) };
        const f = await create(two);
        const e = (await as(USER).post(`${W}/workflows/estimate`, { definition: two }).expect(200)).body.data;
        const one = e.steps[0].minCredits;
        const refused = await as(USER).post(`${W}/workflows/${f.id}/runs`, { maxCredits: one }).expect(400);
        expect(refused.body.error.code).toBe('OVER_BUDGET');
        const r = await run(f.id, { maxCredits: 2 * one });
        // The limit is lowered under it, as happens when a real price exceeds the estimate.
        await db.query('UPDATE workflow_runs SET max_credits = $2 WHERE id = $1', [r.id, one]);
        await drain();
        const stopped = await view(r.id);
        expect(stopped.status).toBe('failed');
        expect(stopped.steps[1].error.code).toBe('OVER_BUDGET');
        expect(stopped.spentCredits).toBeLessThanOrEqual(one);
    });

    test('cancelling stops the run, and outsiders see none of it', async () => {
        const f = await create(TEMPLATES.find((t) => t.id === 'announcement').definition);
        const r = await run(f.id, { inputs: { headline: 'a', detail: 'b', picture: picture.id } });
        for (const url of [`${W}/workflows/${f.id}`, `${W}/runs/${r.id}`]) await as(OTHER).get(url).expect(404);
        await as(OTHER).post(`${W}/runs/${r.id}/cancel`).expect(404);
        await as(USER).post(`${W}/runs/${r.id}/cancel`).expect(200);
        await drain();
        expect((await view(r.id)).status).toBe('canceled');
    });

    // The run page offers Approve for any step that still says it is waiting.
    test('a cancelled run has no step still waiting or working', async () => {
        const f = await create(TEMPLATES.find((t) => t.id === 'announcement').definition);
        const r = await run(f.id, { inputs: { headline: 'a', detail: 'b', picture: picture.id } });
        await drain();
        expect((await view(r.id)).steps[1].status).toBe('waiting');
        const after = (await as(USER).post(`${W}/runs/${r.id}/cancel`).expect(200)).body.data;
        expect(after.steps.map((x) => x.status)).toEqual(['succeeded', 'pending', 'pending']);
    });
});
