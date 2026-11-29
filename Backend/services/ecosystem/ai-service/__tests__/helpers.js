'use strict';
const db = require('../db/pool');

async function resetSchema() {
    await db.pool.query(`DROP SCHEMA IF EXISTS ${db.schema} CASCADE`);
    await require('../migrate').up({ quiet: true });
}

async function makeUser(subject = `sub-${Math.random().toString(36).slice(2)}`) {
    const { rows } = await db.query('INSERT INTO users (platform_subject) VALUES ($1) RETURNING id', [subject]);
    return rows[0].id;
}

module.exports = { db, resetSchema, makeUser };
