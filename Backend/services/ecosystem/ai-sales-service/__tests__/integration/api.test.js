'use strict';
const request = require('supertest');
const { loopback } = require('../../testing/loopback');
const { createAuthServer } = require('@baalvion/auth-node');
const app = loopback(require('../../app'));
const { pool, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');

const SCHEMA = process.env.DB_SCHEMA;
const issuer = createAuthServer({ claimStyle: 'canonical', keysDir: null });

const tokenFor = (userId, roles = ['owner']) => issuer.generateAccessToken({
    userId, orgId: 'org-1', sessionId: `s-${userId}`, roles,
});

const as = (userId, roles) => {
    const header = { Authorization: `Bearer ${tokenFor(userId, roles)}` };
    return {
        get: (url) => request(app).get(`/v1${url}`).set(header),
        post: (url, body) => request(app).post(`/v1${url}`).set(header).send(body),
        put: (url, body) => request(app).put(`/v1${url}`).set(header).send(body),
    };
};

const operator = () => as('operator', ['super_admin']);
const alice = () => as('alice');
const bob = () => as('bob');
const sam = () => as('sam');

let A; let B; let project;

const upload = (who, ws, csv, extra = {}) => who.post(`/workspaces/${ws}/imports`, { filename: 'leads.csv', csv, ...extra });
const leadsOf = async (who, ws) => (await who.get(`/workspaces/${ws}/leads?pageSize=100`)).body.data.items;
const leadByPhone = async (phone) => (await leadsOf(alice(), A)).find((l) => l.phone === phone);

beforeAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await migrate({ log: () => {} });

    A = (await operator().post('/workspaces', { name: 'Developer A', ownerUserId: 'alice' })).body.data.id;
    B = (await operator().post('/workspaces', { name: 'Developer B', ownerUserId: 'bob' })).body.data.id;
    await alice().put(`/workspaces/${A}/members`, { userId: 'sam', role: 'sales' });
    project = (await alice().post(`/workspaces/${A}/projects`, { name: 'Tower One' })).body.data.id;
});

afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
});

describe('who may do what', () => {
    test('requires a token', async () => {
        expect((await request(app).get('/v1/workspaces')).status).toBe(401);
        expect((await request(app).get('/v1/workspaces').set('Authorization', 'Bearer junk')).status).toBe(401);
    });

    test('an ordinary signed-up user (token role "owner") cannot open a workspace', async () => {
        const res = await alice().post('/workspaces', { name: 'Mine', ownerUserId: 'alice' });
        expect(res.status).toBe(403);
    });

    test('lists only the caller\'s own workspaces', async () => {
        const res = await alice().get('/workspaces');
        expect(res.body.data.map((w) => w.name)).toEqual(['Developer A']);
    });

    test('another customer\'s workspace looks absent, even with a spoofed tenant header', async () => {
        const res = await bob().get(`/workspaces/${A}/leads`).set('X-Tenant-Id', A);
        expect(res.status).toBe(404);
        expect((await operator().get(`/workspaces/${A}/leads`)).status).toBe(404);
    });

    test('sales staff cannot import or manage the team', async () => {
        expect((await upload(sam(), A, 'phone\n9876500000')).status).toBe(403);
        expect((await sam().put(`/workspaces/${A}/members`, { userId: 'eve', role: 'owner' })).status).toBe(403);
    });

    test('only the owner can list the team, and only their own', async () => {
        const res = await alice().get(`/workspaces/${A}/members`);
        expect(res.body.data.map((m) => [m.userId, m.role])).toEqual([['alice', 'owner'], ['sam', 'sales']]);
        expect((await sam().get(`/workspaces/${A}/members`)).status).toBe(403);
        expect((await bob().get(`/workspaces/${A}/members`)).status).toBe(404);
        expect((await bob().get(`/workspaces/${B}/members`)).body.data.map((m) => m.userId)).toEqual(['bob']);
    });

    test('the last owner cannot be demoted', async () => {
        const res = await alice().put(`/workspaces/${A}/members`, { userId: 'alice', role: 'sales' });
        expect(res.status).toBe(409);
        expect((await alice().get('/workspaces')).body.data[0].role).toBe('owner');
    });
});

