'use strict';
// Conditions, schedules, writing and publishing steps, and cutting video with the real ffmpeg on
// this machine. The writing model is a stand-in; no provider is called.
const { token } = require('./auth');

process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_UPLOAD_PER_MIN = '1000';
process.env.RATE_LIMIT_GENERATE_PER_MIN = '1000';
process.env.OPENAI_API_KEY = 'key-openai';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const request = require('supertest');
const { db, resetSchema, openForCustomers, store, providers } = require('./helpers');
const app = require('../index');
const workflows = require('../service/workflows');
const schedules = require('../service/schedules');
const video = require('../service/video');
const processor = require('../service/processor');
const storage = require('../service/storage');
const wallet = require('../service/wallet');

const OWNER = token('auto-owner');
const STRANGER = token('auto-stranger');
const as = (t) => ({
    get: (url) => request(app).get(`/v1${url}`).set('Authorization', t),
    post: (url, body) => request(app).post(`/v1${url}`).set('Authorization', t).send(body),
    patch: (url, body) => request(app).patch(`/v1${url}`).set('Authorization', t).send(body),
    delete: (url) => request(app).delete(`/v1${url}`).set('Authorization', t),
});

const realFetch = global.fetch;
let said = 'A fine caption';
async function fake(input, init = {}) {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (url.hostname !== 'api.openai.com') return realFetch(input, init);
    return new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ options: [said] }) }] }], usage: { input_tokens: 50, output_tokens: 20 } }), { headers: { 'content-type': 'application/json' } });
}

let ws;
let userId;
let longVideo;
let silent;
const W = () => `/workspaces/${ws}`;

