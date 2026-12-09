'use strict';
// The six providers added on 2026-11-30, run end to end against stand-ins that answer in the shapes
// their documentation gives. This proves our side only: no provider has been called.
const crypto = require('node:crypto');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.JWT_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' });
process.env.RATE_LIMIT_GENERATE_PER_MIN = '1000';
process.env.RATE_LIMIT_IP_PER_MIN = '10000';
for (const name of ['OPENAI_API_KEY', 'GEMINI_API_KEY', 'RUNWAY_API_KEY', 'STABILITY_API_KEY', 'BFL_API_KEY', 'ELEVENLABS_API_KEY', 'MESHY_API_KEY', 'DEEPGRAM_API_KEY']) process.env[name] = `key-${name}`;

const request = require('supertest');
const { db, resetSchema, openForCustomers, store, providers } = require('./helpers');
const app = require('../index');
const processor = require('../service/processor');
const wallet = require('../service/wallet');

function token(sub, { businesses } = {}) {
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const head = enc({ alg: 'RS256', typ: 'JWT' });
    const body = enc({ sub, iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 900, jti: crypto.randomUUID(), sid: 's', org_id: 'o', email_verified: true, roles: [], permissions: [], ...(businesses ? { businesses } : {}) });
    return `Bearer ${head}.${body}.${crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
}

const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 2, 0, 0, 0, 2, 0, 8, 2, 0, 0, 0]), Buffer.alloc(32)]);
const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(60)]);
const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(40)]);
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(40)]);
const glb = Buffer.concat([Buffer.from('glTF'), Buffer.alloc(40)]);

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const bytes = (buf, type) => new Response(buf, { status: 200, headers: { 'content-type': type } });
const sent = [];
let reply = {};
let serial = 0;
const unique = () => { serial += 1; return serial; };

const HOSTS = ['api.openai.com', 'generativelanguage.googleapis.com', 'api.dev.runwayml.com', 'dnznrvs05pmza.cloudfront.net', 'api.stability.ai', 'api.bfl.ai', 'api.us1.bfl.ai', 'delivery-eu1.bfl.ai', 'api.elevenlabs.io', 'api.meshy.ai', 'assets.meshy.ai', 'api.deepgram.com'];

async function stub(url, init) {
    const call = { host: url.hostname, path: url.pathname, search: url.search, method: init.method || 'GET', headers: init.headers || {} };
    if (init.body instanceof FormData) call.form = Object.fromEntries([...init.body.entries()].map(([k, v]) => [k, v instanceof Blob ? `file:${v.size}` : v]));
    else if (Buffer.isBuffer(init.body)) call.raw = init.body.length;
    else if (init.body) call.body = JSON.parse(init.body);
    sent.push(call);
    if (reply[url.hostname]) { const r = await reply[url.hostname](call); if (r) return r; }
    const p = url.pathname;
    switch (url.hostname) {
        case 'api.meshy.ai':
            if (call.method === 'POST') return json(202, { result: `task-${unique()}` });
            if (call.search.includes('page_size')) return json(200, []);
            return json(200, { status: 'SUCCEEDED', model_urls: { glb: 'https://assets.meshy.ai/model.glb' } });
        case 'assets.meshy.ai':
            return bytes(glb, 'model/gltf-binary');
        case 'api.deepgram.com':
            if (p === '/v1/listen') return json(200, { results: { channels: [{ alternatives: [{ transcript: 'hello from the recording' }] }] } });
            if (p === '/v1/speak') return bytes(mp3, 'audio/mpeg');
            return json(200, { projects: [] });
        case 'api.openai.com':
            if (p === '/v1/models') return json(200, { object: 'list', data: [{ id: 'gpt-image-2.6-flare' }] });
            if (p === '/v1/audio/transcriptions') return json(200, { text: 'hello from the recording' });
            return json(200, { data: [{ b64_json: png.toString('base64') }], usage: { input_tokens_details: { text_tokens: 20, image_tokens: 0 }, output_tokens: 1000 } });
        case 'generativelanguage.googleapis.com': {
            if (p === '/v1beta/models') return json(200, { models: [] });
            const type = call.body.response_format.type;
            const data = { image: png, video: mp4, audio: wav }[type];
            return json(200, { steps: [{ type: 'model_output', content: [{ type, data: data.toString('base64') }] }] });
        }
        case 'api.dev.runwayml.com':
            if (p === '/v1/organization') return json(200, { creditBalance: 500 });
            // The task id remembers whether a picture or a video was asked for.
            if (call.method === 'POST') return json(200, { id: `${p.endsWith('text_to_image') ? 'still' : 'clip'}-${unique()}` });
            return json(200, { status: 'SUCCEEDED', cost: { credits: 60 }, output: [`https://dnznrvs05pmza.cloudfront.net/${p.includes('still') ? 'out.png' : 'out.mp4'}`] });
        case 'dnznrvs05pmza.cloudfront.net': return p.endsWith('.png') ? bytes(png, 'image/png') : bytes(mp4, 'video/mp4');
        case 'api.stability.ai':
            if (p === '/v1/user/balance') return json(200, { credits: 25 });
            if (p.endsWith('stable-fast-3d')) return bytes(glb, 'model/gltf-binary');
            if (p.includes('/audio/')) return json(200, { audio: mp3.toString('base64'), finish_reason: 'SUCCESS' });
            return json(200, { image: png.toString('base64'), finish_reason: 'SUCCESS' });
        case 'api.bfl.ai':
            if (p === '/v1/credits') return json(200, { credits: 1000 });
            { const id = `bfl-${unique()}`; return json(200, { id, polling_url: `https://api.us1.bfl.ai/v1/get_result?id=${id}` }); }
        case 'api.us1.bfl.ai': return json(200, { status: 'Ready', cost: 3, result: { sample: 'https://delivery-eu1.bfl.ai/results/a.jpeg?sig=x' } });
        case 'delivery-eu1.bfl.ai': return bytes(png, 'image/png');
        case 'api.elevenlabs.io':
            if (p === '/v1/user/subscription') return json(200, { tier: 'starter', character_count: 10, character_limit: 100 });
            if (p === '/v1/speech-to-text') return json(200, { text: 'words that were said' });
            return bytes(mp3, 'audio/mpeg');
        default: return json(404, {});
    }
}

