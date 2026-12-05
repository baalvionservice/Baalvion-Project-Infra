'use strict';
const { AsyncLocalStorage } = require('node:async_hooks');
const { Pool } = require('pg');
const { buildPgPoolSsl } = require('@baalvion/auth-node');
const config = require('./config/appConfig');

const pool = new Pool({
    host: config.db.host,
    port: config.db.port,
    database: config.db.database,
    user: config.db.user,
    password: config.db.password,
    ssl: buildPgPoolSsl(),
    max: 10,
    options: `-c search_path=${config.db.schema},public`,
});

// An idle connection dies when the database restarts. Without a listener that ends the process;
// the pool opens a new connection on the next query.
pool.on('error', (err) => console.error('[seo] database connection lost', err.code || err.name));

// Row-level security applies to this role even when the service connects as a superuser.
const TENANT_ROLE = `${config.db.schema}_tenant`;
const scope = new AsyncLocalStorage();

/** Runs fn with every query() and transaction() inside it limited to one workspace. */
const inWorkspace = (workspace, fn) => scope.run({ id: workspace.id, internal: workspace.internal }, fn);

function currentWorkspace() {
    const workspace = scope.getStore();
    // Failing here is the point: tenant data is never read without saying whose it is.
    if (!workspace) throw new Error('No workspace selected for this query');
    return workspace;
}

async function run(prepare, fn) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await prepare(client);
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

/** A transaction that can only see the current workspace. */
async function transaction(fn) {
    const { id } = currentWorkspace();
    return run(async (client) => {
        await client.query(`SET LOCAL ROLE ${TENANT_ROLE}`);
        await client.query("SELECT set_config('seo.workspace', $1, true)", [id]);
    }, fn);
}

const query = async (text, values) => transaction((client) => client.query(text, values));

/** Across all workspaces: sign-in, invitations, the audit queue and spending totals only. */
const systemTransaction = (fn) => run(async () => {}, fn);

module.exports = { pool, query, transaction, systemTransaction, inWorkspace, currentWorkspace };