const upload = async (bytes) => (await request(app).post(`/v1${W()}/files`).set('Authorization', OWNER).set('Content-Type', 'application/octet-stream').send(bytes).expect(201)).body.data;
const makeVideo = (args) => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ai-test-video-')), 'v.mp4');
    execFileSync('ffmpeg', ['-v', 'error', '-y', ...args, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', file]);
    return fs.readFileSync(file);
};

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
    await db.query("UPDATE models SET enabled = true WHERE id = 'gpt-luna'");
    store.invalidate();
    providers.invalidate();
    global.fetch = fake;
    userId = (await as(OWNER).get('/me').expect(200)).body.data.userId;
    await db.tx((c) => wallet.grant(c, { userId, credits: 1000, source: 'promotional', originRef: 'test:auto', reason: 'test' }));
    ws = (await as(OWNER).get('/workspaces/personal').expect(200)).body.data.id;
    longVideo = await upload(makeVideo(['-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '12', '-c:a', 'aac']));
    silent = await upload(makeVideo(['-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=25', '-t', '3']));
});
afterAll(async () => { global.fetch = realFetch; await db.pool.end(); });

// Lets the workers go until the run stops moving.
async function drive(runId, rounds = 40) {
    let run;
    for (let i = 0; i < rounds; i += 1) {
        await db.query("UPDATE workflow_runs SET next_check_at = now() WHERE status = 'running'");
        await workflows.runOnce();
        await processor.runOnce();
        await processor.idle();
        await video.runOnce();
        run = (await as(OWNER).get(`${W()}/runs/${runId}`).expect(200)).body.data;
        if (run.status !== 'running') return run;
    }
    return run;
}

const make = async (definition, name = 'Flow') => (await as(OWNER).post(`${W()}/workflows`, { name, definition }).expect(201)).body.data;
const startRun = async (id, inputs = {}) => (await as(OWNER).post(`${W()}/workflows/${id}/runs`, { inputs }).expect(202)).body.data;

const topic = [{ key: 'topic', label: 'Topic', type: 'text' }];

describe('conditions', () => {
    const branch = {
        inputs: topic,
        steps: [
            { key: 'coffee', type: 'text', config: { template: 'Fresh coffee' }, when: { ref: 'input.topic', op: 'contains', value: 'Coffee' } },
            { key: 'other', type: 'text', config: { template: 'Something else' }, when: { ref: 'input.topic', op: 'not_contains', value: 'coffee' } },
            { key: 'draft', type: 'create_post', config: { title: 'Post', body: '{{steps.coffee}}{{steps.other}}', platforms: ['linkedin'] } },
        ],
    };

    test.each([['our coffee', 'Fresh coffee', 'other'], ['our tea', 'Something else', 'coffee']])('"%s" takes one branch and skips the other', async (value, body, skipped) => {
        const run = await drive((await startRun((await make(branch)).id, { topic: value })).id);
        expect(run.status).toBe('succeeded');
        expect(run.steps.find((s) => s.key === skipped).status).toBe('skipped');
        const post = (await as(OWNER).get(`${W()}/posts/${run.steps[2].postId}`).expect(200)).body.data;
        expect(post.body).toBe(body);
    });

    test('a step that needs what a skipped step would have made is skipped too', async () => {
        const run = await drive((await startRun((await make({
            inputs: topic,
            steps: [
                { key: 'draft', type: 'create_post', config: { title: 'x', platforms: ['linkedin'] }, when: { ref: 'input.topic', op: 'equals', value: 'yes' } },
                { key: 'send', type: 'publish_post', config: { post: 'steps.draft', delayMinutes: 5 } },
            ],
        })).id, { topic: 'no' })).id);
        expect(run.status).toBe('succeeded');
        expect(run.steps.map((s) => s.status)).toEqual(['skipped', 'skipped']);
    });

    test('a condition on something that is not text, or an unknown comparison, is refused', async () => {
        for (const when of [{ ref: 'steps.later', op: 'contains', value: 'x' }, { ref: 'input.topic', op: 'matches', value: 'x' }, { ref: 'input.topic', op: 'equals' }]) {
            await as(OWNER).post(`${W()}/workflows`, { name: 'bad', definition: { inputs: topic, steps: [{ key: 'a', type: 'text', config: { template: 'x' }, when }] } }).expect(400);
        }
    });
});

describe('writing and publishing steps', () => {
    test('the model writes, the post is made and scheduled, and credits are charged once', async () => {
        said = 'Written by the stand-in';
        const f = await make({
            inputs: topic,
            steps: [
                { key: 'words', type: 'write', config: { action: 'caption', input: '{{input.topic}}' } },
                { key: 'draft', type: 'create_post', config: { title: '{{input.topic}}', body: '{{steps.words}}', platforms: ['linkedin'] } },
                { key: 'send', type: 'publish_post', config: { post: 'steps.draft', delayMinutes: 30 } },
            ],
        });
        const before = (await wallet.summary(db, userId)).available;
        const run = await drive((await startRun(f.id, { topic: 'New roast' })).id);
        expect(run.status).toBe('succeeded');
        const post = (await as(OWNER).get(`${W()}/posts/${run.steps[2].postId}`).expect(200)).body.data;
        expect(post).toMatchObject({ body: 'Written by the stand-in', status: 'scheduled' });
        expect(new Date(post.scheduledAt).getTime() - Date.now()).toBeGreaterThan(28 * 60_000);
        expect(before - (await wallet.summary(db, userId)).available).toBe(run.spentCredits);
        expect(run.spentCredits).toBeGreaterThan(0);
    });

    test('both campaign examples from the brief are offered and well formed', async () => {
        const templates = (await as(OWNER).get(`${W()}/workflow-templates`).expect(200)).body.data;
        for (const id of ['product-campaign', 'long-video-to-shorts']) {
            const t = templates.find((x) => x.id === id);
            await as(OWNER).post(`${W()}/workflows`, { name: t.name, definition: t.definition }).expect(201);
        }
    });
});

describe('video', () => {
    const wait = async (task) => {
        await video.runOnce();
        return (await as(OWNER).get(`${W()}/media-tasks/${task.id}`).expect(200)).body.data;
    };
    const probeUpload = async (id) => {
        const { rows: [u] } = await db.query('SELECT storage_key, content_type FROM uploads WHERE id = $1', [id]);
        const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ai-test-probe-')), 'f');
        fs.writeFileSync(file, await storage.read(u.storage_key));
        const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=width,height,codec_type', '-of', 'json', file]);
        return JSON.parse(out);
    };

    test('chosen times are cut, in the shape asked for, into the library', async () => {
        const task = (await as(OWNER).post(`${W()}/files/${longVideo.id}/clips`, { clips: [{ start: 1, end: 4 }, { start: 6, end: 8 }], aspect: '9:16' }).expect(202)).body.data;
        const done = await wait(task);
        expect(done.status).toBe('succeeded');
        expect(done.files).toHaveLength(2);
        const info = await probeUpload(done.files[0].id);
        expect(Number(info.format.duration)).toBeGreaterThan(2.7);
        expect(Number(info.format.duration)).toBeLessThan(3.3);
        expect(info.streams.find((s) => s.codec_type === 'video')).toMatchObject({ width: 720, height: 1280 });
        const library = (await as(OWNER).get(`${W()}/files?kind=video`).expect(200)).body.data.items;
        expect(library.map((f) => f.id)).toEqual(expect.arrayContaining(done.files.map((f) => f.id)));
    }, 60_000);

    test('even pieces and the sound on its own', async () => {
        const even = await wait((await as(OWNER).post(`${W()}/files/${longVideo.id}/clips`, { count: 3, seconds: 2 }).expect(202)).body.data);
        expect(even.files).toHaveLength(3);
        const sound = await wait((await as(OWNER).post(`${W()}/files/${longVideo.id}/audio`, {}).expect(202)).body.data);
        expect(sound).toMatchObject({ status: 'succeeded', files: [expect.objectContaining({ kind: 'audio' })] });
        const none = await wait((await as(OWNER).post(`${W()}/files/${silent.id}/audio`, {}).expect(202)).body.data);
        expect(none).toMatchObject({ status: 'failed', error: 'That video has no sound.' });
    }, 90_000);

    test('bad requests and other people are refused', async () => {
        await as(OWNER).post(`${W()}/files/${longVideo.id}/clips`, { clips: [{ start: 5, end: 2 }] }).expect(400);
        await as(OWNER).post(`${W()}/files/${longVideo.id}/clips`, { count: 50, seconds: 2 }).expect(400);
        await as(OWNER).post(`${W()}/files/${longVideo.id}/clips`, {}).expect(400);
        await as(STRANGER).post(`${W()}/files/${longVideo.id}/clips`, { count: 1, seconds: 2 }).expect(404);
        const late = await wait((await as(OWNER).post(`${W()}/files/${longVideo.id}/clips`, { clips: [{ start: 500, end: 510 }] }).expect(202)).body.data);
        expect(late.status).toBe('failed');
    }, 60_000);

    test('a playlist dressed up as a video is not followed', async () => {
        // Starts like an MP4 so it is accepted, but ffmpeg is told to read it only as MP4.
        const trick = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.from('\n#EXTM3U\nhttp://169.254.169.254/secret\n')]);
        const file = await upload(trick);
        const done = await wait((await as(OWNER).post(`${W()}/files/${file.id}/clips`, { count: 1, seconds: 2 }).expect(202)).body.data);
        expect(done).toMatchObject({ status: 'failed', error: 'That video could not be processed.' });
    }, 60_000);

    test('inside a workflow: sound, then vertical clips, then a post', async () => {
        const f = await make({
            inputs: [{ key: 'v', label: 'Video', type: 'video' }],
            steps: [
                { key: 'sound', type: 'extract_audio', config: { from: 'input.v' } },
                { key: 'clips', type: 'video_clips', config: { from: 'input.v', count: 2, seconds: 3, aspect: '1:1' } },
                { key: 'draft', type: 'create_post', config: { title: 'Clips', media: ['steps.clips'], platforms: ['youtube'] } },
            ],
        });
        const run = await drive((await startRun(f.id, { v: longVideo.id })).id);
        expect(run.status).toBe('succeeded');
        const post = (await as(OWNER).get(`${W()}/posts/${run.steps[2].postId}`).expect(200)).body.data;
        expect(post.media[0].kind).toBe('video');
    }, 90_000);
});

