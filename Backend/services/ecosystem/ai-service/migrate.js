'use strict';
// node migrate.js          apply pending migrations, one transaction per file
// node migrate.js status   list applied vs pending
//
// Files are written against the `ai` schema name. When DB_SCHEMA differs (tests use ai_test)
// the qualifier is rewritten, so the same SQL builds an isolated copy.
const fs = require('node:fs');
const path = require('node:path');
const { pool, schema } = require('./db/pool');

const DIR = path.join(__dirname, 'migrations');

const files = () => fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
const load = (f) => {
    const sql = fs.readFileSync(path.join(DIR, f), 'utf8');
    return schema === 'ai' ? sql : sql.replace(/\bai\./g, `${schema}.`);
};

async function applied(client) {
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${schema}`);
    await client.query(`CREATE TABLE IF NOT EXISTS ${schema}.schema_migrations (
        id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    const { rows } = await client.query(`SELECT id FROM ${schema}.schema_migrations`);
    return new Set(rows.map((r) => r.id));
}

async function up({ quiet = false } = {}) {
    const client = await pool.connect();
    try {
        // Two migrators racing on a fresh deploy would both see the same pending set.
        await client.query('SELECT pg_advisory_lock(hashtext($1))', [`migrate:${schema}`]);
        const done = await applied(client);
        for (const f of files().filter((x) => !done.has(x))) {
            await client.query('BEGIN');
            try {
                await client.query(load(f));
                await client.query(`INSERT INTO ${schema}.schema_migrations (id) VALUES ($1)`, [f]);
                await client.query('COMMIT');
                if (!quiet) console.log(`[ai] applied ${f}`);
            } catch (err) {
                await client.query('ROLLBACK');
                throw new Error(`${f}: ${err.message}`, { cause: err });
            }
        }
        // Adds any model the registry gained since the last deploy; never changes existing rows.
        const added = await require('./registry/seed').apply(client, schema);
        if (added && !quiet) console.log(`[ai] registered ${added} models`);
    } finally {
        await client.query('SELECT pg_advisory_unlock(hashtext($1))', [`migrate:${schema}`]).catch(() => {});
        client.release();
    }
}

async function status() {
    const client = await pool.connect();
    try {
        const done = await applied(client);
        for (const f of files()) console.log(`${done.has(f) ? 'applied' : 'pending'}  ${f}`);
    } finally {
        client.release();
    }
}

module.exports = { up };

if (require.main === module) {
    (process.argv[2] === 'status' ? status() : up())
        .then(() => pool.end())
        .catch(async (err) => {
            console.error('[ai] migration failed:', err.message);
            await pool.end().catch(() => {});
            process.exit(1);
        });
}
