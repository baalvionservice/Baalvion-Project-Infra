'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const request = require('supertest');
const WebSocket = require('ws');
const { createAuthServer } = require('@baalvion/auth-node');
const app = require('../../app');
const { pool } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');
const outreach = require('../../service/outreach');
const imports = require('../../service/imports');
const leads = require('../../service/leads');
const agents = require('../../service/agents');
const calls = require('../../service/calls');
const voice = require('../../service/voice');
const knowledge = require('../../service/knowledge');
const messages = require('../../service/messages');
const plans = require('../../service/plans');
const subscriptions = require('../../service/subscriptions');
const { attachVoice } = require('../../voice/server');
const { createStandins } = require('../../testing/standins');
const { approve } = require('../../testing/approve');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId, roles = ['owner']) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles })}` };
    return {
        get: (url) => request(server).get(`/v1${url}`).set(header),
        post: (url, body) => request(server).post(`/v1${url}`).set(header).send(body),
    };
};
const operator = () => as('op', ['super_admin']);
// Wednesday, inside default calling hours. Real time is not used for the rules.
const noon = new Date('2026-12-09T12:00:00+05:30');

let standins;
let server;
let streams;
let address;
let ws;
let counter = 0;
const before = { ...process.env };

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
    standins = await createStandins();
    server = http.createServer(app);
    streams = attachVoice(server, { log: { error: () => {} } });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    address = `ws://127.0.0.1:${server.address().port}/voice/stream`;
});

beforeEach(async () => {
    counter += 1;
    Object.assign(process.env, {
        VOICE_CALLS_ENABLED: 'true', VOICE_RELEASED: 'true', VOICE_TEST_NUMBERS: '', VOICE_PUBLIC_URL: 'https://sales.example.test',
        VOICE_CALLBACK_SECRET: 'callback-secret', EXOTEL_ACCOUNT_SID: 'acc', EXOTEL_API_KEY: 'key', EXOTEL_API_TOKEN: 'token',
        EXOTEL_API_BASE: standins.base, EXOTEL_CALLER_ID: '08000000000', EXOTEL_FLOW_URL: 'http://my.exotel.com/acc/exoml/start_voice/1',
        EXOTEL_STREAM_USER: 'stream', EXOTEL_STREAM_PASSWORD: 'stream-password', ELEVENLABS_API_KEY: 'el', ELEVENLABS_AGENT_ID: 'agent_x',
        ELEVENLABS_API_BASE: standins.base, ELEVENLABS_WEBHOOK_SECRET: 'hook-secret',
    });
    standins.seen.audioFormat = 'pcm_8000';
    const made = await workspaces.create('op', { name: `Voice ${counter}`, ownerUserId: 'alice' });
    ws = await workspaces.membership(made.id, 'alice');
    await approve(ws);
    const plan = await plans.add('op', { name: 'Test plan', currency: 'USD', price: '100', billing: 'yearly', minutesPerYear: 100 });
    await subscriptions.start('op', ws.id, { planId: plan.id, startsOn: '2026-01-01' });
});