const realFetch = global.fetch;
const USER = token('prov-user');
const as = (t) => ({
    get: (url) => request(app).get(url).set('Authorization', t),
    post: (url, body) => request(app).post(url).set('Authorization', t).send(body),
});
let userId;
const uploads = {};

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
    // What staff do after a test run: switch the model on, and price the ones with no list price.
    await db.query("UPDATE models SET enabled = true");
    await db.query('UPDATE models SET credits_override = 7 WHERE pricing IS NULL');
    store.invalidate();
    global.fetch = async (input, init = {}) => {
        const url = new URL(typeof input === 'string' ? input : input.toString());
        return HOSTS.includes(url.hostname) ? stub(url, init) : realFetch(input, init);
    };
    userId = (await as(USER).get('/v1/me').expect(200)).body.data.userId;
    await db.tx((c) => wallet.grant(c, { userId, credits: 100000, source: 'purchase', originRef: 'test:prov', reason: 'test' }));
    for (const [name, file, buf] of [['image', 'a.png', png], ['mask', 'm.png', Buffer.concat([png, Buffer.from('x')])], ['audio', 'a.mp3', mp3]]) {
        const res = await request(app).post('/v1/uploads').set('Authorization', USER).set('Content-Type', 'application/octet-stream').set('X-Filename', file).send(buf).expect(201);
        uploads[name] = { type: 'upload', id: res.body.data.id };
    }
});
afterAll(async () => { global.fetch = realFetch; await db.pool.end(); });
beforeEach(async () => {
    sent.length = 0;
    reply = {};
    await db.query('UPDATE providers SET consecutive_failures = 0, circuit_open_until = NULL');
    providers.invalidate();
});

const balance = async () => (await as(USER).get('/v1/credits').expect(200)).body.data.available;
const generate = async (modelId, params) => (await as(USER).post('/v1/generations', { modelId, params }).expect(202)).body.data;
const view = async (id) => (await as(USER).get(`/v1/generations/${id}`).expect(200)).body.data;
async function run() {
    for (let i = 0; i < 3; i += 1) {
        await db.query("UPDATE generation_jobs SET next_poll_at = now(), locked_until = NULL WHERE status IN ('queued', 'submitted')");
        await processor.runOnce();
        await processor.idle();
    }
}
const stored = async (jobId) => (await db.query('SELECT kind, content_type, text_content, bytes FROM generation_outputs WHERE job_id = $1', [jobId])).rows;

