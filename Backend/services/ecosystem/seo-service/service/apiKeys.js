'use strict';
const { createHash, randomBytes } = require('node:crypto');
const { pool, query, transaction, currentWorkspace } = require('../db');
const config = require('../config/appConfig');
const { conflict, forbidden, notFound } = require('../utils/errors');

const MAX_KEYS = 10;
const SHAPE = /^rk_[A-Za-z0-9_-]{43}$/;
const hash = (token) => createHash('sha256').update(token).digest('hex');

// Software access comes with a paid plan; the company's own workspace has it too.
const INCLUDED = "(w.internal OR (w.plan <> 'free' AND w.plan_until > now()))";

const included = async () => (await query(`SELECT ${INCLUDED} AS yes FROM workspaces w WHERE w.id = $1`, [currentWorkspace().id])).rows[0].yes;

async function list() {
    const { rows } = await query(
        `SELECT id, name, starts, created_at AS "createdAt", last_used_at AS "lastUsedAt" FROM api_keys WHERE revoked_at IS NULL ORDER BY created_at DESC`,
    );
    return { included: await included(), items: rows };
}

/** The key is shown once. */
async function create(name, userId) {
    if (!(await included())) throw forbidden('Software access comes with a paid plan.');
    const token = `rk_${randomBytes(32).toString('base64url')}`;
    await transaction(async (db) => {
        await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`keys:${currentWorkspace().id}`]);
        const { rows: [n] } = await db.query('SELECT count(*)::int AS n FROM api_keys WHERE revoked_at IS NULL');
        if (n.n >= MAX_KEYS) throw conflict(`A workspace can have ${MAX_KEYS} keys. Remove one first.`);
        await db.query('INSERT INTO api_keys (name, starts, key_hash, created_by) VALUES ($1, $2, $3, $4)', [name, token.slice(0, 8), hash(token), userId]);
    });
    return { token };
}

async function revoke(id) {
    const { rowCount } = await query('UPDATE api_keys SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [id]);
    if (!rowCount) throw notFound('Key');
    return { removed: true };
}

/** The workspace a presented key opens, or null. */
async function open(token) {
    if (!SHAPE.test(token)) return null;
    const { rows } = await pool.query(
        `UPDATE api_keys k SET last_used_at = now() FROM workspaces w
         WHERE k.key_hash = $1 AND k.revoked_at IS NULL AND w.id = k.workspace_id AND ${INCLUDED} AND (w.internal OR NOT $2::boolean)
         RETURNING k.id AS "keyId", w.id, w.internal`, [hash(token), config.adminOnly],
    );
    return rows[0] || null;
}

module.exports = { list, create, revoke, open };
