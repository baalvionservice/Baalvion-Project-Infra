'use strict';
// Writing tasks and the content check, against stand-ins that answer in the documented shapes.
// No provider has been called.
const crypto = require('node:crypto');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.JWT_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' });
process.env.RATE_LIMIT_GENERATE_PER_MIN = '1000';
process.env.RATE_LIMIT_IP_PER_MIN = '10000';
process.env.ANTHROPIC_API_KEY = 'key-anthropic';
process.env.OPENAI_API_KEY = 'key-openai';
process.env.GEMINI_API_KEY = 'key-google';

const request = require('supertest');
const { db, resetSchema, openForCustomers, store, providers } = require('./helpers');
const app = require('../index');
const processor = require('../service/processor');
const wallet = require('../service/wallet');
const settings = require('../service/settings');
const copy = require('../service/copy');

function token(sub) {
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const head = enc({ alg: 'RS256', typ: 'JWT' });
    const body = enc({ sub, iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 900, jti: crypto.randomUUID(), sid: 's', org_id: 'o', email_verified: true, roles: [], permissions: [] });
    return `Bearer ${head}.${body}.${crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'request-id': 'req_test' } });
const sent = [];
let reply = {};
const OPTIONS = '{"options":["First line","Second line","Third line"]}';

async function stub(url, init) {
    const headers = Object.fromEntries(new Headers(init.headers || {}).entries());
    const call = { host: url.hostname, path: url.pathname, headers, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined };
    sent.push(call);
    if (reply[url.hostname]) { const r = await reply[url.hostname](call); if (r) return r; }
    if (url.hostname === 'api.anthropic.com') {
        if (url.pathname.startsWith('/v1/models')) return json(200, { id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5', type: 'model' });
        return json(200, { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: OPTIONS }], usage: { input_tokens: 200, output_tokens: 100 } });
    }
    if (url.hostname === 'api.openai.com') {
        if (url.pathname === '/v1/moderations') {
            const flagged = JSON.stringify(call.body.input).includes('forbidden-thing');
            return json(200, { id: 'modr', results: [{ flagged, categories: { sexual: flagged, violence: false } }] });
        }
        return json(200, { status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: OPTIONS }] }], usage: { input_tokens: 300, output_tokens: 50 } });
    }
    if (url.hostname === 'generativelanguage.googleapis.com') {
        return json(200, { status: 'completed', steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: OPTIONS }] }], usage: { total_input_tokens: 300, total_output_tokens: 50, total_thought_tokens: 20 } });
    }
    return json(404, {});
}

const realFetch = global.fetch;
const HOSTS = ['api.anthropic.com', 'api.openai.com', 'generativelanguage.googleapis.com'];
let auth;
let userId;
let ws;
const call = (method, path) => request(app)[method](`/v1${path}`).set('Authorization', auth);

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
    await db.query("UPDATE models SET enabled = true WHERE task = 'text_generation'");
    store.invalidate();
    providers.invalidate();
    global.fetch = async (input, init = {}) => {
        const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
        return HOSTS.includes(url.hostname) ? stub(url, init) : realFetch(input, init);
    };
    auth = token('writer-1');
    const me = await call('get', '/me').expect(200);
    userId = me.body.data.userId;
    await db.tx((c) => wallet.grant(c, { userId, credits: 5000, source: 'promotional', originRef: 'test:text', reason: 'test' }));
    const spaces = await call('get', '/workspaces').expect(200);
    ws = spaces.body.data.find((w) => w.kind === 'personal').id;
});

afterAll(async () => {
    global.fetch = realFetch;
    await db.pool.end();
});

beforeEach(() => { sent.length = 0; reply = {}; });

async function finish(id) {
    await processor.runOnce();
    await processor.idle();
    const r = await call('get', `/workspaces/${ws}/copy/${id}`).expect(200);
    return r.body.data;
}

const write = async (body) => (await call('post', `/workspaces/${ws}/copy`).send(body).expect(202)).body.data;

test.each([
    ['claude-opus-5.5', 'api.anthropic.com'],
    ['gpt-sol', 'api.openai.com'],
    ['gpt-luna', 'api.openai.com'],
    ['gemini-flash', 'generativelanguage.googleapis.com'],
    ['gemini-flash-lite', 'generativelanguage.googleapis.com'],
])('%s writes captions and charges no more than it quoted', async (model, host) => {
    const before = (await wallet.summary(db, userId)).available;
    const job = await write({ action: 'caption', brief: 'A new coffee blend', model });
    const done = await finish(job.id);
    expect(done.status).toBe('succeeded');
    expect(done.options.map((o) => o.text)).toEqual(['First line', 'Second line', 'Third line']);
    expect(done.structured).toBe(true);
    expect(done.credits).toBeLessThanOrEqual(job.credits);
    expect(before - (await wallet.summary(db, userId)).available).toBe(done.credits);
    expect(sent.filter((s) => s.host === host)).toHaveLength(1);
});

test('the Claude request has a refusal fallback, low effort, a bounded reply and no sampling settings', async () => {
    await finish((await write({ action: 'title', brief: 'A launch', model: 'claude-opus-5.5' })).id);
    const { body, headers } = sent.find((s) => s.host === 'api.anthropic.com');
    // The SDK decides how the key travels.
    expect(headers.authorization).toBe('Bearer key-anthropic');
    expect(headers['anthropic-beta']).toContain('server-side-fallback-2026-07-01');
    expect(body).toMatchObject({ model: 'claude-opus-5-5', max_tokens: 8000, fallbacks: 'default', output_config: { effort: 'low' } });
    expect(body.temperature).toBeUndefined();
    expect(body.system).toContain('never invent');
});

test('a declined request is refunded', async () => {
    reply['api.anthropic.com'] = () => json(200, { id: 'msg_2', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'general_harms' }, content: [], usage: { input_tokens: 10, output_tokens: 0 } });
    const before = (await wallet.summary(db, userId)).available;
    const done = await finish((await write({ action: 'caption', brief: 'x y z', model: 'claude-opus-5.5' })).id);
    expect(done.status).toBe('failed');
    expect((await wallet.summary(db, userId)).available).toBe(before);
});

test('an unusable reply is still shown as written', () => {
    expect(copy.parse('Here you go: great coffee')).toEqual({ options: [{ text: 'Here you go: great coffee' }], structured: false });
    expect(copy.parse('```json\n{"options":[{"platform":"x","text":"hi"}]}\n```').options).toEqual([{ text: 'hi', platform: 'x' }]);
});

test('brand voice, platform limits and the language reach the model', async () => {
    const brand = (await call('post', `/workspaces/${ws}/brands`).send({ name: 'Hill Roast', voice: 'warm and plain', language: 'Hindi', preferences: { avoid: 'the word premium' }, defaultHashtags: ['coffee'] }).expect(201)).body.data;
    await finish((await write({ action: 'adapt', text: 'Our new blend is here', platforms: ['x', 'instagram'], brandId: brand.id, model: 'gpt-sol' })).id);
    const input = sent.find((s) => s.host === 'api.openai.com').body.input;
    for (const part of ['Hill Roast', 'warm and plain', 'Hindi', 'the word premium', '#coffee', 'at most 280 characters', 'at most 2200 characters']) expect(input).toContain(part);
});

test('bad requests are refused before anything is charged', async () => {
    for (const body of [{ action: 'translate', text: 'hi' }, { action: 'adapt', text: 'hi' }, { action: 'caption' }, { action: 'adapt', text: 'hi', platforms: ['myspace'] }, { action: 'nothing', brief: 'x' }]) {
        await call('post', `/workspaces/${ws}/copy`).send(body).expect(400);
    }
    expect(sent).toHaveLength(0);
});

test('an estimate says what it would cost without creating anything', async () => {
    const n = async () => (await db.query('SELECT COUNT(*)::int AS n FROM generation_jobs')).rows[0].n;
    const before = await n();
    const r = await call('post', `/workspaces/${ws}/copy/estimate`).send({ action: 'caption', brief: 'coffee', mode: 'lowest_cost' }).expect(200);
    expect(r.body.data.canGenerate).toBe(true);
    expect(r.body.data.credits).toBeGreaterThan(0);
    expect(r.body.data.model.name).toBeTruthy();
    expect(await n()).toBe(before);
});

test('with no writing model switched on it says so, without calling it the person\'s mistake', async () => {
    await db.query("UPDATE models SET enabled = false WHERE task = 'text_generation'");
    store.invalidate();
    const r = await call('post', `/workspaces/${ws}/copy/estimate`).send({ action: 'caption', brief: 'coffee' }).expect(200);
    expect(r.body.data).toMatchObject({ canGenerate: false, credits: null });
    const s = await call('post', `/workspaces/${ws}/copy`).send({ action: 'caption', brief: 'coffee' }).expect(503);
    expect(s.body.error.code).toBe('NO_MODEL_AVAILABLE');
    await db.query("UPDATE models SET enabled = true WHERE task = 'text_generation'");
    store.invalidate();
});

test('another customer cannot read the result', async () => {
    const job = await write({ action: 'caption', brief: 'secret plan', model: 'gpt-sol' });
    await request(app).get(`/v1/workspaces/${ws}/copy/${job.id}`).set('Authorization', token('stranger')).expect(404);
    await finish(job.id);
});

test('earlier prompts are the ones the person typed, newest first, without repeats', async () => {
    await db.query("UPDATE generation_jobs SET status = 'failed' WHERE status = 'queued'");
    for (const prompt of ['typed one', 'typed two', 'typed one']) {
        await call('post', '/generations').send({ modelId: 'gpt-luna', params: { prompt }, idempotencyKey: crypto.randomUUID() }).expect(202);
        await processor.runOnce();
        await processor.idle();
    }
    const list = (await call('get', '/prompts').expect(200)).body.data.map((p) => p.prompt);
    expect(list.slice(0, 2)).toEqual(['typed one', 'typed two']);
    // Prompts the writing tools composed are not something anyone typed.
    expect(list.some((p) => p.includes('Reply as'))).toBe(false);
    const other = await request(app).get('/v1/prompts').set('Authorization', token('stranger')).expect(200);
    expect(other.body.data).toEqual([]);
});

describe('content check', () => {
    afterAll(async () => {
        await db.query("DELETE FROM settings WHERE key = 'content_classifier'");
        settings.invalidate();
    });

    test('off by default: nothing is sent to the checker', async () => {
        await finish((await write({ action: 'caption', brief: 'forbidden-thing', model: 'claude-opus-5.5' })).id);
        expect(sent.some((s) => s.path === '/v1/moderations')).toBe(false);
    });

    test('on: refused text creates no job, clean text passes', async () => {
        await db.tx((c) => settings.set(c, 'content_classifier', 'openai', userId));
        const r = await call('post', `/workspaces/${ws}/copy`).send({ action: 'caption', brief: 'a forbidden-thing' }).expect(400);
        expect(r.body.error.code).toBe('CONTENT_NOT_ALLOWED');
        await call('post', `/workspaces/${ws}/posts`).send({ title: 'forbidden-thing' }).expect(400);
        const done = await finish((await write({ action: 'caption', brief: 'coffee', model: 'gpt-sol' })).id);
        expect(done.status).toBe('succeeded');
        expect(sent.filter((s) => s.path === '/v1/moderations').length).toBeGreaterThan(1);
    });

    test('on and unreachable: refused rather than let through', async () => {
        reply['api.openai.com'] = (c) => (c.path === '/v1/moderations' ? json(500, { error: { message: 'down' } }) : null);
        const r = await call('post', `/workspaces/${ws}/posts`).send({ title: 'hello' }).expect(503);
        expect(r.body.error.code).toBe('CHECK_UNAVAILABLE');
    });

    test('on and the checker answers with nothing usable: refused, never let through', async () => {
        for (const body of [{ results: [] }, {}, { results: [null] }]) {
            reply['api.openai.com'] = (c) => (c.path === '/v1/moderations' ? json(200, body) : null);
            const r = await call('post', `/workspaces/${ws}/posts`).send({ title: 'hello' }).expect(503);
            expect(r.body.error.code).toBe('CHECK_UNAVAILABLE');
        }
        reply['api.openai.com'] = () => { throw new Error('network down'); };
        const r = await call('post', `/workspaces/${ws}/posts`).send({ title: 'hello' }).expect(503);
        expect(r.body.error.code).toBe('CHECK_UNAVAILABLE');
        reply['api.openai.com'] = undefined;
    });

    test('on: a reply that breaks the rules is not delivered and is refunded', async () => {
        reply['api.anthropic.com'] = () => json(200, { id: 'msg_3', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: 'forbidden-thing' }], usage: { input_tokens: 10, output_tokens: 5 } });
        const before = (await wallet.summary(db, userId)).available;
        const done = await finish((await write({ action: 'caption', brief: 'coffee', model: 'claude-opus-5.5' })).id);
        expect(done.status).toBe('failed');
        expect((await wallet.summary(db, userId)).available).toBe(before);
    });
});
