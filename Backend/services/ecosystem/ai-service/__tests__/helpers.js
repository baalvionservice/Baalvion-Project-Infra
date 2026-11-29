'use strict';
const db = require('../db/pool');
const store = require('../registry/store');
const providers = require('../service/providers');

async function resetSchema() {
    await db.pool.query(`DROP SCHEMA IF EXISTS ${db.schema} CASCADE`);
    await require('../migrate').up({ quiet: true });
    store.invalidate();
    providers.invalidate();
}

// What an owner does before launch: record permission for each provider and prove each model.
async function openForCustomers() {
    await db.query("UPDATE providers SET allow_testing = true, allow_app = true, allow_api = true, permission_note = 'test fixture'");
    await db.query("UPDATE models SET verified_at = now(), commercial_use = 'permitted'");
    store.invalidate();
    providers.invalidate();
}

async function makeUser(subject = `sub-${Math.random().toString(36).slice(2)}`) {
    const { rows } = await db.query('INSERT INTO users (platform_subject) VALUES ($1) RETURNING id', [subject]);
    return rows[0].id;
}

module.exports = { db, store, providers, resetSchema, openForCustomers, makeUser };
