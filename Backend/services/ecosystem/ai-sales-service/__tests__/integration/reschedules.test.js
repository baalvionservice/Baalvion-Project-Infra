'use strict';
const request = require('supertest');
const { createAuthServer } = require('@baalvion/auth-node');
const { loopback } = require('../../testing/loopback');
const app = loopback(require('../../app'));
const { pool, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const { createStandins } = require('../../testing/standins');
const { approve } = require('../../testing/approve');
const workspaces = require('../../service/workspaces');
const agents = require('../../service/agents');
const calls = require('../../service/calls');
const voice = require('../../service/voice');
const appointments = require('../../service/appointments');
const reschedules = require('../../service/reschedules');
const suppressions = require('../../service/suppressions');
const plans = require('../../service/plans');
const subscriptions = require('../../service/subscriptions');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles: ['owner'] })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        post: (url, body) => request(app).post(`/v1${url}`).set(header).send(body),
    };
};

// Wednesday and Thursday, inside and outside calling hours in India.
const noon = new Date('2026-12-09T12:00:00+05:30');
const night = new Date('2026-12-09T23:00:00+05:30');
const later = (minutes, from = noon) => new Date(from.getTime() + minutes * 60_000);
const THURSDAY = '2026-12-10';
const quiet = { error: () => {} };

const before = { ...process.env };
let standins;
let ws;
let agent;
let doctor;
let counter = 0;

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
    standins = await createStandins();
});

beforeEach(async () => {
    // Earlier tests' requests must not be dialled by this one.
    if (ws) await inWorkspace(ws.id, (c) => c.query(`UPDATE reschedules SET status = 'stopped' WHERE tenant_id = $1 AND status IN ('waiting','calling')`, [ws.id]));
    Object.assign(process.env, {
        VOICE_CALLS_ENABLED: 'true', VOICE_RELEASED: 'true', VOICE_TEST_NUMBERS: '', VOICE_PUBLIC_URL: 'https://sales.example.test',
        VOICE_CALLBACK_SECRET: 'callback-secret', EXOTEL_ACCOUNT_SID: 'acc', EXOTEL_API_KEY: 'key', EXOTEL_API_TOKEN: 'token',
        EXOTEL_API_BASE: standins.base, EXOTEL_CALLER_ID: '08000000000', EXOTEL_FLOW_URL: 'http://my.exotel.com/acc/exoml/start_voice/1',
        EXOTEL_STREAM_USER: 'stream', EXOTEL_STREAM_PASSWORD: 'stream-password', ELEVENLABS_API_KEY: 'el', ELEVENLABS_AGENT_ID: 'agent_x',
        ELEVENLABS_API_BASE: standins.base, ELEVENLABS_WEBHOOK_SECRET: 'hook-secret',
    });
    counter += 1;
    const made = await workspaces.create('op', { name: `Clinic ${counter}`, ownerUserId: 'drrao' });
    ws = await workspaces.membership(made.id, 'drrao');
    await approve(ws, { actor: 'drrao', useCase: 'service' });
    const plan = await plans.add('op', { name: 'Test plan', currency: 'USD', price: '100', billing: 'yearly', minutesPerYear: 100 });
    await subscriptions.start('op', ws.id, { planId: plan.id, startsOn: '2026-01-01' });
    const draft = await agents.create(ws, 'drrao', { template: 'clinic', name: 'Lakshmi' });
    const saved = await agents.save(ws, 'drrao', draft.id, {
        revision: draft.revision, name: draft.name,
        config: { ...draft.config, direction: 'both', businessInfo: 'Invented.', afterHoursMessage: 'Closed.' },
    });
    agent = await agents.publish(ws, 'drrao', saved.id, { revision: saved.revision });
    doctor = await appointments.calendars.save(ws, 'drrao', null, {
        name: 'Dr Rao', slotMinutes: 30, agentBooks: true, hours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: 600, end: 780 })),
    });
});

