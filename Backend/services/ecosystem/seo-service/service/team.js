'use strict';
const { createHash, randomBytes } = require('node:crypto');
const { pool, transaction } = require('../db');
const config = require('../config/appConfig');
const { badRequest, conflict, forbidden, notFound } = require('../utils/errors');

const hash = (token) => createHash('sha256').update(token).digest('hex');
const COLUMNS = 'user_id AS "userId", email, role, active, joined_at AS "joinedAt"';

const find = async (userId) => (await pool.query(`SELECT ${COLUMNS} FROM members WHERE user_id = $1`, [userId])).rows[0] || null;

const members = async () => (await pool.query(`SELECT ${COLUMNS} FROM members ORDER BY active DESC, lower(email)`)).rows;

const invitations = async () => (await pool.query(
    `SELECT id, email, role, expires_at AS "expiresAt" FROM invitations WHERE used_at IS NULL AND expires_at > now() ORDER BY created_at DESC`,
)).rows;

/** The link is shown once and only its hash is kept. A new link for an address replaces the old one. */
async function invite({ email, role }, createdBy) {
    const token = randomBytes(32).toString('base64url');
    return transaction(async (db) => {
        await db.query('DELETE FROM invitations WHERE lower(email) = lower($1) AND used_at IS NULL', [email]);
        const { rows } = await db.query(
            `INSERT INTO invitations (email, role, token_hash, created_by, expires_at)
             VALUES (lower($1), $2, $3, $4, now() + make_interval(days => $5)) RETURNING id, email, role, expires_at AS "expiresAt"`,
            [email, role, hash(token), createdBy, config.inviteDays],
        );
        return { ...rows[0], token };
    });
}

async function cancel(id) {
    const { rowCount } = await pool.query('DELETE FROM invitations WHERE id = $1 AND used_at IS NULL', [id]);
    if (!rowCount) throw notFound('Invitation');
    return { removed: true };
}

/** A link works only for the account that signs in with the invited email address. */
async function accept(token, { userId, email }) {
    return transaction(async (db) => {
        const { rows } = await db.query(
            'SELECT id, email, role FROM invitations WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() FOR UPDATE',
            [hash(token)],
        );
        const invitation = rows[0];
        if (!invitation) throw badRequest('This invitation has expired or was already used. Ask for a new one.');
        if (!email || email.toLowerCase() !== invitation.email) throw forbidden('This invitation is for a different email address. Sign in with that one.');
        const joined = await db.query(
            `INSERT INTO members (user_id, email, role) VALUES ($1, $2, $3)
             ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email, role = EXCLUDED.role, active = true RETURNING ${COLUMNS}`,
            [userId, invitation.email, invitation.role],
        );
        await db.query('UPDATE invitations SET used_at = now() WHERE id = $1', [invitation.id]);
        return joined.rows[0];
    });
}

/** Platform staff are admins by role; keeping a row lets issues be assigned to them. */
async function rememberOperator(userId, email) {
    if (!email) return;
    await pool.query(
        `INSERT INTO members (user_id, email, role) VALUES ($1, lower($2), 'admin')
         ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email, role = 'admin', active = true`,
        [userId, email],
    );
}

async function change(userId, changes, actorId) {
    if (userId === actorId) throw conflict('You cannot change your own access. Ask another admin.');
    const { rows } = await pool.query(
        `UPDATE members SET role = COALESCE($2, role), active = COALESCE($3, active) WHERE user_id = $1 RETURNING ${COLUMNS}`,
        [userId, changes.role ?? null, changes.active ?? null],
    );
    if (!rows[0]) throw notFound('Member');
    return rows[0];
}

module.exports = { find, members, invitations, invite, cancel, accept, change, rememberOperator };
