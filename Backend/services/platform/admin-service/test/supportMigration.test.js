'use strict';
// Migration tests for the support desk, against a REAL Postgres holding an OLD-FORMAT database
// (only 003_support.sql applied, with a legacy ticket in it).
//
//   SUPPORT_MIGRATION_TEST_DATABASE_URL=postgres://support_test_app:support_test_pw@127.0.0.1:55432/bv_support_migtest \
//     node --test test/supportMigration.test.js
//
// The database name MUST start with "bv_support_migtest": the suite drops the `admin` schema.
// It is a different database from supportDesk.integration.test.js because node:test runs files
// in parallel and both suites rebuild their schema. Skipped when the variable is not set.
//
// Proves: (1) the service never migrates by itself, (2) the explicit command works on an old
// database, is atomic, idempotent and lock-polite, (3) its safety interlocks, (4) rollback.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');

const URL_ = process.env.SUPPORT_MIGRATION_TEST_DATABASE_URL;
const DB_NAME = URL_ && (URL_.match(/\/([^/?]+)(\?.*)?$/) || [])[1];
const SKIP = !URL_ ? 'set SUPPORT_MIGRATION_TEST_DATABASE_URL to run' : (/^bv_support_migtest/.test(DB_NAME) ? false : 'refusing: database name must start with bv_support_migtest');
const T = (name, fn) => test(name, { skip: SKIP }, fn);

const stub = (rel, exports) => { const p = require.resolve(rel); require.cache[p] = { id: p, filename: p, loaded: true, exports }; };
const noop = () => {};
const SCRIPT = path.join(__dirname, '..', 'scripts', 'migrateSupport.js');
const cli = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { env: { ...process.env, DATABASE_URL: URL_ }, encoding: 'utf8' });

let Client; let c; let migrate; let svc; let sequelize;
const q = async (sql, p) => (await c.query(sql, p)).rows;
const exists = async (rel) => (await q('SELECT to_regclass($1) IS NOT NULL AS ok', [rel]))[0].ok;
const hasColumn = async (table, col) => (await q("SELECT 1 FROM information_schema.columns WHERE table_schema='admin' AND table_name=$1 AND column_name=$2", [table, col])).length > 0;

const LEGACY_ASSIGNEE = '00000000-0000-4000-8000-000000000009';
async function freshLegacyDatabase() {
    await c.query('DROP SCHEMA IF EXISTS admin CASCADE');
    await c.query(fs.readFileSync(path.join(__dirname, '..', 'migrations', '003_support.sql'), 'utf8'));
    await c.query(`INSERT INTO admin.support_tickets (ticket_number, subject, requester_email, requester_name, assignee_id)
                   VALUES ('T-LEGACY-1', 'Old ticket', 'Legacy@Example.TEST', 'Old Customer', '${LEGACY_ASSIGNEE}')`);
    await c.query(`INSERT INTO admin.support_messages (ticket_id, author_type, body)
                   SELECT id, 'customer', 'old message' FROM admin.support_tickets WHERE ticket_number = 'T-LEGACY-1'`);
}

test.before(async () => {
    if (SKIP) return;
    ({ Client } = require('pg'));
    c = new Client({ connectionString: URL_ });
    await c.connect();
    migrate = require('../scripts/migrateSupport');
    const { Sequelize } = require('sequelize');
    sequelize = new Sequelize(URL_, { logging: false });
    stub('../utils/logger', { info: noop, warn: noop, error: noop, debug: noop });
    stub('../utils/eventBus', { publish: async () => {} });
    stub('../utils/mailer', { sendMail: async () => ({}), sendMailSafe: async () => ({}), sendSupportMailSafe: async () => ({ delivered: true }) });
    stub('../models', { sequelize, Sequelize });
    svc = require('../service/supportService');
});
test.after(async () => { if (c) await c.end(); if (sequelize) await sequelize.close(); });

T('the service never migrates: on an old database every desk call is a clear 503 and nothing is created', async () => {
    await freshLegacyDatabase();
    await assert.rejects(svc.ensureSchema(), (e) => { assert.equal(e.statusCode, 503); assert.equal(e.code, 'SUPPORT_SCHEMA_NOT_MIGRATED'); assert.match(e.message, /MIGRATION_RUNBOOK/); return true; });
    await assert.rejects(svc.getStats({ role: 'platform_admin', all: true, siteIds: [], userId: 'x' }), (e) => e.statusCode === 503);
    assert.equal(await exists('admin.support_agents'), false, 'a request must not create tables');
    assert.equal(await hasColumn('support_tickets', 'site_id'), false, 'a request must not alter tables');
    assert.equal(await exists('admin.support_ticket_seq'), false);
});

T('--status reports what is missing (exit 2) on an old database', async () => {
    const r = cli('--status');
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stdout, /NOT MIGRATED/);
    assert.match(r.stdout, /admin\.support_agents/);
    assert.match(r.stdout, /access_epoch/);
});

T('--dry-run proves the migration would work and changes nothing', async () => {
    const r = cli('--dry-run');
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.match(r.stdout, /Dry run OK/);
    assert.equal(await exists('admin.support_agents'), false);
    assert.equal(await hasColumn('support_tickets', 'access_epoch'), false);
});

T('safety interlocks: apply needs the database name; rollback needs the backup flag', async () => {
    let r = cli('--apply');
    assert.equal(r.status, 1); assert.match(r.stderr, /--confirm-database/);
    r = cli('--apply', '--confirm-database', 'baalvion_db');
    assert.equal(r.status, 1); assert.match(r.stderr, /Refusing/);
    r = cli('--rollback', '--confirm-database', DB_NAME);
    assert.equal(r.status, 1); assert.match(r.stderr, /backup/i);
    r = cli('--bogus');
    assert.equal(r.status, 1);
    r = cli();
    assert.equal(r.status, 1);
    assert.equal(await exists('admin.support_agents'), false, 'none of the refused commands changed anything');
});

