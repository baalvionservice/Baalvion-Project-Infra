'use strict';
const request = require('supertest');
const { loopback } = require('../../testing/loopback');
const { createAuthServer } = require('@baalvion/auth-node');
const app = loopback(require('../../app'));
const { pool, inWorkspace, transaction } = require('../../db');
const { migrate } = require('../../migrate');
const workspaces = require('../../service/workspaces');
const outreach = require('../../service/outreach');
const imports = require('../../service/imports');
const leads = require('../../service/leads');
const compliance = require('../../service/compliance');
const { approve, details } = require('../../testing/approve');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });
const as = (userId, roles = ['owner']) => {
    const header = { Authorization: `Bearer ${issuer.generateAccessToken({ userId, orgId: 'o', sessionId: userId, roles })}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        post: (url, body) => request(app).post(`/v1${url}`).set(header).send(body),
        put: (url, body) => request(app).put(`/v1${url}`).set(header).send(body),
    };
};
const alice = () => as('alice');
const sam = () => as('sam');
const mallory = () => as('mallory');
const operator = () => as('op', ['super_admin']);

// Wednesday, inside default calling hours.
const noon = new Date('2026-12-09T12:00:00+05:30');

let ws;
let url;
let counter = 0;

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });
});

beforeEach(async () => {
    counter += 1;
    const made = await workspaces.create('op', { name: `Caller ${counter}`, ownerUserId: 'alice' });
    ws = await workspaces.membership(made.id, 'alice');
    url = `/workspaces/${ws.id}`;
    await alice().put(`${url}/members`, { userId: 'sam', role: 'sales' });
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

async function queuedLead(phone = '9876500001', channel = 'voice') {
    const csv = `name,phone,consent_voice,consent_sms,consent_date,consent_source\nLead,${phone},yes,yes,2026-01-10,form`;
    const result = await imports.run(ws, 'alice', { filename: `${phone}.csv`, csv });
    const id = result.rows[0].leadId;
    await outreach.enqueue(ws, 'alice', id, { channel }, noon);
    return id;
}
const claim = (options = {}, now = noon) => outreach.claim(ws, 'sam', options, now);
const submit = async () => {
    await alice().put(`${url}/compliance`, { details, pan: 'abcde1234f' });
    return (await alice().post(`${url}/compliance/submit`)).body.data;
};
const decide = (body) => operator().post(`/platform/compliance/${ws.id}/decisions`, body);
const approval = (revision, extra = {}) => ({
    decision: 'approve', revision, note: 'Checked the documents.', approvedUseCases: ['promotional'],
    approvedNumbers: '140 series, number to be confirmed', requiresPreferenceCheck: false, ...extra,
});

describe('phone calls wait for approval', () => {
    test('a lead can queue, but nobody is handed a phone call', async () => {
        const id = await queuedLead();
        await expect(claim({ channel: 'voice' })).rejects.toMatchObject({ status: 409, details: { blockers: ['compliance_not_approved'] } });
        expect(await claim()).toBeNull();
        expect((await leads.get(ws.id, id)).openTask.status).toBe('waiting');
        const verdict = await outreach.contactability(ws, id, 'voice', noon);
        expect(verdict.blockers).toEqual(['compliance_not_approved']);
    });

    test('other channels are not covered by this approval', async () => {
        await queuedLead('9876500002', 'sms');
        expect((await claim()).channel).toBe('sms');
    });

    test('approval opens the queue, suspension closes it again', async () => {
        await queuedLead();
        const submitted = await submit();
        expect(submitted.status).toBe('under_review');
        await expect(claim({ channel: 'voice' })).rejects.toMatchObject({ status: 409 });

        expect((await decide(approval(submitted.revision))).status).toBe(201);
        const attempt = await claim({ channel: 'voice' });
        expect(attempt.channel).toBe('voice');

        await queuedLead('9876500003');
        await decide({ decision: 'suspend', revision: submitted.revision, note: 'Complaint under inquiry.' });
        await expect(claim({ channel: 'voice' })).rejects.toMatchObject({ status: 409 });
        // The call already in progress can still be written up.
        await expect(outreach.report(ws, 'sam', attempt.attemptId, { outcome: 'reached' }, noon)).resolves.toBeTruthy();
    });

    test('an approval ends on its last day', async () => {
        await queuedLead();
        await approve(ws, { validUntil: '2026-12-09' });
        await expect(claim({ channel: 'voice' }, new Date('2026-12-10T12:00:00+05:30'))).rejects.toMatchObject({ status: 409 });
        expect(await claim({ channel: 'voice' })).not.toBeNull();
    });

    test('with checks required, an unchecked number waits and a blocked one is dropped', async () => {
        const unchecked = await queuedLead('9876500010');
        const blocked = await queuedLead('9876500011');
        const clear = await queuedLead('9876500012');
        await approve(ws, { requiresPreferenceCheck: true, preferenceCheckDays: 7 });
        const record = (numbers, result) => compliance.addChecks(ws, 'alice', { numbers, result, source: 'register lookup', checkedAt: noon.toISOString() }, noon);
        await record(['9876500011'], 'blocked');
        expect(await record(['98765 00012', 'not a number'], 'clear')).toEqual({ recorded: 1, invalid: ['not a number'] });

        expect((await claim({ channel: 'voice' })).lead.id).toBe(clear);
        expect(await claim({ channel: 'voice' })).toBeNull();
        expect((await leads.get(ws.id, unchecked)).openTask.status).toBe('waiting');
        expect((await leads.get(ws.id, blocked)).openTask).toBeNull();
        expect((await leads.get(ws.id, blocked)).stage).toBe('eligible');
    });
});

describe('who may do what with the papers', () => {
    test('the PAN is stored encrypted and shown masked to the owner', async () => {
        await submit();
        const stored = await inWorkspace(ws.id, async (c) => (await c.query('SELECT pan_ciphertext, details FROM compliance_profiles WHERE tenant_id = $1', [ws.id])).rows[0]);
        expect(JSON.stringify(stored)).not.toMatch(/ABCDE1234F/i);
        const mine = await alice().get(`${url}/compliance`);
        expect(mine.body.data.panLast4).toBe('234F');
        expect(JSON.stringify(mine.body)).not.toContain('ABCDE1234F');
        expect((await operator().get(`/platform/compliance/${ws.id}`)).body.data.pan).toBe('ABCDE1234F');
    });

    test('sales staff learn only whether they may ring', async () => {
        await submit();
        const res = await sam().get(`${url}/compliance`);
        expect(res.body.data).toEqual({ status: 'under_review', callingAllowed: false, expired: false, approval: null });
        expect((await sam().put(`${url}/compliance`, { details })).status).toBe(403);
        expect((await sam().get(`${url}/preference-checks`)).status).toBe(403);
    });

    test('a customer cannot approve itself or see another', async () => {
        const submitted = await submit();
        expect((await alice().post(`/platform/compliance/${ws.id}/decisions`, approval(submitted.revision))).status).toBe(403);
        expect((await alice().get('/platform/compliance')).status).toBe(403);
        expect((await mallory().get(`${url}/compliance`)).status).toBe(404);
    });

    test('platform staff see the queue across customers', async () => {
        await submit();
        const res = await operator().get('/platform/compliance?status=under_review');
        expect(res.body.data.map((r) => r.workspaceId)).toContain(ws.id);
    });

    test('the review flag opens nothing but the profile list', async () => {
        await submit();
        const counts = await transaction({ 'app.platform_review': 'on' }, async (c) => {
            const { rows: [role] } = await c.query('SELECT rolsuper OR rolbypassrls AS bypass FROM pg_roles WHERE rolname = current_user');
            if (role.bypass) return null;
            return (await c.query('SELECT (SELECT count(*) FROM leads)::int AS leads, (SELECT count(*) FROM preference_checks)::int AS checks')).rows[0];
        });
        // Local development connects as a superuser, which ignores row-level security.
        if (counts) expect(counts).toEqual({ leads: 0, checks: 0 });
    });
});

describe('review rules', () => {
    test('an incomplete declaration cannot be submitted', async () => {
        await alice().put(`${url}/compliance`, { details: { legalName: 'Only A Name' } });
        const res = await alice().post(`${url}/compliance/submit`);
        expect(res.status).toBe(400);
        expect(res.body.error.details.missing).toContain('PAN');
    });

    test('editing an approval needs a clear yes and switches calls off', async () => {
        await approve(ws);
        const changed = { details: { ...details, businessDescription: 'Now sells something else.' } };
        const refused = await alice().put(`${url}/compliance`, changed);
        expect(refused.status).toBe(409);
        expect((await alice().get(`${url}/compliance`)).body.data.callingAllowed).toBe(true);
        const saved = await alice().put(`${url}/compliance`, { ...changed, confirmReapproval: true });
        expect(saved.body.data).toMatchObject({ status: 'not_submitted', callingAllowed: false, panLast4: '234F' });
    });

    test('a decision on text that has since changed is refused', async () => {
        const first = await submit();
        const second = await submit();
        expect(second.revision).toBeGreaterThan(first.revision);
        expect((await decide(approval(first.revision))).status).toBe(409);
        expect((await decide(approval(second.revision))).status).toBe(201);
    });

    test('approval cannot go beyond what was declared', async () => {
        const submitted = await submit();
        expect((await decide(approval(submitted.revision, { approvedUseCases: ['transactional'] }))).status).toBe(400);
        expect((await decide(approval(submitted.revision, { approvedNumbers: undefined }))).status).toBe(400);
        expect((await decide(approval(submitted.revision, { validUntil: '2020-01-01' }))).status).toBe(400);
    });

    test('a suspended customer cannot edit or resubmit their way out', async () => {
        const submitted = await submit();
        await decide({ decision: 'suspend', revision: submitted.revision, note: 'Held while we check.' });
        const saved = await alice().put(`${url}/compliance`, { details });
        expect(saved.body.data.status).toBe('suspended');
        expect((await alice().post(`${url}/compliance/submit`)).status).toBe(409);
    });

    test('decisions cannot be rewritten', async () => {
        await approve(ws);
        await expect(inWorkspace(ws.id, (c) => c.query('UPDATE compliance_decisions SET note = $2 WHERE tenant_id = $1', [ws.id, 'edited'])))
            .rejects.toThrow(/append-only/);
    });
});

describe('complaints', () => {
    test('stop contact at once and stay open until a manager answers', async () => {
        const id = await queuedLead('9876500020', 'sms');
        const made = await sam().post(`${url}/complaints`, { leadId: id, description: 'Says they never asked to be contacted.' });
        expect(made.status).toBe(201);
        const lead = await leads.get(ws.id, id);
        expect(lead.stage).toBe('do_not_contact');
        expect(await claim()).toBeNull();

        const resolve = `${url}/complaints/${made.body.data.id}/resolve`;
        expect((await sam().post(resolve, { resolution: 'Apologised.' })).status).toBe(403);
        expect((await alice().post(resolve, { resolution: 'Apologised and removed.' })).status).toBe(200);
        expect((await alice().post(resolve, { resolution: 'Again, for luck.' })).status).toBe(409);
    });

    test('another customer cannot reach them', async () => {
        const made = await sam().post(`${url}/complaints`, { phone: '9876500030', description: 'Rang twice in a day.' });
        expect((await mallory().get(`${url}/complaints`)).status).toBe(404);
        const other = await workspaces.create('op', { name: 'Other', ownerUserId: 'mallory' });
        const res = await mallory().post(`/workspaces/${other.id}/complaints/${made.body.data.id}/resolve`, { resolution: 'Not mine to close.' });
        expect(res.status).toBe(404);
    });
});
