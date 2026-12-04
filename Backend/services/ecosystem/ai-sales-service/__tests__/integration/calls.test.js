'use strict';
const request = require('supertest');
const { loopback } = require('../../testing/loopback');
const { createAuthServer } = require('@baalvion/auth-node');
const app = loopback(require('../../app'));
const { pool, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');
const outreach = require('../../service/outreach');
const imports = require('../../service/imports');
const leads = require('../../service/leads');
const agents = require('../../service/agents');
const calls = require('../../service/calls');
const { approve } = require('../../testing/approve');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId, roles = ['owner']) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles })}` };
    return { get: (url) => request(app).get(`/v1${url}`).set(header) };
};

// Wednesday, inside default calling hours.
const noon = new Date('2026-12-09T12:00:00+05:30');
const later = (seconds) => new Date(noon.getTime() + seconds * 1000);

let ws;
let counter = 0;

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
});

beforeEach(async () => {
    counter += 1;
    const made = await workspaces.create('op', { name: `Records ${counter}`, ownerUserId: 'alice' });
    ws = await workspaces.membership(made.id, 'alice');
    await approve(ws);
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

async function claimed(channel = 'voice') {
    counter += 1;
    const csv = `name,phone,consent_voice,consent_sms,consent_date,consent_source\nLead,98765${String(10000 + counter)},yes,yes,2026-01-10,form`;
    const id = (await imports.run(ws, 'alice', { filename: `${counter}.csv`, csv })).rows[0].leadId;
    await outreach.enqueue(ws, 'alice', id, { channel }, noon);
    return { leadId: id, ...(await outreach.claim(ws, 'sam', { channel }, noon)) };
}

async function agent(template = 'sales', { publish = true } = {}) {
    counter += 1;
    const made = await agents.create(ws, 'alice', { template, name: `Agent ${counter}` });
    const saved = await agents.save(ws, 'alice', made.id, {
        revision: made.revision, name: made.name,
        config: { ...made.config, businessInfo: 'Invented.', afterHoursMessage: 'Closed.' },
    });
    return publish ? agents.publish(ws, 'alice', saved.id, { revision: saved.revision }) : saved;
}

const register = (attempt, made, now = noon) => calls.register(ws, 'sam', {
    attemptId: attempt.attemptId, agentId: made.id, provider: 'stand-in', providerCallId: `p-${attempt.attemptId}`,
}, now);
const event = (call, eventId, status, seconds, extra = {}) => calls.applyEvent(ws, call.id, { eventId, status, at: later(seconds), ...extra }, later(seconds));
const records = async () => (await as('alice').get(`/workspaces/${ws.id}/calls`)).body.data;

describe('hand-dialled calls', () => {
    test('a recorded result becomes a call record without an invented duration', async () => {
        const attempt = await claimed();
        await outreach.report(ws, 'sam', attempt.attemptId, { outcome: 'no_answer', note: 'Rang out' }, later(60));
        await outreach.report(ws, 'sam', attempt.attemptId, { outcome: 'no_answer' }, later(70));
        const list = await records();
        expect(list.total).toBe(1);
        expect(list.items[0]).toMatchObject({ source: 'manual', status: 'no_answer', note: 'Rang out', durationSeconds: null, agentId: null });
    });

    test('messages are not calls', async () => {
        const attempt = await claimed('sms');
        await outreach.report(ws, 'sam', attempt.attemptId, { outcome: 'reached' }, later(60));
        expect((await records()).total).toBe(0);
    });
});

describe('agent calls', () => {
    test('need a published agent whose kind of call is approved', async () => {
        const attempt = await claimed();
        await expect(register(attempt, await agent('sales', { publish: false }))).rejects.toMatchObject({ status: 409 });
        await expect(register(attempt, await agent('appointment'))).rejects.toMatchObject({ details: { blockers: ['use_case_not_approved'] } });
        await expect(register(attempt, await agent('receptionist'))).rejects.toMatchObject({ status: 409 });
        const call = await register(attempt, await agent());
        expect(call).toMatchObject({ status: 'queued', agentVersion: 1, source: 'provider' });
        await expect(register(attempt, await agent())).rejects.toMatchObject({ status: 409 });
    });

    test('follow provider reports once each and move the lead on', async () => {
        const attempt = await claimed();
        const call = await register(attempt, await agent());
        await event(call, 'e1', 'ringing', 2);
        await event(call, 'e2', 'in_progress', 8);
        await event(call, 'e3', 'completed', 68);
        await event(call, 'e3', 'completed', 90);
        const done = await event(call, 'e0', 'ringing', 1);
        expect(done).toMatchObject({ status: 'completed', durationSeconds: 60, outcome: 'reached' });
        expect(done.events.map((e) => [e.type, e.applied])).toEqual([['ringing', false], ['ringing', true], ['in_progress', true], ['completed', true]]);
        expect((await leads.get(ws.id, attempt.leadId)).stage).toBe('connected');
    });

    test('a long call keeps its claim', async () => {
        const attempt = await claimed();
        const call = await register(attempt, await agent());
        await event(call, 'e1', 'in_progress', 14 * 60);
        expect(await outreach.claim(ws, 'sam', { channel: 'voice' }, later(20 * 60))).toBeNull();
        const rows = await inWorkspace(ws.id, async (c) => (await c.query('SELECT status FROM outreach_tasks WHERE tenant_id = $1', [ws.id])).rows);
        expect(rows).toEqual([{ status: 'claimed' }]);
    });

    test('keep the transcript and summary, and no events can be rewritten', async () => {
        const call = await register(await claimed(), await agent());
        await event(call, 'e1', 'completed', 30, { durationSeconds: 25 });
        const full = await calls.applyEvent(ws, call.id, {
            eventId: 't1', at: later(40), transcript: [{ speaker: 'agent', text: 'Hello.' }], summary: 'Test summary.',
        });
        expect(full).toMatchObject({ summary: 'Test summary.', transcript: [{ speaker: 'agent', text: 'Hello.' }] });
        await expect(inWorkspace(ws.id, (c) => c.query('DELETE FROM call_events'))).rejects.toThrow();
    });
});

describe('who may read calls', () => {
    test('only members of the workspace', async () => {
        const attempt = await claimed();
        await outreach.report(ws, 'sam', attempt.attemptId, { outcome: 'busy' }, later(60));
        const id = (await records()).items[0].id;
        expect((await as('mallory').get(`/workspaces/${ws.id}/calls/${id}`)).status).toBe(404);
        const other = await workspaces.create('op', { name: `Elsewhere ${counter}`, ownerUserId: 'mallory' });
        expect((await as('mallory').get(`/workspaces/${other.id}/calls/${id}`)).status).toBe(404);
        expect((await as('mallory').get(`/workspaces/${other.id}/calls`)).body.data.total).toBe(0);
    });
});
