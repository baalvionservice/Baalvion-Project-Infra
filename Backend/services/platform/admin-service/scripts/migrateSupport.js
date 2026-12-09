'use strict';
/**
 * Explicit migration command for the support desk (003 baseline + 010 multi-brand).
 *
 * The service never changes the schema while serving requests; this is the only thing that
 * does. Nothing runs unless the operator types it.
 *
 *   node scripts/migrateSupport.js --status
 *       Read-only. Reports which tables/columns are missing. Exit 0 = ready, 2 = not migrated.
 *
 *   node scripts/migrateSupport.js --dry-run
 *       Runs the migration inside a transaction and ROLLS BACK. Proves it would succeed on
 *       this database, changes nothing.
 *
 *   node scripts/migrateSupport.js --apply --confirm-database <name>
 *       Applies in ONE transaction (all or nothing). <name> must equal the database you are
 *       connected to, so a wrong DATABASE_URL in your shell cannot hit the wrong database.
 *
 *   node scripts/migrateSupport.js --grant-to <role> --confirm-database <name>
 *       For a service that connects as a role that does NOT own the tables: grants that role what
 *       the desk needs and nothing more (history is insert and read only). Run as the owner.
 *
 *   node scripts/migrateSupport.js --rollback --confirm-database <name> --i-have-a-backup
 *       DESTRUCTIVE undo of 010 (see migrations/010_support_multibrand.down.sql).
 *
 * Connection: DATABASE_URL, or DB_HOST / DB_PORT / DB_NAME / DB_USER / DB_PASSWORD (no default
 * password). Backup + rollback procedure: docs/support/MIGRATION_RUNBOOK.md.
 *
 * Locks: DDL takes brief locks on admin.support_* tables. lock_timeout is 5s so that, if the
 * table is busy, the migration FAILS (and rolls back) instead of queueing behind traffic.
 */
const fs = require('fs');
const path = require('path');
const { missing, roleReport, REQUIRED_COLUMNS } = require('../service/supportSchema');

const MIG = path.join(__dirname, '..', 'migrations');
const FILES_UP = ['003_support.sql', '010_support_multibrand.sql'];
const FILE_DOWN = '010_support_multibrand.down.sql';
const read = (f) => fs.readFileSync(path.join(MIG, f), 'utf8');

const q = (client) => async (sql, params) => (await client.query(sql, params)).rows;

async function status(client) {
    return missing(q(client));
}

/** Apply the migration on `client` (a connected pg Client). All-or-nothing. */
async function apply(client, { dryRun = false } = {}) {
    const before = await status(client);
    const role = await roleReport(q(client));
    // As a blocked role the data back-fill would see no rows and the "success" would be false.
    if (role.problem) throw new Error(`Refusing to migrate: ${role.problem}. Run the migration as the table owner or a superuser.`);
    await client.query('BEGIN');
    try {
        await client.query("SET LOCAL lock_timeout = '5s'");
        for (const f of FILES_UP) await client.query(read(f));
        const after = await missing(q(client)); // inside the transaction: sees the new objects
        if (after.length) throw new Error(`migration finished but these are still missing: ${after.join(', ')}`);
        await client.query(dryRun ? 'ROLLBACK' : 'COMMIT');
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    }
    return { before, dryRun };
}

async function rollback(client) {
    await client.query('BEGIN');
    try {
        await client.query("SET LOCAL lock_timeout = '5s'");
        await client.query(read(FILE_DOWN));
        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    }
}