const CASES = [
    // model, parameters, expected stored kind and type
    ['gpt-image-flare', () => ({ prompt: 'a lighthouse' }), 'image', 'image/png'],
    ['gpt-image-sunburst', () => ({ prompt: 'a lighthouse' }), 'image', 'image/png'],
    ['gpt-image-edit', () => ({ prompt: 'make it night', image: uploads.image }), 'image', 'image/png'],
    ['gpt-transcribe', () => ({ audio: uploads.audio }), 'text', 'text/plain'],
    ['nano-banana', () => ({ prompt: 'a lighthouse' }), 'image', 'image/png'],
    ['nano-banana-edit', () => ({ prompt: 'make it night', image: uploads.image }), 'image', 'image/png'],
    ['gemini-omni-video', () => ({ prompt: 'waves' }), 'video', 'video/mp4'],
    ['gemini-omni-animate', () => ({ prompt: 'waves', image: uploads.image }), 'video', 'video/mp4'],
    ['gemini-tts', () => ({ prompt: 'Hello there' }), 'audio', 'audio/wav'],
    ['runway-gen45', () => ({ prompt: 'waves' }), 'video', 'video/mp4'],
    ['runway-gen45-animate', () => ({ prompt: 'waves', image: uploads.image }), 'video', 'video/mp4'],
    ['runway-gen4-turbo', () => ({ prompt: 'waves', image: uploads.image }), 'video', 'video/mp4'],
    ['runway-gen4-image', () => ({ prompt: 'a lighthouse' }), 'image', 'image/png'],
    ['stable-image-core', () => ({ prompt: 'a lighthouse' }), 'image', 'image/png'],
    ['stable-image-ultra', () => ({ prompt: 'a lighthouse' }), 'image', 'image/png'],
    ['sd35-large', () => ({ prompt: 'a lighthouse' }), 'image', 'image/png'],
    ['stability-inpaint', () => ({ prompt: 'a door', image: uploads.image, mask: uploads.mask }), 'image', 'image/png'],
    ['stability-remove-background', () => ({ image: uploads.image }), 'image', 'image/png'],
    ['stability-upscale-fast', () => ({ image: uploads.image }), 'image', 'image/png'],
    ['stable-audio-25', () => ({ prompt: 'rain' }), 'audio', 'audio/mpeg'],
    ['stable-fast-3d', () => ({ image: uploads.image }), 'model3d', 'model/gltf-binary'],
    ['flux-2-pro-bfl', () => ({ prompt: 'a lighthouse' }), 'image', 'image/png'],
    ['flux-2-pro-edit-bfl', () => ({ prompt: 'make it night', image: uploads.image }), 'image', 'image/png'],
    ['flux-3-image-bfl', () => ({ prompt: 'a lighthouse' }), 'image', 'image/png'],
    ['eleven-multilingual', () => ({ prompt: 'Hello there' }), 'audio', 'audio/mpeg'],
    ['eleven-flash', () => ({ prompt: 'Hello there' }), 'audio', 'audio/mpeg'],
    ['eleven-sound', () => ({ prompt: 'a door' }), 'audio', 'audio/mpeg'],
    ['eleven-music', () => ({ prompt: 'calm piano' }), 'audio', 'audio/mpeg'],
    ['meshy-image-to-3d', () => ({ image: uploads.image }), 'model3d', 'model/gltf-binary'],
    ['deepgram-nova', () => ({ audio: uploads.audio }), 'text', 'text/plain'],
    ['deepgram-aura', () => ({ prompt: 'Hello there' }), 'audio', 'audio/mpeg'],
    ['eleven-scribe', () => ({ audio: uploads.audio }), 'text', 'text/plain'],
];

// Writing models are covered in text.test.js.
describe('every new model', () => {
    test('has a case here', async () => {
        const { rows } = await db.query("SELECT id FROM models WHERE provider_id IN ('openai', 'google', 'runway', 'stability', 'bfl', 'elevenlabs', 'meshy', 'deepgram') AND task <> 'text_generation' ORDER BY id");
        expect(rows.map((r) => r.id)).toEqual(CASES.map((c) => c[0]).sort());
    });

    test.each(CASES)('%s: sends, stores the result privately and charges once', async (modelId, params, kind, type) => {
        const before = await balance();
        const job = await generate(modelId, params());
        await run();
        const done = await view(job.id);
        expect({ status: done.status, error: done.error }).toEqual({ status: 'succeeded', error: null });
        const [out] = await stored(job.id);
        expect(out.kind).toBe(kind);
        expect(out.content_type).toBe(type);
        if (kind === 'text') expect(out.text_content.length).toBeGreaterThan(5);
        expect(before - await balance()).toBe(done.chargedCredits);
        expect(done.chargedCredits).toBeGreaterThan(0);
    });
});

