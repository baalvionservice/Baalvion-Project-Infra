'use strict';
const { Pool, types } = require('pg');
const config = require('../config/appConfig');

// int8 → JS number. Credit balances and minor-unit amounts stay far below 2^53.
types.setTypeParser(20, (v) => Number(v));

const searchPath = `-c search_path=${config.db.schema},public`;

const pool = new Pool(config.db.connectionString
    ? { connectionString: config.db.connectionString, max: config.db.poolMax, options: searchPath }
    : {
        options: searchPath,
        host: config.db.host,
        port: config.db.port,
        database: config.db.name,
        user: config.db.user,
        password: config.db.password,
        max: config.db.poolMax,
        ssl: config.db.ssl ? { rejectUnauthorized: !config.db.sslInsecure, ca: config.db.sslCa || undefined } : undefined,
    });

pool.on('error', (err) => console.error('[ai] idle pg client error', err.message));

async function query(text, params) {
    return pool.query(text, params);
}

async function tx(fn) {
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

module.exports = { pool, query, tx, schema: config.db.schema };
