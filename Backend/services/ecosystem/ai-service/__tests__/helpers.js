'use strict';
const db = require('../db/pool');
const store = require('../registry/store');
const providers = require('../service/providers');

// The suites were written against fixed allotments. Pinning them here keeps every test independent of
// the figures the shipped defaults happen to carry; credit_allotments.test.js checks those figures.
async function pinAllotments() {
    for (const [code, credits] of [['free', 30], ['creator', 600], ['pro', 2000], ['business', 7000]]) {
        await db.query('UPDATE plans SET monthly_credits = $2 WHERE code = $1', [code, credits]);
    }
    for (const [code, credits] of [['pack_500', 500], ['pack_2000', 2000], ['pack_6000', 6000]]) {
        await db.query('UPDATE credit_packs SET credits = $2 WHERE code = $1', [code, credits]);
    }
}

async function resetSchema() {
    await db.pool.query(`DROP SCHEMA IF EXISTS ${db.schema} CASCADE`);
    await require('../migrate').up({ quiet: true });
    await pinAllotments();
    // The API suites exercise the developer API, which ships closed.
    await db.query("INSERT INTO settings (key, value) VALUES ('developer_api_open', 'true') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value");
    // Existing suites start many generations per person; the abuse suite sets its own limits.
    await db.query("INSERT INTO settings (key, value) VALUES ('generation_limits', '{\"free\":{\"daily\":0,\"monthly\":0},\"paid\":{\"daily\":0,\"monthly\":0}}') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value");
    require('../service/settings').invalidate();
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