describe('what is sent', () => {
    const last = (path) => [...sent].reverse().find((c) => c.path.includes(path));
    const one = async (modelId, params) => { await generate(modelId, params); await run(); };

    test('each provider gets its own key header and no other', async () => {
        await one('gpt-image-flare', { prompt: 'x' });
        expect(last('/v1/images/generations').headers.Authorization).toBe('Bearer key-OPENAI_API_KEY');
        expect(last('/v1/images/generations').body).toMatchObject({ model: 'gpt-image-2.6-flare', prompt: 'x', size: '1024x1024', quality: 'medium', n: 1 });
        await one('nano-banana', { prompt: 'x' });
        expect(last('/v1beta/interactions').headers['x-goog-api-key']).toBe('key-GEMINI_API_KEY');
        await one('runway-gen45', { prompt: 'x' });
        const task = last('/v1/text_to_video');
        expect(task.headers['X-Runway-Version']).toBe('2024-11-06');
        expect(task.body).toMatchObject({ model: 'gen4.5', promptText: 'x', ratio: '1280:720', duration: 5 });
        await one('flux-2-pro-bfl', { prompt: 'x' });
        expect(last('/v1/flux-2-pro').headers['x-key']).toBe('key-BFL_API_KEY');
        await one('eleven-music', { prompt: 'x', duration: 12 });
        expect(last('/v1/music').headers['xi-api-key']).toBe('key-ELEVENLABS_API_KEY');
        expect(last('/v1/music').body).toEqual({ prompt: 'x', music_length_ms: 12000, model_id: 'music_v2_5' });
        // Result downloads carry no key.
        expect(sent.filter((c) => c.host.startsWith('delivery') || c.host.includes('cloudfront')).every((c) => !Object.keys(c.headers).length)).toBe(true);
    });

    test('files go as multipart where the provider wants it, with the model chosen by the path', async () => {
        await one('stability-inpaint', { prompt: 'a door', image: uploads.image, mask: uploads.mask });
        expect(last('/edit/inpaint').form).toMatchObject({ prompt: 'a door', image: `file:${png.length}`, mask: `file:${png.length + 1}` });
        await one('sd35-large', { prompt: 'x' });
        expect(last('/generate/sd3').form).toMatchObject({ model: 'sd3.5-large', prompt: 'x' });
        await one('gpt-transcribe', { audio: uploads.audio });
        expect(last('/v1/audio/transcriptions').form).toMatchObject({ model: 'gpt-transcribe', file: `file:${mp3.length}` });
    });

    test('the cost a provider reports is recorded', async () => {
        const cost = async (modelId, params) => {
            const job = await generate(modelId, params);
            await run();
            return (await db.query('SELECT provider_billed_usd_micros AS n FROM generation_jobs WHERE id = $1', [job.id])).rows[0].n;
        };
        expect(Number(await cost('gpt-image-flare', { prompt: 'x' }))).toBe(20 * 5 + 1000 * 30);
        expect(Number(await cost('runway-gen45', { prompt: 'x' }))).toBe(600000);
        expect(Number(await cost('flux-2-pro-bfl', { prompt: 'x' }))).toBe(30000);
    });
});

