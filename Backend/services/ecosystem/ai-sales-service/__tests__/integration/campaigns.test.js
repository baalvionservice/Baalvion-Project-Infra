'use strict';
const request = require('supertest');
const { createAuthServer } = require('@baalvion/auth-node');
const { loopback } = require('../../testing/loopback');
const app = loopback(require('../../app'));
const { pool } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');
const agents = require('../../service/agents');
const calls = require('../../service/calls');
const campaigns = require('../../service/campaigns');
const actions = require('../../service/agentActions');
const suppressions = require('../../service/suppressions');
const { createStandins } = require('../../testing/standins');
const { approve } = require('../../testing/approve');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles: ['owner'] })}` };
    const send = (method) => (url, body) => request(app)[method](`/v1${url}`).set(header).send(body);
    return { get: send('get'), post: send('post') };
};
const boss = as('alice');
// Wednesday, inside calling hours. The rules are not tried against the real clock.
const noon = new Date('2026-12-09T12:00:00+05:30');
const later = (minutes) => new Date(noon.getTime() + minutes * 60_000);
const quiet = { warn: () => {}, error: () => {} };

let standins;
let ws;
let agent;
let base;
const before = { ...process.env };

const sheet = (from, count, consent = 'yes') => ['name,phone,consent_voice,consent_date,consent_source',
    ...Array.from({ length: count }, (_, i) => `Person ${from + i},+9198${String(10000000 + from + i)},${consent},2026-12-01,Builder website form`)].join('\n');
const make = async (csv, extra = {}) => (await boss.post(base, {
    name: 'Launch', agentId: agent.id, lines: 3, list: { kind: 'file', filename: 'list.csv', csv, projectId: null }, ...extra,
}).expect(201)).body.data;
const view = async (id) => campaigns.get(ws, id, noon);
const leadCalled = async (name) => (await boss.get(`/workspaces/${ws.id}/leads?search=${encodeURIComponent(name)}`)).body.data.items[0];
const finish = async (callId, status, at, extra = {}) => calls.applyEvent(ws, callId, { eventId: `end-${callId}`, status, at, ...extra }, at);

beforeAll(async () => {
    standins = await createStandins();
    Object.assign(process.env, {
        VOICE_CALLS_ENABLED: 'true', VOICE_RELEASED: 'true', VOICE_TEST_NUMBERS: '', VOICE_PUBLIC_URL: 'https://sales.example.test',
        VOICE_CALLBACK_SECRET: 'callback-secret', EXOTEL_ACCOUNT_SID: 'acc', EXOTEL_API_KEY: 'key', EXOTEL_API_TOKEN: 'token',
        EXOTEL_API_BASE: standins.base, EXOTEL_CALLER_ID: '08000000000', EXOTEL_FLOW_URL: 'http://my.exotel.com/f',
        EXOTEL_STREAM_USER: 'stream', EXOTEL_STREAM_PASSWORD: 'stream-password', ELEVENLABS_API_KEY: 'el', ELEVENLABS_AGENT_ID: 'agent_x',
        ELEVENLABS_API_BASE: standins.base, ELEVENLABS_WEBHOOK_SECRET: 'hook-secret', VOICE_LINES: '50',
    });
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
    const made = await workspaces.create('op', { name: 'Hill Homes', ownerUserId: 'alice', industry: 'real_estate' });
    await workspaces.setMember(made.id, 'op', { userId: 'seller', role: 'sales' });
    ws = await workspaces.membership(made.id, 'alice');
    await approve(ws);
    const plans = require('../../service/plans');
    const plan = await plans.add('op', { name: 'Test plan', currency: 'USD', price: '100', billing: 'yearly', minutesPerYear: 100000 });
    await require('../../service/subscriptions').start('op', ws.id, { planId: plan.id, startsOn: '2026-01-01' });
    const draft = await agents.create(ws, 'alice', { template: 'real_estate', name: 'Lakshmi' });
    const saved = await agents.save(ws, 'alice', draft.id, { revision: draft.revision, name: 'Lakshmi', config: { ...draft.config, businessInfo: 'Invented.' } });
    agent = await agents.publish(ws, 'alice', saved.id, { revision: saved.revision });
    base = `/workspaces/${ws.id}/campaigns`;
});

afterAll(async () => {
    process.env = before;
    await standins.close();
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

describe('a campaign', () => {
    let id;

    test('is made from the builder’s file and says beforehand who cannot be rung', async () => {
        await suppressions.add(ws, 'alice', { kind: 'phone', value: '+919810000002', reason: 'asked before' });
        const csv = `${sheet(1, 5)}\nNo Consent,+919810000099,,,`;
        const made = await make(csv);
        id = made.id;
        expect(made.people).toBe(6);
        const { readiness, figures } = await view(id);
        expect(figures).toMatchObject({ total: 6, waiting: 6, dialled: 0 });
        expect(readiness.obstacles).toEqual([]);
        expect(readiness.canRing).toBe(4);
        expect(readiness.reasons.map((r) => r.reason)).toEqual(expect.arrayContaining(['On a do-not-contact list', 'No consent on record']));
    });

    test('is for managers only', async () => {
        await as('seller').get(base).expect(403);
        await as('stranger').get(base).expect(404);
    });

    test('rings several at once, never the ones a rule stops', async () => {
        await campaigns.start(ws, 'alice', id, noon);
        const placed = standins.seen.placed.length;
        expect((await campaigns.tick(noon, quiet)).started).toBe(3);
        const numbers = standins.seen.placed.slice(placed).map((p) => p.form.From);
        expect(numbers).toHaveLength(3);
        expect(numbers).not.toContain('+919810000002');
        expect(numbers).not.toContain('+919810000099');
        // All lines busy: nothing more until a call ends.
        expect((await campaigns.tick(noon, quiet)).started).toBe(0);
    });

    test('records each result, tries an unanswered number later and finishes', async () => {
        const first = (await view(id)).people.filter((p) => p.state === 'calling');
        await finish(first[0].callId, 'completed', noon, { durationSeconds: 90, summary: 'Wants a 2 BHK.', transcript: [{ speaker: 'agent', text: 'Hello' }, { speaker: 'caller', text: 'I want a 2 BHK' }] });
        await finish(first[1].callId, 'completed', noon, { durationSeconds: 30 });
        await finish(first[2].callId, 'no_answer', noon);
        expect((await campaigns.tick(later(1), quiet)).started).toBe(1);
        let seen = await view(id);
        expect(seen.figures).toMatchObject({ spoken: 2, calling: 1, blocked: 2, waiting: 1 });
        expect(seen.people.find((p) => p.callId === first[0].callId)).toMatchObject({ summary: 'Wants a 2 BHK.', lastSaid: 'I want a 2 BHK' });
        expect(seen.estimate.measured).toBe(true);
        // The unanswered number is tried again until the attempts run out.
        for (let hours = 1; hours <= 96 && (await view(id)).status === 'running'; hours += 1) {
            for (const person of (await view(id)).people.filter((p) => p.state === 'calling')) await finish(person.callId, 'no_answer', later(hours * 60));
            await campaigns.tick(later(hours * 60 + 1), quiet);
        }
        seen = await view(id);
        expect(seen.status).toBe('finished');
        expect(seen.figures).toMatchObject({ total: 6, waiting: 0, calling: 0, spoken: 2, blocked: 2, done: 4, dialled: 4 });
        expect(seen.people.find((p) => p.callId === first[2].callId)).toBeUndefined();
    });

    test('rings nobody outside calling hours', async () => {
        const made = await make(sheet(200, 2));
        const night = new Date('2026-12-09T23:30:00+05:30');
        await campaigns.start(ws, 'alice', made.id, night);
        expect((await campaigns.tick(night, quiet)).started).toBe(0);
        expect((await view(made.id)).people[0]).toMatchObject({ state: 'waiting', note: 'Outside calling hours' });
        await campaigns.halt(ws, 'alice', made.id, 'stopped', night);
    });

    test('pauses itself when the phone provider keeps refusing', async () => {
        const made = await make(sheet(300, 8), { lines: 1 });
        await campaigns.start(ws, 'alice', made.id, noon);
        for (let i = 0; i < 4; i += 1) {
            standins.seen.refuseNext = true;
            await campaigns.tick(later(i), quiet);
        }
        const seen = await view(made.id);
        expect(seen.status).toBe('paused');
        expect(seen.note).toContain('Check the phone and voice accounts');
        standins.seen.refuseNext = false;
        await campaigns.halt(ws, 'alice', made.id, 'stopped', noon);
    });

    test('rings a new enquiry as soon as it arrives, and lists it first', async () => {
        const source = (await boss.post(`/workspaces/${ws.id}/lead-sources`, { name: 'Ads', projectId: null, consentText: 'Ring me about this.', channels: ['voice'] }).expect(201)).body.data;
        const made = (await boss.post(base, { name: 'New ads', agentId: agent.id, lines: 2, list: { kind: 'source', sourceId: source.id, projectId: null } }).expect(201)).body.data;
        await campaigns.start(ws, 'alice', made.id, noon);
        await campaigns.tick(noon, quiet);
        expect((await view(made.id)).status).toBe('running');
        await request(app).post(`/public/enquiries/${source.key}`).send({ name: 'Fresh Buyer', phone: '9819900001', consent: 'yes' }).expect(201);
        const [first] = (await boss.get(`/workspaces/${ws.id}/property/priority`)).body.data;
        expect(first).toMatchObject({ fullName: 'Fresh Buyer', score: { band: 'hot' } });
        const placed = standins.seen.placed.length;
        expect((await campaigns.tick(noon, quiet)).started).toBe(1);
        expect(standins.seen.placed.slice(placed).map((p) => p.form.From)).toEqual(['+919819900001']);
        await campaigns.halt(ws, 'alice', made.id, 'stopped', noon);
    });

    test('shows Baalvion staff the running campaigns as counts only', async () => {
        const staff = request(app).get('/v1/platform/campaigns').set({ Authorization: `Bearer ${issuer.generateAccessToken({ userId: 'op', orgId: 'o', sessionId: 'op', roles: ['platform_admin'] })}` });
        const { body } = await staff.expect(200);
        expect(body.data.lines).toBe(50);
        expect(body.data.campaigns.length).toBeGreaterThan(0);
        expect(JSON.stringify(body)).not.toMatch(/Person \d|\+9198/);
        await boss.get('/platform/campaigns').expect(403);
    });

    test('rings a list of names and numbers only when the business declares that everyone agreed', async () => {
        const plain = 'name,phone\nAnu Plain,+919820000001\nBala Plain,+919820000002\nChandra Plain,+919820000003';
        const refused = await make(plain);
        const before = await view(refused.id);
        expect(before.readiness.canRing).toBe(0);
        expect(before.readiness.reasons[0]).toEqual({ reason: 'No consent on record', count: 3 });
        await campaigns.halt(ws, 'alice', refused.id, 'stopped', noon);

        await suppressions.add(ws, 'alice', { kind: 'phone', value: '+919820000002', reason: 'asked before' });
        const csv = `${plain}\nDev Said No,+919820000004,no`.replace('name,phone', 'name,phone,consent_voice').replace(/(\+9198200000(01|02|03))$/gm, '$1,');
        const declared = await make(csv, { list: { kind: 'file', filename: 'ads.csv', csv, projectId: null, declaration: { source: 'Website enquiry form', date: '2026-12-01' } } });
        const seen = await view(declared.id);
        expect(seen.declaration).toContain('Website enquiry form');
        expect(seen.readiness.canRing).toBe(2);
        expect(seen.readiness.reasons.map((r) => r.reason)).toEqual(expect.arrayContaining(['On a do-not-contact list', 'Opted out']));
        await boss.post(base, { name: 'Bad date', agentId: agent.id, lines: 1, list: { kind: 'file', filename: 'x.csv', csv: plain, projectId: null, declaration: { source: 'Website form', date: '2099-01-01' } } }).expect(400);
        await campaigns.halt(ws, 'alice', declared.id, 'stopped', noon);
    });

    describe('what people said', () => {
        const tomorrowAt = (hh) => ({ callback_date: '2026-12-10', callback_time: `${hh}:00` });
        let id;
        let calls3;

        beforeAll(async () => {
            const csv = `name,phone,consent_voice,consent_date,consent_source\n${[1, 2, 3, 4].map((n) => `Out ${n},+9198210000${String(n).padStart(2, '0')},yes,2026-12-01,Form`).join('\n')}`;
            id = (await make(csv, { lines: 4 })).id;
            await campaigns.start(ws, 'alice', id, noon);
            await campaigns.tick(noon, quiet);
            calls3 = (await view(id)).people.filter((p) => p.state === 'calling');
        });

        test('records each outcome and refuses a call-back without a day and a time', async () => {
            expect(calls3).toHaveLength(4);
            const say = (call, parameters) => actions.run(ws, call.callId, { id: `o-${Math.random()}`, name: 'set_outcome', parameters }, noon);
            expect((await say(calls3[0], { outcome: 'call_back' })).isError).toBe(true);
            expect((await say(calls3[0], { outcome: 'call_back', callback_date: '2026-12-09', callback_time: '12:05' })).isError).toBe(true);
            expect((await say(calls3[0], { outcome: 'call_back', ...tomorrowAt('17') })).isError).toBe(false);
            expect((await say(calls3[1], { outcome: 'not_interested' })).text).toContain('end the call');
            expect((await say(calls3[2], { outcome: 'interested' })).isError).toBe(false);
            expect((await say(calls3[3], { outcome: 'wrong_person' })).isError).toBe(false);
            for (const c of calls3) await finish(c.callId, 'completed', noon, { durationSeconds: 60 });
        });

        test('rings the person back at the time they asked, and nobody else', async () => {
            await campaigns.tick(later(5), quiet);
            const seen = await view(id);
            const by = (n) => seen.people.find((p) => p.name === `Out ${n}`);
            expect(seen.figures).toMatchObject({ interested: 1, notInterested: 1, callBack: 1, wrongPerson: 1 });
            expect(by(1)).toMatchObject({ state: 'waiting', outcome: 'call_back', callbackAt: new Date('2026-12-10T17:00:00+05:30') });
            expect(by(2)).toMatchObject({ state: 'done', outcome: 'not_interested' });
            expect(by(3)).toMatchObject({ state: 'done', outcome: 'interested' });
            expect(by(4)).toMatchObject({ state: 'done', outcome: 'wrong_person' });
            expect((await leadCalled('Out 2')).stage).toBe('lost');
            expect((await leadCalled('Out 1')).stage).not.toBe('lost');
            const placed = standins.seen.placed.length;
            expect((await campaigns.tick(new Date('2026-12-10T16:50:00+05:30'), quiet)).started).toBe(0);
            expect((await campaigns.tick(new Date('2026-12-10T17:01:00+05:30'), quiet)).started).toBe(1);
            expect(standins.seen.placed.slice(placed).map((p) => p.form.From)).toEqual(['+919821000001']);
            await campaigns.halt(ws, 'alice', id, 'stopped', noon);
        });

        test('keeps a wrong number from ever being rung again', async () => {
            expect((await boss.get(`/workspaces/${ws.id}/suppressions`)).body.data.some((x) => x.value === '+919821000004')).toBe(true);
        });
    });

    test('cannot start while calling is off', async () => {
        const made = await make(sheet(400, 1));
        process.env.VOICE_CALLS_ENABLED = 'false';
        await expect(campaigns.start(ws, 'alice', made.id, noon)).rejects.toThrow('not switched on');
        process.env.VOICE_CALLS_ENABLED = 'true';
    });

    test('dials 300 people on 50 lines, each once', async () => {
        const made = await make(sheet(1000, 300), { name: 'Three hundred', lines: 50 });
        await campaigns.start(ws, 'alice', made.id, noon);
        const placed = standins.seen.placed.length;
        const began = Date.now();
        let rounds = 0;
        let most = 0;
        while ((await view(made.id)).status === 'running' && rounds < 20) {
            await campaigns.tick(later(rounds), quiet);
            const talking = (await view(made.id)).people.filter((p) => p.state === 'calling');
            most = Math.max(most, talking.length);
            for (const person of talking) await finish(person.callId, 'completed', later(rounds), { durationSeconds: 60 });
            await campaigns.tick(later(rounds), quiet);
            rounds += 1;
        }
        const seen = await view(made.id);
        expect(seen.figures).toMatchObject({ total: 300, dialled: 300, spoken: 300 });
        const numbers = standins.seen.placed.slice(placed).map((p) => p.form.From);
        expect(new Set(numbers).size).toBe(300);
        expect(numbers).toHaveLength(300);
        expect(most).toBeLessThanOrEqual(50);
        process.stdout.write(`300 people: ${rounds} rounds, ${Math.round((Date.now() - began) / 1000)} s of this system's own work\n`);
    }, 200_000);
});
