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

async function transaction(fn) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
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

module.exports = { pool, transaction };