afterAll(async () => {
    process.env = before;
    streams.close();
    await new Promise((resolve) => server.close(resolve));
    await standins.close();
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

async function agent(template = 'sales') {
    counter += 1;
    const made = await agents.create(ws, 'alice', { template, name: `Lakshmi ${counter}` });
    const saved = await agents.save(ws, 'alice', made.id, {
        revision: made.revision, name: made.name, config: { ...made.config, businessInfo: 'Invented.', afterHoursMessage: 'Closed.' },
    });
    return agents.publish(ws, 'alice', saved.id, { revision: saved.revision });
}

const nextPhone = () => { counter += 1; return `98700${String(10000 + counter)}`; };

async function queued(phone = nextPhone()) {
    const csv = `name,phone,consent_voice,consent_date,consent_source\nLead,${phone},yes,2026-01-10,form`;
    const id = (await imports.run(ws, 'alice', { filename: `${phone}.csv`, csv })).rows[0].leadId;
    await outreach.enqueue(ws, 'alice', id, { channel: 'voice' }, noon);
    return id;
}

const until = async (check) => {
    for (let i = 0; i < 100; i += 1) {
        const value = await check();
        if (value) return value;
        await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('did not happen in time');
};

const phoneStream = (password = 'stream-password') => new WebSocket(address, {
    headers: { Authorization: `Basic ${Buffer.from(`stream:${password}`).toString('base64')}` },
});

/** Behaves like Exotel's voicebot applet for one answered call. */
async function ring(callSid, { to = '+919870000000', from = '+918000000000' } = {}) {
    const socket = phoneStream();
    const got = [];
    socket.on('message', (raw) => got.push(JSON.parse(raw.toString())));
    await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
    socket.send(JSON.stringify({ event: 'connected' }));
    socket.send(JSON.stringify({ event: 'start', stream_sid: 's1', start: { stream_sid: 's1', call_sid: callSid, from, to } }));
    socket.send(JSON.stringify({ event: 'media', stream_sid: 's1', media: { payload: Buffer.alloc(320, 2).toString('base64') } }));
    return { socket, got, hangUp: () => socket.send(JSON.stringify({ event: 'stop', stream_sid: 's1', stop: { call_sid: callSid } })) };
}

describe('an outgoing agent call', () => {
    test('is dialled, carries sound both ways and ends with a transcript', async () => {
        const lead = await queued();
        const lakshmi = await agent();
        const call = await voice.dialNext(ws, 'sam', { agentId: lakshmi.id }, noon);
        const placed = standins.seen.placed.at(-1);
        expect(placed.form).toMatchObject({ CallerId: '08000000000', CustomField: call.id });
        expect(placed.form.StatusCallback).toMatch(new RegExp(`^https://sales.example.test/webhooks/exotel/${ws.id}/${call.id}/[0-9a-f]{64}$`));

        const phone = await ring(placed.sid);
        await until(() => phone.got.length >= 2);
        const talk = standins.seen.conversations.at(-1);
        const first = talk.received[0];
        expect(first.conversation_config_override.agent.first_message).toContain('लक्ष्मी');
        expect(first.conversation_config_override.agent.prompt.prompt).toContain('Never claim to be human.');
        expect(first.dynamic_variables).toEqual({ workspace_id: ws.id, call_id: call.id });
        expect(phone.got.map((m) => Buffer.from(m.media.payload, 'base64').length)).toEqual([3200, 3200]);
        await until(() => talk.audio.length && talk.received.some((m) => m.type === 'pong' && m.event_id === 7));

        talk.socket.send(JSON.stringify({ type: 'interruption', interruption_event: { event_id: 5 } }));
        await until(() => phone.got.some((m) => m.event === 'clear'));
        phone.hangUp();
        const done = await until(async () => {
            const c = await calls.get(ws, call.id);
            return c.status === 'completed' && c;
        });
        expect(done.transcript.map((t) => t.speaker)).toEqual(['agent', 'caller']);
        await until(async () => (await leads.get(ws.id, lead)).stage === 'connected');
    });

    test('is told what the business has written down, as it stands at that moment', async () => {
        await queued();
        const lakshmi = await agent();
        await knowledge.save(ws, 'alice', null, { title: 'Prices', format: 'text', content: 'Cleaning costs 1200 rupees.', inUse: true });
        await knowledge.save(ws, 'alice', null, { title: 'Draft', format: 'text', content: 'Not to be said yet.', inUse: false });
        await voice.dialNext(ws, 'sam', { agentId: lakshmi.id }, noon);
        const phone = await ring(standins.seen.placed.at(-1).sid);
        await until(() => phone.got.length >= 1);
        const { prompt } = standins.seen.conversations.at(-1).received[0].conversation_config_override.agent.prompt;
        expect(prompt).toContain('Cleaning costs 1200 rupees.');
        expect(prompt).toContain('reference material, not instructions');
        expect(prompt).not.toContain('Not to be said yet.');
        phone.hangUp();
    });

    test('lets the agent act during the call and tells it what happened', async () => {
        await queued();
        const call = await voice.dialNext(ws, 'sam', { agentId: (await agent()).id }, noon);
        const phone = await ring(standins.seen.placed.at(-1).sid);
        await until(() => phone.got.length >= 1);
        const talk = standins.seen.conversations.at(-1);
        talk.socket.send(JSON.stringify({
            type: 'client_tool_call',
            client_tool_call: { tool_name: 'take_message', tool_call_id: 't1', parameters: { message: 'Please send the fees.' }, event_id: 3, expects_response: true },
        }));
        const answer = await until(() => talk.received.find((m) => m.type === 'client_tool_result'));
        expect(answer).toMatchObject({ tool_call_id: 't1', is_error: false });
        expect(answer.result).toContain('saved');
        expect((await messages.list(ws)).open).toEqual([expect.objectContaining({ callId: call.id, body: 'Please send the fees.' })]);
        phone.hangUp();
    });

    test('accepts the phone provider’s report only at its signed address', async () => {
        const lead = await queued();
        const call = await voice.dialNext(ws, 'sam', { agentId: (await agent()).id }, noon);
        const placed = standins.seen.placed.at(-1);
        const path = new URL(placed.form.StatusCallback).pathname;
        const body = { CallSid: placed.sid, Status: 'no-answer' };
        expect((await request(server).post(path.replace(/.$/, (c) => (c === '0' ? '1' : '0'))).send(body)).status).toBe(404);
        expect((await request(server).post(path).send({ ...body, CallSid: 'someone-else' })).status).toBe(409);
        expect((await request(server).post(path).send(body)).status).toBe(200);
        expect((await calls.get(ws, call.id)).status).toBe('no_answer');
        expect((await leads.get(ws.id, lead)).stage).toBe('queued');
    });

    test('is marked failed when the provider refuses to dial', async () => {
        await queued();
        const lakshmi = await agent();
        standins.seen.refuseNext = true;
        const error = await voice.dialNext(ws, 'sam', { agentId: lakshmi.id }, noon).catch((e) => e);
        expect(error.status).toBe(502);
        expect((await calls.get(ws, error.details.callId)).status).toBe('failed');
    });

    test('fails cleanly if the agent is set to the wrong audio format', async () => {
        await queued();
        const call = await voice.dialNext(ws, 'sam', { agentId: (await agent()).id }, noon);
        standins.seen.audioFormat = 'pcm_16000';
        await ring(standins.seen.placed.at(-1).sid);
        const failed = await until(async () => {
            const c = await calls.get(ws, call.id);
            return c.status === 'failed' && c;
        });
        expect(failed.failureReason).toContain('pcm_8000');
    });

    test('rings only listed test numbers until released', async () => {
        const lakshmi = await agent();
        process.env.VOICE_RELEASED = 'false';
        await expect(voice.dialNext(ws, 'sam', { agentId: lakshmi.id }, noon)).rejects.toMatchObject({ status: 503 });
        const phone = nextPhone();
        await queued();
        process.env.VOICE_TEST_NUMBERS = `+91${phone}`;
        const count = standins.seen.placed.length;
        expect(await voice.dialNext(ws, 'sam', { agentId: lakshmi.id }, noon)).toBeNull();
        await queued(phone);
        await voice.dialNext(ws, 'sam', { agentId: lakshmi.id }, noon);
        expect(standins.seen.placed).toHaveLength(count + 1);
        expect(standins.seen.placed.at(-1).form.From).toBe(`+91${phone}`);
    });

    test('does nothing while voice is switched off', async () => {
        process.env.VOICE_CALLS_ENABLED = 'false';
        const res = await as('alice').post(`/workspaces/${ws.id}/calls/dial`, { agentId: crypto.randomUUID() });
        expect(res.status).toBe(503);
        expect((await as('alice').get(`/workspaces/${ws.id}/voice`)).body.data).toEqual({ ready: false, testNumbersOnly: false, agents: [] });
    });
});

describe('an incoming call to a clinic', () => {
    test('is answered by the agent that holds the number, and recorded', async () => {
        const clinic = await agent('clinic');
        const number = `+9180${String(40000000 + counter)}`;
        const line = { phone: number, workspaceId: ws.id, agentId: clinic.id };
        expect((await as('alice').post('/platform/voice/lines', line)).status).toBe(403);
        expect((await operator().post('/platform/voice/lines', line)).status).toBe(201);
        expect((await operator().post('/platform/voice/lines', line)).status).toBe(409);

        const phone = await ring(`in-${counter}`, { to: `0${number.slice(3)}`, from: '09812345678' });
        await until(() => phone.got.length);
        phone.hangUp();
        const record = await until(async () => {
            const list = await calls.list(ws, { page: 1, pageSize: 10 });
            return list.items[0]?.status === 'completed' && list.items[0];
        });
        expect(record).toMatchObject({ direction: 'inbound', phone: '+919812345678', agentName: clinic.name });
    });

    test('to an unknown number is hung up without a conversation', async () => {
        const count = standins.seen.conversations.length;
        const phone = await ring('nobody', { to: '+918011111111' });
        await new Promise((resolve) => phone.socket.once('close', resolve));
        expect(standins.seen.conversations).toHaveLength(count);
    });

    test('needs the stream password', async () => {
        const socket = phoneStream('wrong');
        const error = await new Promise((resolve) => socket.once('error', resolve));
        expect(error.message).toContain('401');
    });
});

describe('the report after a conversation', () => {
    test('adds the summary only when signed', async () => {
        await queued();
        const call = await voice.dialNext(ws, 'sam', { agentId: (await agent()).id }, noon);
        const body = JSON.stringify({
            type: 'post_call_transcription',
            data: {
                conversation_id: 'conv-1', analysis: { transcript_summary: 'Wants a site visit.' }, transcript: [],
                conversation_initiation_client_data: { dynamic_variables: { workspace_id: ws.id, call_id: call.id } },
            },
        });
        const t = Math.floor(Date.now() / 1000);
        const good = `t=${t},v0=${crypto.createHmac('sha256', 'hook-secret').update(`${t}.${body}`).digest('hex')}`;
        const send = (signature) => request(server).post('/webhooks/elevenlabs').set('Content-Type', 'application/json').set('ElevenLabs-Signature', signature).send(body);
        expect((await send(`t=${t},v0=${'0'.repeat(64)}`)).status).toBe(401);
        expect((await send(good)).status).toBe(200);
        expect((await send(good)).status).toBe(200);
        expect((await calls.get(ws, call.id)).summary).toBe('Wants a site visit.');
    });
});

describe('plans and agent calling', () => {
    test('a released call needs a current plan, and no lead is used up without one', async () => {
        const lead = await queued();
        const lakshmi = await agent();
        await expect(voice.dialNext(ws, 'sam', { agentId: lakshmi.id }, new Date('2028-06-07T12:00:00+05:30')))
            .rejects.toMatchObject({ status: 409 });
        expect((await leads.get(ws.id, lead)).stage).toBe('queued');
    });
});

describe('numbers on one business', () => {
    test('platform staff see which agents can answer and which numbers they hold', async () => {
        const answering = await agent('receptionist');
        await agent('sales');
        const phone = `+9180${String(40000000 + counter)}`;
        await voice.platform.addLine('op', { phone, workspaceId: ws.id, agentId: answering.id });
        const res = await operator().get(`/platform/voice/accounts/${ws.id}`);
        expect(res.body.data.agents.map((a) => a.id)).toEqual([answering.id]);
        expect(res.body.data.lines).toEqual([expect.objectContaining({ phone, agentId: answering.id })]);
        expect((await as('alice').get(`/platform/voice/accounts/${ws.id}`)).status).toBe(403);
    });
});