/** Least-privilege grants for a runtime role that is not the table owner. All-or-nothing. */
async function grant(client, roleName) {
    if (!/^[a-z_][a-z0-9_]{0,62}$/.test(String(roleName || ''))) throw new Error('--grant-to needs a plain lower-case role name');
    const [found] = (await client.query('SELECT rolsuper FROM pg_roles WHERE rolname = $1', [roleName])).rows;
    if (!found) throw new Error(`Role "${roleName}" does not exist`);
    const tables = Object.keys(REQUIRED_COLUMNS).filter((t) => t !== 'support_activity').map((t) => `admin.${t}`).join(', ');
    await client.query('BEGIN');
    try {
        await client.query(`GRANT USAGE ON SCHEMA admin TO ${roleName}`);
        await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ${tables} TO ${roleName}`);
        await client.query(`REVOKE ALL ON admin.support_activity FROM ${roleName}`);
        await client.query(`GRANT SELECT, INSERT ON admin.support_activity TO ${roleName}`);
        await client.query(`GRANT USAGE, SELECT ON SEQUENCE admin.support_ticket_seq, admin.support_activity_id_seq TO ${roleName}`);
        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    }
}

function connectionConfig(env = process.env) {
    if (env.DATABASE_URL) return { connectionString: env.DATABASE_URL };
    if (!env.DB_PASSWORD) throw new Error('Set DATABASE_URL, or DB_HOST/DB_NAME/DB_USER with DB_PASSWORD (there is no default password)');
    return {
        host: env.DB_HOST || 'localhost', port: parseInt(env.DB_PORT || '5432', 10),
        database: env.DB_NAME || 'baalvion_db', user: env.DB_USER || 'baalvion', password: env.DB_PASSWORD,
    };
}

function parseArgs(argv) {
    const a = { mode: null, confirm: null, backup: false };
    for (let i = 0; i < argv.length; i++) {
        const k = argv[i];
        if (k === '--status') a.mode = 'status';
        else if (k === '--dry-run') a.mode = 'dry-run';
        else if (k === '--apply') a.mode = 'apply';
        else if (k === '--rollback') a.mode = 'rollback';
        else if (k === '--grant-to') { a.mode = 'grant'; a.role = argv[++i]; }
        else if (k === '--confirm-database') a.confirm = argv[++i];
        else if (k === '--i-have-a-backup') a.backup = true;
        else throw new Error(`Unknown argument: ${k}`);
    }
    if (!a.mode) throw new Error('Choose one of: --status | --dry-run | --apply | --grant-to <role> | --rollback');
    return a;
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const { Client } = require('pg');
    const client = new Client(connectionConfig());
    await client.connect();
    try {
        const [{ db, usr, host }] = (await client.query(
            "SELECT current_database() AS db, current_user AS usr, COALESCE(inet_server_addr()::text, 'local') AS host")).rows;
        console.log(`Target: database "${db}" as "${usr}" (server ${host})`);

        if (args.mode === 'status') {
            const absent = await status(client);
            const role = await roleReport(q(client));
            console.log(`Role: superuser=${role.superuser} bypassrls=${role.bypassRls} row-level-security=${role.rls} can-alter-history=${role.superuser || role.ownsHistory}`);
            if (role.problem) console.log(`Role PROBLEM: ${role.problem}`);
            if (!absent.length) { console.log('Support schema: READY'); return role.problem ? 3 : 0; }
            console.log('Support schema: NOT MIGRATED. Missing:\n  - ' + absent.join('\n  - '));
            return 2;
        }
        if (args.mode === 'dry-run') {
            await apply(client, { dryRun: true });
            console.log('Dry run OK: the migration would succeed. Nothing was changed (rolled back).');
            return 0;
        }
        if (args.confirm !== db) {
            throw new Error(`Refusing: pass --confirm-database ${db} to confirm you mean THIS database (got ${args.confirm || 'nothing'}).`);
        }
        if (args.mode === 'apply') {
            const { before } = await apply(client);
            console.log(before.length ? `Applied. Previously missing: ${before.length} object(s).` : 'Applied (schema was already complete; nothing to change).');
            return 0;
        }
        if (args.mode === 'grant') {
            await grant(client, args.role);
            console.log(`Granted desk privileges to "${args.role}" (history: read and insert only).`);
            return 0;
        }
        if (args.mode === 'rollback') {
            if (!args.backup) throw new Error('Refusing: rollback deletes support data. Take a backup, then pass --i-have-a-backup.');
            await rollback(client);
            console.log('Rolled back migration 010. Multi-brand support tables/columns were removed.');
            return 0;
        }
        return 1;
    } finally {
        await client.end();
    }
}

if (require.main === module) {
    main().then((code) => process.exit(code), (err) => { console.error(`ERROR: ${err.message}`); process.exit(1); });
}

module.exports = { apply, rollback, status, grant, parseArgs, connectionConfig, FILES_UP };