describe('importing', () => {
    const csv = [
        'name,phone,email,consent_voice,consent_date,consent_source',
        'Asha,9876500001,asha@example.com,yes,2026-01-10,site form',
        'Asha again,+91 98765 00001,,,,',
        'Vikram,,vikram@example.com,,,',
        'Broken,123,,,,',
        'Asha sibling,9876500002,asha@example.com,,,',
    ].join('\n');

    test('a preview reports the outcome and saves nothing', async () => {
        const res = await upload(alice(), A, csv, { projectId: project, dryRun: true });
        expect(res.status).toBe(200);
        expect(res.body.data.summary).toMatchObject({ total: 5, created: 3, merged: 1, rejected: 1, consentRecords: 1 });
        expect(await leadsOf(alice(), A)).toEqual([]);
    });

    test('merges duplicates, rejects unusable rows and flags look-alikes', async () => {
        const res = await upload(alice(), A, csv, { projectId: project });
        expect(res.body.data.summary).toMatchObject({ created: 3, merged: 1, rejected: 1, consentRecords: 1 });
        expect(res.body.data.rows.find((r) => r.rowNumber === 5).errors).toContain('no_usable_phone_or_email');

        const leads = await leadsOf(alice(), A);
        expect(leads).toHaveLength(3);
        const sibling = leads.find((l) => l.phone === '+919876500002');
        expect(sibling.possibleDuplicateOf).toBe((await leadByPhone('+919876500001')).id);
        expect((await leadByPhone('+919876500001')).fullName).toBe('Asha');

        const stored = await alice().get(`/workspaces/${A}/imports/${res.body.data.importId}`);
        expect(stored.body.data.rows).toHaveLength(5);
    });

    test('uploading the same file twice changes nothing', async () => {
        const res = await upload(alice(), A, csv, { projectId: project });
        expect(res.body.data.alreadyImported).toBe(true);
        expect(await leadsOf(alice(), A)).toHaveLength(3);
    });

    test('two simultaneous uploads create one lead', async () => {
        const [x, y] = await Promise.all([
            upload(alice(), A, 'phone,name\n9876500009,One'),
            upload(alice(), A, 'phone,name\n9876500009,Two'),
        ]);
        expect([x.body.data.summary.created, y.body.data.summary.created].sort()).toEqual([0, 1]);
    });

    test('the same phone number is a separate lead for another customer', async () => {
        const res = await upload(bob(), B, 'phone\n9876500001');
        expect(res.body.data.summary.created).toBe(1);
        expect(await leadsOf(bob(), B)).toHaveLength(1);
    });

    test('cannot attach leads to another customer\'s project', async () => {
        expect((await upload(bob(), B, 'phone\n9876500077', { projectId: project })).status).toBe(404);
    });

    test('explains a file it cannot read', async () => {
        const res = await upload(alice(), A, 'name\nX');
        expect(res.status).toBe(400);
        expect(res.body.error.message).toMatch(/phone or email/);
    });

    test('a wrongly encoded export gets an explanation, not a server error', async () => {
        const utf16 = Buffer.from('phone\tname\n9876543210\tA\n', 'utf16le').toString('utf8');
        for (const csv of [utf16, 'phone,name\n9876543210,A\u0000B']) {
            const res = await upload(alice(), A, csv);
            expect(res.status).toBe(400);
            expect(res.body.error.message).toMatch(/CSV UTF-8/);
        }
        expect((await alice().get(`/workspaces/${A}/leads?search=%00`)).status).toBe(400);
    });

    test('search treats wildcard characters literally', async () => {
        const res = await alice().get(`/workspaces/${A}/leads?search=%25`);
        expect(res.body.data.total).toBe(0);
    });
});

describe('consent', () => {
    const consentUrl = (id) => `/workspaces/${A}/leads/${id}/consents`;

    test('sales can record an opt-out but not a grant', async () => {
        const { id } = await leadByPhone('+919876500001');
        const grant = await sam().post(consentUrl(id), { channel: 'sms', action: 'granted', source: 'call', evidence: 'said yes' });
        expect(grant.status).toBe(403);
        const optOut = await sam().post(consentUrl(id), { channel: 'voice', action: 'withdrawn', source: 'phone call' });
        expect(optOut.status).toBe(201);
        expect(optOut.body.data.consent.voice.status).toBe('withdrawn');
        expect(optOut.body.data.consentHistory).toHaveLength(2);
    });

    test('a later spreadsheet cannot opt the person back in', async () => {
        const res = await upload(alice(), A, `phone,consent_voice,consent_date,consent_source\n9876500001,yes,${new Date().toISOString().slice(0, 10)},old list`);
        expect(res.body.data.rows[0].warnings).toContain('consent_voice_ignored_person_opted_out');
        const { id } = await leadByPhone('+919876500001');
        expect((await alice().get(`/workspaces/${A}/leads/${id}`)).body.data.consent.voice.status).toBe('withdrawn');
    });

    test('a manual re-grant needs evidence', async () => {
        const { id } = await leadByPhone('+919876500001');
        const bare = await alice().post(consentUrl(id), { channel: 'voice', action: 'granted', source: 'call' });
        expect(bare.status).toBe(400);
        const backed = await alice().post(consentUrl(id), { channel: 'voice', action: 'granted', source: 'signed form', evidence: 'form 42' });
        expect(backed.body.data.consent.voice.status).toBe('granted');
    });

    test('history cannot be edited or deleted, even in the database', async () => {
        await expect(inWorkspace(A, (c) => c.query('UPDATE consent_records SET action = \'granted\''))).rejects.toThrow(/append-only/);
        await expect(inWorkspace(A, (c) => c.query('DELETE FROM audit_events'))).rejects.toThrow(/append-only/);
    });
});

describe('row-level security for a non-superuser database role', () => {
    const ROLE = 'ai_sales_rls_test';

    beforeAll(async () => {
        await pool.query(`DO $$ BEGIN CREATE ROLE ${ROLE} NOSUPERUSER NOBYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
        await pool.query(`GRANT USAGE ON SCHEMA ${SCHEMA} TO ${ROLE}`);
        await pool.query(`GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA ${SCHEMA} TO ${ROLE}`);
    });

    afterAll(async () => {
        await pool.query(`DROP OWNED BY ${ROLE}`);
        await pool.query(`DROP ROLE ${ROLE}`);
    });

    const restricted = (tenant, sql) => inWorkspace(tenant, async (client) => {
        await client.query(`SET LOCAL ROLE ${ROLE}`);
        return (await client.query(sql)).rows;
    });

    test('sees only the current workspace without any WHERE clause', async () => {
        const rows = await restricted(B, 'SELECT DISTINCT tenant_id FROM leads');
        expect(rows).toEqual([{ tenant_id: B }]);
    });

    test('sees nothing with no workspace set', async () => {
        expect(await restricted('', 'SELECT id FROM leads')).toEqual([]);
    });

    test('cannot write into another workspace', async () => {
        await expect(restricted(B, `INSERT INTO projects (tenant_id, name, created_by) VALUES ('${A}', 'Intruder', 'x')`))
            .rejects.toThrow(/row-level security/);
    });
});
