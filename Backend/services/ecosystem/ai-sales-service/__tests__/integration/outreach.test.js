'use strict';
const request = require('supertest');
const { loopback } = require('../../testing/loopback');
const { createAuthServer } = require('@baalvion/auth-node');
const app = loopback(require('../../app'));
const { pool, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');
const outreach = require('../../service/outreach');
const leads = require('../../service/leads');
const suppressions = require('../../service/suppressions');
const imports = require('../../service/imports');
const { approve } = require('../../testing/approve');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId, roles = ['owner']) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        post: (url, body) => request(app).post(`/v1${url}`).set(header).send(body),
        patch: (url, body) => request(app).patch(`/v1${url}`).set(header).send(body),
    };
};

// 2026-12-09 is a Wednesday. Calling hours are the default 10:00-19:00 IST, Monday to Saturday.
const at = (ist, day = '09') => new Date(`2026-12-${day}T${ist}:00+05:30`);
const noon = at('12:00');

let ws;
let counter = 0;

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
});

beforeEach(async () => {
    counter += 1;
    const made = await workspaces.create('op', { name: `Developer ${counter}`, ownerUserId: 'alice' });
    ws = await workspaces.membership(made.id, 'alice');
    await approve(ws);
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

const HEAD = 'name,phone,email,consent_voice,consent_email,consent_date,consent_source';
async function addLead({ phone = '9876500001', email = '', voice = 'yes', mail = '', workspace = ws } = {}) {
    counter += 1;
    const csv = `${HEAD}\nLead ${counter},${phone},${email},${voice},${mail},2026-01-10,site form`;
    const result = await imports.run(workspace, 'alice', { filename: 'one.csv', csv });
    return result.rows[0].leadId;
}
const read = (id) => leads.get(ws.id, id);
const queue = (id, now = noon, channel = 'voice') => outreach.enqueue(ws, 'alice', id, { channel }, now);
const claim = (now = noon) => outreach.claim(ws, 'worker', {}, now);
const report = (attempt, outcome, now = noon) => outreach.report(ws, 'worker', attempt.attemptId, { outcome }, now);

describe('from import to a booked visit', () => {
    test('walks the planned stages and keeps the history', async () => {
        const id = await addLead();
        expect((await read(id)).stage).toBe('eligible');
        await queue(id);
        const attempt = await claim();
        expect(attempt.lead.stage).toBe('contacting');
        await report(attempt, 'reached');
        for (const [from, to] of [['connected', 'qualified'], ['qualified', 'follow_up'], ['follow_up', 'visit_booked'], ['visit_booked', 'visit_completed'], ['visit_completed', 'won']]) {
            await outreach.move(ws, 'alice', id, { from, to });
        }
        const done = await read(id);
        expect(done.stageHistory.map((e) => e.to)).toEqual([
            'eligible', 'queued', 'contacting', 'connected', 'qualified', 'follow_up', 'visit_booked', 'visit_completed', 'won',
        ]);
    });

    test('a lead without consent waits, and cannot be queued', async () => {
        const id = await addLead({ voice: '' });
        expect((await read(id)).stage).toBe('consent_pending');
        await expect(queue(id)).rejects.toMatchObject({ status: 409 });
        await leads.recordConsent(ws.id, 'alice', id, { channel: 'voice', action: 'granted', source: 'form', evidence: 'ticked' });
        expect((await read(id)).stage).toBe('eligible');
    });

    test('refuses a jump the plan does not allow, and a stale screen', async () => {
        const id = await addLead();
        await expect(outreach.move(ws, 'alice', id, { from: 'eligible', to: 'won' })).rejects.toMatchObject({ status: 400 });
        await expect(outreach.move(ws, 'alice', id, { from: 'connected', to: 'qualified' })).rejects.toMatchObject({ status: 409 });
    });
});

describe('never twice', () => {
    test('queueing twice makes one task', async () => {
        const id = await addLead();
        const [x, y] = await Promise.all([queue(id), queue(id)]);
        expect(x.taskId).toBe(y.taskId);
    });

    test('two workers never get the same lead', async () => {
        await queue(await addLead());
        const results = await Promise.all([claim(), claim()]);
        expect(results.filter(Boolean)).toHaveLength(1);
    });

    test('repeating a result changes nothing; contradicting it is refused', async () => {
        await queue(await addLead());
        const attempt = await claim();
        await report(attempt, 'no_answer');
        expect((await report(attempt, 'no_answer')).alreadyRecorded).toBe(true);
        await expect(report(attempt, 'reached')).rejects.toMatchObject({ status: 409 });
    });
});

describe('calling hours and retries', () => {
    test('a lead queued at night waits for morning', async () => {
        await queue(await addLead(), at('22:00'));
        expect(await claim(at('23:00'))).toBeNull();
        expect(await claim(at('09:59', '10'))).toBeNull();
        expect(await claim(at('10:00', '10'))).not.toBeNull();
    });

    test('retries with a growing wait, then hands over to follow-up', async () => {
        const id = await addLead();
        await queue(id, at('10:00'));
        const waits = [['10:00', '11:00'], ['11:00', '13:00'], ['13:00', '17:00']];
        for (const [time, next] of waits) {
            const attempt = await claim(at(time));
            expect((await report(attempt, 'no_answer', at(time))).retryAt).toEqual(at(next));
            expect(await claim(new Date(at(next).getTime() - 60_000))).toBeNull();
        }
        const last = await claim(at('17:00'));
        expect(last.attemptNumber).toBe(4);
        expect((await report(last, 'busy', at('17:00'))).retryAt).toBeNull();
        expect((await read(id)).stage).toBe('follow_up');
    });

    test('a retry that would land at night moves to the next morning', async () => {
        await queue(await addLead(), at('18:30'));
        const attempt = await claim(at('18:30'));
        expect((await report(attempt, 'no_answer', at('18:31'))).retryAt).toEqual(at('10:00', '10'));
    });

    test('a claim that never reports counts as an attempt and is not redialled at once', async () => {
        const id = await addLead();
        await queue(id);
        const attempt = await claim();
        expect(await claim(at('12:20'))).toBeNull();
        expect((await read(id)).openTask).toMatchObject({ status: 'waiting', attempts: 1 });
        // The late news that the call connected cancels the retry.
        await report(attempt, 'reached', at('12:25'));
        expect((await read(id))).toMatchObject({ stage: 'connected', openTask: null });
    });
});

describe('stopping contact', () => {
    test('adding to the list cancels queued work, and imports respect it', async () => {
        const id = await addLead();
        await queue(id);
        await suppressions.add(ws, 'alice', { kind: 'phone', value: '098765 00001', reason: 'asked by phone' });
        expect(await read(id)).toMatchObject({ stage: 'do_not_contact', openTask: null });
        expect(await claim()).toBeNull();

        const csv = `${HEAD}\nAgain,9876500001,,yes,,2026-02-01,new list`;
        const result = await imports.run(ws, 'alice', { filename: 'again.csv', csv });
        expect(result.rows[0].warnings).toContain('on_do_not_contact_list');
        expect((await read(id)).stage).toBe('do_not_contact');
    });

    test('a possible duplicate sharing the email is covered by the list', async () => {
        const first = await addLead({ phone: '9876500001', email: 'family@example.com' });
        const second = await addLead({ phone: '9876500002', email: 'family@example.com' });
        await expect(queue(second)).rejects.toMatchObject({ details: { blockers: ['duplicate_not_reviewed'] } });
        await suppressions.add(ws, 'alice', { kind: 'email', value: 'family@example.com', reason: 'complaint' });
        expect((await read(first)).stage).toBe('do_not_contact');
        expect((await read(second)).stage).toBe('do_not_contact');
    });

    test('an email opt-out follows the address to the other record', async () => {
        const first = await addLead({ phone: '9876500001', email: 'family@example.com', mail: 'yes' });
        const second = await addLead({ phone: '9876500002', email: 'family@example.com', mail: 'yes' });
        await leads.recordConsent(ws.id, 'alice', first, { channel: 'email', action: 'withdrawn', source: 'unsubscribe link' });
        expect((await read(second)).consent.email.status).toBe('withdrawn');
        await outreach.reviewDuplicate(ws, 'alice', second, { decision: 'distinct' });
        await expect(queue(second, noon, 'email')).rejects.toMatchObject({ details: { blockers: ['opted_out'] } });
        await queue(second, noon, 'voice');
    });

    test('"stop calling me" is honoured even after the attempt was closed', async () => {
        const id = await addLead();
        await queue(id);
        const attempt = await claim();
        await report(attempt, 'reached');
        const late = await report(attempt, 'opted_out');
        expect(late.stopApplied).toBe(true);
        expect((await read(id)).stage).toBe('do_not_contact');
        expect((await suppressions.list(ws.id)).map((s) => s.value)).toEqual(['+919876500001']);
    });

    test('a wrong number is listed so it is never dialled again', async () => {
        const id = await addLead({ email: 'right@example.com' });
        await queue(id);
        await report(await claim(), 'invalid_contact');
        expect((await read(id)).stage).toBe('do_not_contact');
        expect((await suppressions.list(ws.id)).map((s) => s.kind)).toEqual(['phone']);
    });

    test('the platform-wide list blocks a task already in the queue', async () => {
        const id = await addLead({ phone: '9876500099' });
        await queue(id);
        const entry = await suppressions.platform.add('op', { kind: 'phone', value: '9876500099', reason: 'regulator request' });
        expect(await claim()).toBeNull();
        expect((await read(id)).stage).toBe('do_not_contact');
        await suppressions.platform.remove('op', entry.id, { reason: 'listed in error' });
        expect((await outreach.recheck(ws, 'alice', id)).stage).toBe('eligible');
    });

    test('reopening a lost lead that has since opted out does not revive it', async () => {
        const id = await addLead();
        await queue(id);
        await report(await claim(), 'reached');
        await outreach.move(ws, 'alice', id, { from: 'connected', to: 'lost' });
        await leads.recordConsent(ws.id, 'alice', id, { channel: 'voice', action: 'withdrawn', source: 'phone call' });
        expect((await read(id)).stage).toBe('lost');
        expect((await outreach.move(ws, 'alice', id, { from: 'lost', to: 'follow_up' })).stage).toBe('do_not_contact');
    });

    test('a manager can lift a listing made in error', async () => {
        const id = await addLead();
        const entry = await suppressions.add(ws, 'alice', { kind: 'phone', value: '9876500001', reason: 'typo' });
        await suppressions.remove(ws.id, 'alice', entry.id, { reason: 'wrong number typed' });
        expect((await read(id)).stage).toBe('eligible');
    });

    test('a confirmed duplicate is never contacted', async () => {
        await addLead({ phone: '9876500001', email: 'one@example.com' });
        const copy = await addLead({ phone: '9876500002', email: 'one@example.com' });
        expect((await outreach.reviewDuplicate(ws, 'alice', copy, { decision: 'duplicate' })).stage).toBe('do_not_contact');
    });
});

describe('over the API', () => {
    test('a demo workspace never hands out a contact', async () => {
        const demo = await workspaces.create('alice', { name: 'Demo', ownerUserId: 'alice', isDemo: true });
        const workspace = await workspaces.membership(demo.id, 'alice');
        const id = await addLead({ workspace });
        expect((await as('alice').post(`/workspaces/${demo.id}/leads/${id}/queue`, { channel: 'voice' })).status).toBe(200);
        const res = await as('alice').post(`/workspaces/${demo.id}/outreach/claim`, {});
        expect(res.status).toBe(409);
        expect(res.body.error.message).toMatch(/demo/);
    });

    test('roles, limits and the platform list', async () => {
        await workspaces.setMember(ws.id, 'alice', { userId: 'sam', role: 'sales' });
        const base = `/workspaces/${ws.id}`;
        expect((await as('sam').patch(`${base}/settings`, { maxAttempts: 2 })).status).toBe(403);
        expect((await as('alice').patch(`${base}/settings`, { contactStartMinute: 0 })).status).toBe(400);
        expect((await as('alice').patch(`${base}/settings`, { contactStartMinute: 1200, contactEndMinute: 1230 })).status).toBe(400);
        expect((await as('alice').patch(`${base}/settings`, { timezone: 'Mars/Base' })).status).toBe(400);
        expect((await as('alice').patch(`${base}/settings`, { maxAttempts: 2 })).body.data.maxAttempts).toBe(2);

        const added = await as('sam').post(`${base}/suppressions`, { kind: 'phone', value: '9876500001', reason: 'asked' });
        expect(added.status).toBe(201);
        expect((await as('sam').post(`${base}/suppressions/${added.body.data.id}/remove`, { reason: 'oops' })).status).toBe(403);
        expect((await as('alice').post('/platform/suppressions', { kind: 'phone', value: '9876500001', reason: 'x y' })).status).toBe(403);
        expect((await as('mallory').get(`${base}/outreach/tasks`)).status).toBe(404);
    });

    test('the summary counts stages and a claimed call can be picked up again', async () => {
        await queue(await addLead());
        const attempt = await claim();
        expect(await outreach.summary(ws.id, noon)).toEqual({
            stages: { contacting: 1 }, queue: { due: 0, later: 0, inProgress: 1 }, duplicatesToReview: 0,
        });
        const [task] = (await as('alice').get(`/workspaces/${ws.id}/outreach/tasks`)).body.data;
        expect(task).toMatchObject({ attemptId: attempt.attemptId, phone: '+919876500001' });
        expect((await as('alice').get(`/workspaces/${ws.id}/summary`)).status).toBe(200);
    });

    test('only a manager reopens a lost lead', async () => {
        await workspaces.setMember(ws.id, 'alice', { userId: 'sam', role: 'sales' });
        const id = await addLead();
        await queue(id);
        await report(await claim(), 'reached');
        const url = `/workspaces/${ws.id}/leads/${id}/stage`;
        expect((await as('sam').post(url, { from: 'connected', to: 'lost' })).status).toBe(200);
        expect((await as('sam').post(url, { from: 'lost', to: 'follow_up' })).status).toBe(403);
        expect((await as('alice').post(url, { from: 'lost', to: 'follow_up' })).status).toBe(200);
    });

    test('stage history cannot be rewritten', async () => {
        await addLead();
        await expect(inWorkspace(ws.id, (c) => c.query('DELETE FROM lead_events'))).rejects.toThrow(/append-only/);
    });
});