describe('schedules', () => {
    let flow;
    beforeAll(async () => {
        flow = await make({ inputs: topic, steps: [{ key: 'a', type: 'text', config: { template: '{{input.topic}}' } }] }, 'Daily note');
    });
    const add = (body) => as(OWNER).post(`${W()}/workflows/${flow.id}/schedules`, body);

    test('a spending limit, valid inputs and a day for weekly are required', async () => {
        await add({ frequency: 'daily', time: '09:00', inputs: { topic: 'x' } }).expect(400);
        await add({ frequency: 'daily', time: '09:00', maxCredits: 0, inputs: {} }).expect(400);
        await add({ frequency: 'weekly', time: '09:00', maxCredits: 0, inputs: { topic: 'x' } }).expect(400);
        await add({ frequency: 'daily', time: '25:00', maxCredits: 0, inputs: { topic: 'x' } }).expect(400);
        await as(STRANGER).get(`${W()}/workflows/${flow.id}/schedules`).expect(404);
    });

    test('the next time is in the workspace clock; when due it runs once and moves on', async () => {
        const s = (await add({ frequency: 'daily', time: '09:00', maxCredits: 5, inputs: { topic: 'morning' } }).expect(201)).body.data;
        const next = new Date(s.nextRunAt);
        // Asia/Kolkata is UTC+5:30.
        expect([next.getUTCHours(), next.getUTCMinutes()]).toEqual([3, 30]);
        expect(await schedules.runDue()).toBe(0);
        await db.query('UPDATE workflow_schedules SET next_run_at = now() WHERE id = $1', [s.id]);
        expect(await schedules.runDue()).toBe(1);
        expect(await schedules.runDue()).toBe(0);
        const listed = (await as(OWNER).get(`${W()}/workflows/${flow.id}/schedules`).expect(200)).body.data.schedules[0];
        expect(listed.lastRunId).toBeTruthy();
        expect(new Date(listed.nextRunAt).getTime()).toBeGreaterThan(Date.now());
        expect((await drive(listed.lastRunId)).status).toBe('succeeded');
        await as(OWNER).delete(`${W()}/schedules/${s.id}`).expect(200);
    });

    test('three failures in a row switch it off and say why', async () => {
        const writing = await make({ inputs: topic, steps: [{ key: 'w', type: 'write', config: { action: 'caption', input: '{{input.topic}}' } }] }, 'Writes');
        const s = (await as(OWNER).post(`${W()}/workflows/${writing.id}/schedules`, { frequency: 'daily', time: '10:00', maxCredits: 0, inputs: { topic: 'x' } }).expect(201)).body.data;
        for (let i = 0; i < 3; i += 1) {
            await db.query('UPDATE workflow_schedules SET next_run_at = now() WHERE id = $1', [s.id]);
            await schedules.runDue();
        }
        const after = (await as(OWNER).get(`${W()}/workflows/${writing.id}/schedules`).expect(200)).body.data.schedules[0];
        expect(after.active).toBe(false);
        expect(after.lastError).toMatch(/limit/);
        const notes = (await db.query("SELECT title FROM notifications WHERE user_id = $1 AND kind = 'workflow.schedule_failed' ORDER BY created_at", [userId])).rows;
        expect(notes).toHaveLength(3);
        expect(notes[2].title).toMatch(/switched off/);
    });
});
