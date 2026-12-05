'use strict';
const { pool, systemTransaction, currentWorkspace } = require('../db');
const config = require('../config/appConfig');
const { conflict, forbidden } = require('../utils/errors');

/** Everything a person belongs to, the company workspace first. */
const forUser = async (userId) => (await pool.query(
    `SELECT w.id, w.name, w.internal, w.plan_until AS "planUntil", m.role FROM members m JOIN workspaces w ON w.id = m.workspace_id
     WHERE m.user_id = $1 AND m.active ORDER BY w.internal DESC, w.created_at`, [userId],
)).rows;

const company = async () => (await pool.query('SELECT id, name, internal FROM workspaces WHERE internal')).rows[0];

/** A new customer starts with a small free allowance and no paid lookups. */
async function create(name, { userId, email }) {
    if (!email) throw forbidden('Confirm your email address first.');
    return systemTransaction(async (db) => {
        await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`workspace:${userId}`]);
        const owned = await db.query('SELECT count(*)::int AS n FROM workspaces WHERE created_by = $1', [userId]);
        if (owned.rows[0].n >= config.signup.perPerson) throw conflict('You already have a workspace.');
        const { sites, pages, auditsPerDay, leadsPerMonth } = config.signup;
        const { rows } = await db.query(
            `INSERT INTO workspaces (name, max_sites, max_pages, audits_daily, leads_monthly, paid_daily, ai_daily, created_by)
             VALUES ($1, $2, $3, $4, $5, 0, 0, $6) RETURNING id, name, internal`,
            [name, sites, pages, auditsPerDay, leadsPerMonth, userId],
        );
        await db.query("INSERT INTO members (workspace_id, user_id, email, role) VALUES ($1, $2, lower($3), 'admin')", [rows[0].id, userId, email]);
        return { ...rows[0], role: 'admin' };
    });
}

/** The company's Google and Bing keys read the company's properties, so no customer may use them. */
function requireInternal() {
    if (!currentWorkspace().internal) throw forbidden('Connecting your own Google and Bing accounts is not available yet.');
}

module.exports = { forUser, company, create, requireInternal };