afterAll(async () => {
    process.env = before;
    await standins.close();
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

const phone = () => { counter += 1; return `+91987${String(1000000 + counter)}`; };
const book = (extra = {}, time = '10:00') => appointments.book(ws, 'drrao', {
    calendarId: doctor.id, startsAt: `${THURSDAY}T${time}:00+05:30`, name: 'Asha Test', phone: phone(), mayCall: true, ...extra,
}, noon);
const closeThursday = () => appointments.addDayOff(ws, 'drrao', doctor.id, { day: THURSDAY, reason: 'Family matter' }, noon);
const ask = (extra = {}, now = noon) => reschedules.request(ws, 'drrao', { agentId: agent.id, ...extra }, now);
const person = async (id, now = noon) => (await reschedules.overview(ws, now)).people.find((p) => p.id === id);
const placedTo = (number) => standins.seen.placed.filter((p) => p.form.From === number);
const finish = (callId, status, at) => calls.applyEvent(ws, callId, { eventId: `end-${status}`, status, at }, at);

describe('ringing people whose time has to change', () => {
    test('rings once, briefs the assistant without the private reason, and settles when moved', async () => {
        const asha = await book();
        await closeThursday();
        expect((await ask()).queued).toEqual([asha.id]);
        expect((await ask()).queued).toEqual([]);

        await reschedules.tick(noon, quiet);
        await reschedules.tick(later(1), quiet);
        expect(placedTo(asha.phone)).toHaveLength(1);
        const { request: running } = await person(asha.id);
        expect(running).toMatchObject({ status: 'calling', attempts: 1 });

        const stream = await voice.openStream({ call_sid: placedTo(asha.phone)[0].sid }, () => later(1));
        expect(stream.context.greeting).toContain('Asha Test');
        expect(stream.context.brief).toContain(asha.id);
        expect(stream.context.brief).toContain('say nothing about the appointment');
        expect(stream.context.brief).not.toContain('Family matter');

        await stream.answered();
        const moved = await stream.act({ id: 'm1', name: 'move_appointment', parameters: { appointment_id: asha.id, date: '2026-12-11', time: '10:30' } });
        expect(moved.isError).toBe(false);
        await stream.finished({ transcript: [] });
        await reschedules.tick(later(2), quiet);
        const { rows: [row] } = await inWorkspace(ws.id, (c) => c.query('SELECT status, note FROM reschedules WHERE appointment_id = $1', [asha.id]));
        expect(row).toEqual({ status: 'settled', note: 'The appointment has a new time.' });
    });

    test('tries again when nobody answers, then hands over to a person', async () => {
        const asha = await book();
        await closeThursday();
        await ask();
        let at = noon;
        for (let attempt = 1; attempt <= ws.maxAttempts; attempt += 1) {
            await reschedules.tick(at, quiet);
            const { request: row } = await person(asha.id, at);
            expect(row).toMatchObject({ status: 'calling', attempts: attempt });
            await finish(row.callId, 'no_answer', at);
            await reschedules.tick(at, quiet);
            const next = (await person(asha.id, at)).request;
            if (next.status === 'waiting') at = new Date(Math.max(next.notBefore, at));
            while (next.status === 'waiting' && (at.getUTCHours() < 5 || at.getUTCHours() > 11)) at = later(60, at);
        }
        expect((await person(asha.id, at)).request).toMatchObject({ status: 'gave_up', note: 'Nobody answered. Please ring them.' });
        expect(placedTo(asha.phone)).toHaveLength(ws.maxAttempts);
    });

    test('does not redial someone who was spoken to', async () => {
        const asha = await book();
        await closeThursday();
        await ask();
        await reschedules.tick(noon, quiet);
        await finish((await person(asha.id)).request.callId, 'completed', later(2));
        await reschedules.tick(later(3), quiet);
        await reschedules.tick(later(600), quiet);
        expect(placedTo(asha.phone)).toHaveLength(1);
        expect((await person(asha.id)).request.status).toBe('gave_up');
    });

    test('waits for calling hours', async () => {
        const asha = await book();
        await closeThursday();
        await ask({}, night);
        await reschedules.tick(night, quiet);
        expect(placedTo(asha.phone)).toHaveLength(0);
        const { request: row } = await person(asha.id, night);
        expect(row.status).toBe('waiting');
        expect(row.notBefore.getTime()).toBeGreaterThan(night.getTime());
    });
});

describe('people who must not be rung', () => {
    test('those who never agreed, said no, or are on the do-not-contact list are listed with why', async () => {
        const unasked = await book({ mayCall: undefined, name: 'Unasked' }, '10:00');
        const refused = await book({ mayCall: false, name: 'Refused' }, '10:30');
        const listed = await book({ name: 'Listed' }, '11:00');
        await suppressions.add(ws, 'drrao', { kind: 'phone', value: listed.phone, reason: 'asked' });
        await closeThursday();
        const result = await ask();
        expect(result.queued).toEqual([]);
        expect(result.skipped.map((s) => s.reason)).toEqual([
            'No agreement to be called is recorded.', 'No agreement to be called is recorded.', 'Their number is on a do-not-contact list.',
        ]);

        await reschedules.setMayCall(ws, 'drrao', unasked.id, true);
        expect((await ask({ appointmentIds: [unasked.id, refused.id] })).queued).toEqual([unasked.id]);
    });

    test('a do-not-contact entry added after asking still stops the call', async () => {
        const asha = await book();
        await closeThursday();
        await ask();
        await suppressions.add(ws, 'drrao', { kind: 'phone', value: asha.phone, reason: 'asked' });
        await reschedules.tick(noon, quiet);
        expect(placedTo(asha.phone)).toHaveLength(0);
        expect((await person(asha.id)).request.status).toBe('gave_up');
    });

    test('before release only test numbers are rung', async () => {
        const asha = await book();
        await closeThursday();
        process.env.VOICE_RELEASED = 'false';
        expect((await ask()).skipped[0].reason).toContain('test numbers');
        process.env.VOICE_TEST_NUMBERS = asha.phone;
        expect((await ask()).queued).toEqual([asha.id]);
    });

    test('nothing is dialled while calling is switched off', async () => {
        const asha = await book();
        await closeThursday();
        await ask();
        process.env.VOICE_CALLS_ENABLED = 'false';
        await reschedules.tick(noon, quiet);
        expect(placedTo(asha.phone)).toHaveLength(0);
    });
});

describe('over the web', () => {
    test('lists who is waiting, and a request can be stopped before it rings', async () => {
        const asha = await book();
        await closeThursday();
        const seen = await as('drrao').get(`/workspaces/${ws.id}/reschedules`);
        expect(seen.body.data.people[0]).toMatchObject({ id: asha.id, name: 'Asha Test', mayCall: true, request: null });
        await ask();
        const { request: row } = await person(asha.id);
        expect((await as('drrao').post(`/workspaces/${ws.id}/reschedules/${row.id}/stop`)).status).toBe(200);
        await reschedules.tick(noon, quiet);
        expect(placedTo(asha.phone)).toHaveLength(0);
        expect((await as('stranger').get(`/workspaces/${ws.id}/reschedules`)).status).toBe(404);
    });
});
