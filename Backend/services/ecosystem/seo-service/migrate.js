'use strict';
/**
 * node migrate.js          apply pending migrations, one transaction per file
 * node migrate.js status   list applied and pending files
 */
const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('./db');
const config = require('./config/appConfig');

const DIR = path.join(__dirname, 'migrations');
const { schema } = config.db;

const files = () => fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();

async function applied(client) {
    // A login that owns the schema may not be allowed to create schemas, even when it already exists.
    const present = await client.query('SELECT 1 FROM pg_namespace WHERE nspname = $1', [schema]);
    if (!present.rowCount) await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`CREATE TABLE IF NOT EXISTS ${schema}.schema_migrations (
        id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    const { rows } = await client.query(`SELECT id FROM ${schema}.schema_migrations`);
    return new Set(rows.map((r) => r.id));
}

async function migrate({ log = console.log } = {}) {
    const client = await pool.connect();
    try {
        // Two instances starting together must not both apply the same file.
        await client.query('SELECT pg_advisory_lock(hashtext($1))', [`${schema}:migrate`]);
        const done = await applied(client);
        for (const file of files().filter((f) => !done.has(f))) {
            try {
                await client.query('BEGIN');
                await client.query(`SET LOCAL search_path TO ${schema}, public`);
                await client.query(fs.readFileSync(path.join(DIR, file), 'utf8'));
                await client.query(`INSERT INTO ${schema}.schema_migrations (id) VALUES ($1)`, [file]);
                await client.query('COMMIT');
                log(`[seo] applied ${file}`);
            } catch (err) {
                await client.query('ROLLBACK');
                throw err;
            }
        }
    } finally {
        await client.query('SELECT pg_advisory_unlock(hashtext($1))', [`${schema}:migrate`]).catch(() => {});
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

module.exports = { migrate };

if (require.main === module) {
    (process.argv[2] === 'status' ? status() : migrate())
        .then(() => pool.end())
        .catch(async (err) => {
            console.error('[seo] migration failed:', err.message);
            await pool.end().catch(() => {});
            process.exit(1);
        });
}