T('apply is all-or-nothing: a failure part-way leaves the database exactly as it was', async () => {
    await freshLegacyDatabase();
    // A table of the same name but a shape the migration cannot build on (no primary key), so
    // the foreign key in support_agent_sites fails AFTER the ticket columns were already added.
    await c.query('CREATE TABLE admin.support_agents (user_id uuid)');
    await assert.rejects(migrate.apply(c), /unique constraint|no unique|foreign key/i);
    assert.equal(await hasColumn('support_tickets', 'site_id'), false, 'earlier statements were rolled back');
    assert.equal(await exists('admin.support_ticket_seq'), false);
    assert.equal(await exists('admin.support_activity'), false);
    assert.equal((await q("SELECT COUNT(*)::int AS n FROM admin.support_tickets"))[0].n, 1, 'data untouched');
    await c.query('DROP TABLE admin.support_agents');
});

T('apply does not queue behind a busy table: it fails fast on the lock timeout and changes nothing', async () => {
    await freshLegacyDatabase();
    const holder = new Client({ connectionString: URL_ });
    await holder.connect();
    try {
        await holder.query('BEGIN');
        await holder.query('LOCK TABLE admin.support_tickets IN ACCESS EXCLUSIVE MODE');
        const t0 = Date.now();
        await assert.rejects(migrate.apply(c), /lock timeout|canceling statement/i);
        const took = Date.now() - t0;
        assert.ok(took >= 4000 && took < 15000, `gave up after about 5s, took ${took}ms`);
    } finally { await holder.query('ROLLBACK'); await holder.end(); }
    assert.equal(await hasColumn('support_tickets', 'site_id'), false);
});

T('apply (the real command) migrates an OLD-FORMAT database and keeps the legacy ticket', async () => {
    await freshLegacyDatabase();
    const r = cli('--apply', '--confirm-database', DB_NAME);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.match(r.stdout, /Applied/);
    assert.equal(cli('--status').status, 0);
    const [t] = await q("SELECT site_id, requester_email_norm, escalation_level, access_epoch, anonymized_at FROM admin.support_tickets WHERE ticket_number = 'T-LEGACY-1'");
    assert.equal(t.site_id, null, 'legacy ticket is un-branded (visible to all-sites staff only)');
    assert.equal(t.requester_email_norm, 'legacy@example.test', 'normalised email was backfilled');
    assert.equal(t.escalation_level, 0); assert.equal(t.access_epoch, 0); assert.equal(t.anonymized_at, null);
    assert.equal((await q("SELECT COUNT(*)::int AS n FROM admin.support_messages"))[0].n, 1, 'message kept');
    // the 003 user-id columns were UUID; auth.users.id is BIGINT
    const types = await q("SELECT DISTINCT data_type FROM information_schema.columns WHERE table_schema = 'admin' AND column_name IN ('requester_user_id','assignee_id','author_id')");
    assert.deepEqual(types.map((r) => r.data_type), ['text']);
    assert.equal((await q("SELECT assignee_id FROM admin.support_tickets WHERE ticket_number = 'T-LEGACY-1'"))[0].assignee_id, LEGACY_ASSIGNEE, 'old value kept exactly');
    await q("UPDATE admin.support_tickets SET assignee_id = '42', requester_user_id = '7' WHERE ticket_number = 'T-LEGACY-1'");
    await svc.ensureSchema(); // the service is satisfied now, with no change by it
});

T('apply is idempotent: running it again succeeds and changes nothing', async () => {
    const before = (await q("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='admin' ORDER BY 1,2")).length;
    const r = cli('--apply', '--confirm-database', DB_NAME);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.match(r.stdout, /already complete/);
    const after = (await q("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='admin' ORDER BY 1,2")).length;
    assert.equal(after, before);
});

T('the history table is protected against UPDATE, DELETE and TRUNCATE once migrated', async () => {
    await c.query("INSERT INTO admin.support_activity (actor_type, action) VALUES ('system', 'test')");
    await assert.rejects(c.query("UPDATE admin.support_activity SET action = 'x'"), /append-only/);
    await assert.rejects(c.query('DELETE FROM admin.support_activity'), /append-only/);
    await assert.rejects(c.query('TRUNCATE admin.support_activity'), /append-only/);
});

T('rollback removes the multi-brand objects, keeps the original tickets, and the migration can be re-applied', async () => {
    const r = cli('--rollback', '--confirm-database', DB_NAME, '--i-have-a-backup');
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.equal(cli('--status').status, 2);
    for (const rel of ['admin.support_agents', 'admin.support_agent_sites', 'admin.support_site_settings', 'admin.support_activity', 'admin.support_feedback', 'admin.support_inbound_emails', 'admin.support_ticket_seq']) {
        assert.equal(await exists(rel), false, `${rel} should be gone`);
    }
    for (const col of ['site_id', 'access_epoch', 'escalation_level', 'anonymized_at']) assert.equal(await hasColumn('support_tickets', col), false, col);
    const [t] = await q("SELECT subject, requester_email FROM admin.support_tickets WHERE ticket_number = 'T-LEGACY-1'");
    assert.equal(t.subject, 'Old ticket'); assert.equal(t.requester_email, 'Legacy@Example.TEST');
    assert.equal((await q('SELECT COUNT(*)::int AS n FROM admin.support_messages'))[0].n, 1);
    const again = cli('--apply', '--confirm-database', DB_NAME);
    assert.equal(again.status, 0, again.stderr + again.stdout);
    assert.equal(cli('--status').status, 0);
});
