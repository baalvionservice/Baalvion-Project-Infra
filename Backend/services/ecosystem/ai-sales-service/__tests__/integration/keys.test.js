'use strict';
process.env.EXOTEL_ACCOUNT_SID = 'server-sid';
const request = require('supertest');
const { createAuthServer } = require('@baalvion/auth-node');
const { loopback } = require('../../testing/loopback');
const app = loopback(require('../../app'));
const { pool } = require('../../db');
const { migrate } = require('../../migrate');
const { createStandins } = require('../../testing/standins');
const settings = require('../../service/providerSettings');
const { readVoiceConfig } = require('../../config/voice');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId, roles) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        put: (url, body) => request(app).put(`/v1${url}`).set(header).send(body),
        post: (url) => request(app).post(`/v1${url}`).set(header),
    };
};
const boss = as('boss', ['platform_admin']);
const SECRET = 'xi-0123456789abcdef-LAST';

const field = (data, name) => data.groups.flatMap((g) => g.fields).find((f) => f.name === name);

beforeAll(async () => {
    process.env.AI_SALES_DATA_KEY ||= 'ab'.repeat(32);
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

test('only Baalvion staff may see or change keys', async () => {
    await as('owner', ['owner']).get('/platform/keys').expect(403);
    await as('owner', ['owner']).put('/platform/keys', { changes: { ELEVENLABS_API_KEY: SECRET } }).expect(403);
    await request(app).get('/v1/platform/keys').expect(401);
});

test('keeps a secret encrypted, in force, and never gives it back', async () => {
    const saved = await boss.put('/platform/keys', { changes: { ELEVENLABS_API_KEY: SECRET, ELEVENLABS_AGENT_ID: 'agent-1' } }).expect(200);
    expect(JSON.stringify(saved.body)).not.toContain(SECRET);
    expect(field(saved.body.data, 'ELEVENLABS_API_KEY')).toMatchObject({ from: 'panel', ends: 'LAST' });
    expect(field(saved.body.data, 'ELEVENLABS_AGENT_ID').value).toBe('agent-1');
    expect(readVoiceConfig().elevenlabs.apiKey).toBe(SECRET);
    const { rows } = await pool.query(`SELECT value FROM ${SCHEMA}.provider_settings`);
    expect(JSON.stringify(rows)).not.toContain(SECRET);
});

test('a panel value covers the server’s, and removing it brings the server’s back', async () => {
    expect(field((await boss.get('/platform/keys')).body.data, 'EXOTEL_ACCOUNT_SID')).toMatchObject({ from: 'server', value: 'server-sid' });
    await boss.put('/platform/keys', { changes: { EXOTEL_ACCOUNT_SID: 'panel-sid' } });
    expect(readVoiceConfig().exotel.accountSid).toBe('panel-sid');
    await boss.put('/platform/keys', { changes: { EXOTEL_ACCOUNT_SID: null } });
    expect(readVoiceConfig().exotel.accountSid).toBe('server-sid');
});

test('refuses what is unsafe or malformed, and saves none of that request', async () => {
    for (const changes of [{ VOICE_RELEASED: 'true' }, { ELEVENLABS_API_BASE: 'https://evil.example' }, { DB_PASSWORD: 'x'.repeat(20) }, { VOICE_PUBLIC_URL: 'http://plain.example' }, { VOICE_TEST_NUMBERS: '98700' }]) {
        await boss.put('/platform/keys', { changes }).expect(400);
    }
    await boss.put('/platform/keys', { changes: { EXOTEL_API_KEY: 'good-key-123456', EXOTEL_FLOW_URL: 'nonsense' } }).expect(400);
    expect(field((await boss.get('/platform/keys')).body.data, 'EXOTEL_API_KEY').from).toBe('none');
});

test('switches calling on only as far as the test numbers', async () => {
    const done = await boss.put('/platform/keys', { changes: { VOICE_CALLS_ENABLED: 'true', VOICE_TEST_NUMBERS: '+91 98000 00001' } }).expect(200);
    expect(done.body.data.calling).toMatchObject({ enabled: true, ready: false, released: false });
    expect(readVoiceConfig().testNumbers).toEqual(['+919800000001']);
});

test('tests a connection against a pretend provider', async () => {
    const pretend = await createStandins();
    process.env.ELEVENLABS_API_BASE = pretend.base;
    expect((await boss.post('/platform/keys/test/elevenlabs').expect(200)).body.data.ok).toBe(true);
    expect(await settings.test('exotel', async () => ({ ok: false, status: 401 }))).toEqual({ ok: false, message: 'Enter the account SID, API key and token first.' });
    await boss.put('/platform/keys', { changes: { EXOTEL_API_KEY: 'good-key-123456', EXOTEL_API_TOKEN: 'good-token-123456' } });
    expect(await settings.test('exotel', async () => ({ ok: false, status: 401 }))).toEqual({ ok: false, message: 'Exotel refused (401).' });
    await boss.post('/platform/keys/test/other').expect(404);
    await expect(settings.test('constructor')).rejects.toThrow('not found');
    await expect(settings.test('__proto__')).rejects.toThrow('not found');
    delete process.env.ELEVENLABS_API_BASE;
    await pretend.close();
});