describe('when it goes wrong', () => {
    const failed = async (modelId, params) => {
        const before = await balance();
        const job = await generate(modelId, params);
        await run();
        const done = await view(job.id);
        expect(done.status).toBe('failed');
        expect(await balance()).toBe(before);
        return done;
    };

    test.each([
        ['gpt-image-flare', 'api.openai.com', () => json(400, { error: { code: 'moderation_blocked', message: 'no' } })],
        ['nano-banana', 'generativelanguage.googleapis.com', () => json(400, { error: { code: 'image_safety', message: 'no' } })],
        ['stable-image-core', 'api.stability.ai', () => json(403, { name: 'content_moderation', errors: ['flagged'] })],
        ['flux-2-pro-bfl', 'api.us1.bfl.ai', () => json(200, { status: 'Content Moderated', result: null })],
        ['runway-gen45', 'api.dev.runwayml.com', (c) => (c.method === 'GET' ? json(200, { status: 'FAILED', failureCode: 'SAFETY.INPUT.TEXT', failure: 'no' }) : null)],
    ])('%s: a safety block says so and refunds, without counting against the provider', async (modelId, host, handler) => {
        reply[host] = handler;
        expect((await failed(modelId, { prompt: 'x' })).error.code).toBe('CONTENT_BLOCKED');
        const { rows } = await db.query('SELECT SUM(consecutive_failures)::int AS n FROM providers');
        expect(rows[0].n).toBe(0);
    });

    test('a blurred picture from Stability counts as blocked', async () => {
        reply['api.stability.ai'] = () => json(200, { image: png.toString('base64'), finish_reason: 'CONTENT_FILTERED' });
        expect((await failed('stable-image-core', { prompt: 'x' })).error.code).toBe('CONTENT_BLOCKED');
    });

    test.each([
        ['gpt-image-flare', 'api.openai.com', () => json(429, { error: { code: 'credit_balance_exhausted', type: 'insufficient_quota', message: 'none left' } })],
        ['eleven-flash', 'api.elevenlabs.io', () => json(402, { detail: { code: 'insufficient_credits', message: 'none left' } })],
        ['stable-image-core', 'api.stability.ai', () => json(402, { name: 'payment_required', errors: ['no credits'] })],
    ])('%s: an empty account is reported as ours, and not retried', async (modelId, host, handler) => {
        reply[host] = handler;
        const done = await failed(modelId, { prompt: 'x' });
        expect(done.error.code).toBe('PROVIDER_ACCOUNT_BLOCKED');
        expect(done.error.message).not.toMatch(/none left|no credits/);
        expect(sent.filter((c) => c.host === host)).toHaveLength(1);
    });

    test('a dropped connection on a direct call is refunded and never sent again', async () => {
        reply['api.openai.com'] = () => { throw Object.assign(new Error('socket hang up'), { cause: { code: 'UND_ERR_SOCKET' } }); };
        expect((await failed('gpt-image-flare', { prompt: 'x' })).error.code).toBe('PROVIDER_UNREACHABLE');
        expect(sent.filter((c) => c.host === 'api.openai.com')).toHaveLength(1);
    });

    test('a worker that dies during a direct call: refunded later, not sent twice', async () => {
        const before = await balance();
        const job = await generate('gpt-image-flare', { prompt: 'x' });
        // What the dead worker left behind: marked as sent, lease run out, no reply.
        await db.query("UPDATE generation_jobs SET status = 'running', provider_request_id = 'direct:x', submitted_at = now(), locked_until = now() - interval '1 second', next_poll_at = now() WHERE id = $1", [job.id]);
        await processor.runOnce();
        await processor.idle();
        expect((await view(job.id)).error.code).toBe('RESULT_LOST');
        expect(await balance()).toBe(before);
        expect(sent.filter((c) => c.host === 'api.openai.com')).toHaveLength(0);
    });

    test('a long direct call does not hold up the worker loop, and cannot be cancelled midway', async () => {
        let release;
        reply['api.openai.com'] = () => new Promise((resolve) => { release = () => resolve(null); });
        const job = await generate('gpt-image-flare', { prompt: 'x' });
        await db.query("UPDATE generation_jobs SET next_poll_at = now() WHERE id = $1", [job.id]);
        await processor.runOnce();
        expect((await view(job.id)).status).toBe('running');
        await as(USER).post(`/v1/generations/${job.id}/cancel`, {}).expect(409);
        while (!release) await new Promise((r) => setTimeout(r, 10));
        release();
        await processor.idle();
        expect((await view(job.id)).status).toBe('succeeded');
    });

    test('BFL: the key is never sent to a polling address that is not theirs', async () => {
        reply['api.bfl.ai'] = () => json(200, { id: `x-${unique()}`, polling_url: 'https://evil.example/poll' });
        await failed('flux-2-pro-bfl', { prompt: 'x' });
        expect(sent.some((c) => c.host === 'evil.example')).toBe(false);
    });
});

describe('connecting a key', () => {
    test.each(['openai', 'google', 'runway', 'stability', 'bfl', 'elevenlabs'])('%s: saved in the console, checked at once, never shown', async (id) => {
        const admin = token('prov-admin', { businesses: { ai: 'admin' } });
        const res = await request(app).put(`/v1/admin/providers/${id}/credentials/api_key`).set('Authorization', admin).send({ value: `console-secret-${id}-1234` }).expect(200);
        expect(res.body.data.check.ok).toBe(true);
        const list = await as(admin).get('/v1/admin/providers').expect(200);
        expect(JSON.stringify(list.body)).not.toContain(`console-secret-${id}`);
        expect(list.body.data.find((p) => p.id === id)).toMatchObject({ configured: true });
    });

    test('a key alone offers customers nothing', async () => {
        await db.query("UPDATE providers SET allow_app = false WHERE id = 'openai'");
        providers.invalidate();
        await as(USER).post('/v1/generations', { modelId: 'gpt-image-flare', params: { prompt: 'x' } }).expect(503);
    });
});
