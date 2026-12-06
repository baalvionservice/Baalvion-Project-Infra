'use strict';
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

async function transaction(settings, fn) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        for (const [key, value] of Object.entries(settings)) {
            await client.query('SELECT set_config($1, $2, true)', [key, value]);
        }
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

/** Runs fn inside one workspace: row-level security shows that workspace's rows only. */
const inWorkspace = (tenantId, fn) => transaction({ 'app.current_tenant': tenantId }, fn);

/** For the one question asked before a workspace is chosen: which ones am I in? */
const asUser = (userId, fn) => transaction({ 'app.current_user': userId }, fn);

module.exports = { pool, transaction, inWorkspace, asUser };
