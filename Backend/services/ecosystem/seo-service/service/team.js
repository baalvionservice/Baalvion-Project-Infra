'use strict';
const { createHash, randomBytes } = require('node:crypto');
const { pool, query, transaction, systemTransaction } = require('../db');
const config = require('../config/appConfig');
const { badRequest, conflict, forbidden, notFound } = require('../utils/errors');
const { currentWorkspace } = require('../db');

const hash = (token) => createHash('sha256').update(token).digest('hex');
const COLUMNS = 'user_id AS "userId", email, role, active, joined_at AS "joinedAt"';

const members = async () => (await query(
    `SELECT ${COLUMNS}, COALESCE((SELECT json_agg(ms.site_id) FROM member_sites ms WHERE ms.user_id = members.user_id), '[]'::json) AS "siteIds"
     FROM members ORDER BY active DESC, lower(email)`,
)).rows;

const invitations = async () => (await query(
    `SELECT id, email, role, expires_at AS "expiresAt" FROM invitations WHERE used_at IS NULL AND expires_at > now() ORDER BY created_at DESC`,
)).rows;

/** The link is shown once and only its hash is kept. A new link for an address replaces the old one. */
async function invite({ email, role, siteIds = [] }, createdBy) {
    const token = randomBytes(32).toString('base64url');
    if (role === 'client') await allowClients(siteIds);
    return transaction(async (db) => {
        await db.query('DELETE FROM invitations WHERE lower(email) = lower($1) AND used_at IS NULL', [email]);
        const { rows } = await db.query(
            `INSERT INTO invitations (email, role, token_hash, created_by, expires_at, site_ids)
             VALUES (lower($1), $2, $3, $4, now() + make_interval(days => $5), $6::uuid[]) RETURNING id, email, role, expires_at AS "expiresAt"`,
            [email, role, hash(token), createdBy, config.inviteDays, role === 'client' ? siteIds : []],
        );
        return { ...rows[0], token };
    });
}

async function cancel(id) {
    const { rowCount } = await query('DELETE FROM invitations WHERE id = $1 AND used_at IS NULL', [id]);
    if (!rowCount) throw notFound('Invitation');
    return { removed: true };
}

/** Clients come with a paid plan, and can be given only this workspace's own websites. */
async function planAllowsClients() {
    const { rows: [w] } = await query("SELECT internal OR (plan <> 'free' AND plan_until > now()) AS ok FROM workspaces WHERE id = $1", [currentWorkspace().id]);
    if (!w.ok) throw forbidden('Client logins come with a paid plan.');
}

async function allowClients(siteIds) {
    await planAllowsClients();
    if (!siteIds.length) throw badRequest('Choose at least one website for the client to see.');
    const { rows: [found] } = await query('SELECT count(*)::int AS n FROM sites WHERE id = ANY($1::uuid[])', [siteIds]);
    if (found.n !== new Set(siteIds).size) throw badRequest('One of those websites is not in this workspace.');
}

/** Replaces the websites a client can see. */
async function setClientSites(userId, siteIds) {
    const { rows: [member] } = await query("SELECT role FROM members WHERE user_id = $1 AND workspace_id = $2", [userId, currentWorkspace().id]);
    if (!member) throw notFound('Member');
    if (member.role !== 'client') throw badRequest('Only clients are limited to chosen websites.');
    if (siteIds.length) await allowClients(siteIds);
    await transaction(async (db) => {
        await db.query('DELETE FROM member_sites WHERE user_id = $1', [userId]);
        for (const id of siteIds) await db.query('INSERT INTO member_sites (user_id, site_id) VALUES ($1, $2)', [userId, id]);
    });
    return members();
}

/** A link works only for the account that signs in with the invited email address. */
async function accept(token, { userId, email }) {
    return systemTransaction(async (db) => {
        const { rows } = await db.query(
            'SELECT id, workspace_id, email, role, site_ids FROM invitations WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() FOR UPDATE',
            [hash(token)],
        );
        const invitation = rows[0];
        if (!invitation) throw badRequest('This invitation has expired or was already used. Ask for a new one.');
        if (!email || email.toLowerCase() !== invitation.email) throw forbidden('This invitation is for a different email address. Sign in with that one.');
        const joined = await db.query(
            `INSERT INTO members (workspace_id, user_id, email, role) VALUES ($1, $2, $3, $4)
             ON CONFLICT (workspace_id, user_id) DO UPDATE SET email = EXCLUDED.email, role = EXCLUDED.role, active = true
             RETURNING ${COLUMNS}, workspace_id AS "workspaceId"`,
            [invitation.workspace_id, userId, invitation.email, invitation.role],
        );
        if (invitation.role === 'client') {
            await db.query('DELETE FROM member_sites WHERE workspace_id = $1 AND user_id = $2', [invitation.workspace_id, userId]);
            await db.query(
                `INSERT INTO member_sites (workspace_id, user_id, site_id) SELECT $1, $2, s.id FROM sites s WHERE s.id = ANY($3::uuid[]) AND s.workspace_id = $1`,
                [invitation.workspace_id, userId, invitation.site_ids],
            );
        }
        await db.query('UPDATE invitations SET used_at = now() WHERE id = $1', [invitation.id]);
        return joined.rows[0];
    });
}

/** Platform staff are admins of the company workspace, and of no customer's. */
async function rememberOperator(userId, email) {
    if (!email) return;
    await pool.query(
        `INSERT INTO members (workspace_id, user_id, email, role) SELECT id, $1, lower($2), 'admin' FROM workspaces WHERE internal
         ON CONFLICT (workspace_id, user_id) DO UPDATE SET email = EXCLUDED.email, role = 'admin', active = true`,
        [userId, email],
    );
}

async function change(userId, changes, actorId) {
    if (userId === actorId) throw conflict('You cannot change your own access. Ask another admin.');
    if (changes.role === 'client') await planAllowsClients();
    const { rows } = await query(
        `UPDATE members SET role = COALESCE($2, role), active = COALESCE($3, active) WHERE user_id = $1 RETURNING ${COLUMNS}`,
        [userId, changes.role ?? null, changes.active ?? null],
    );
    if (!rows[0]) throw notFound('Member');
    return rows[0];
}

module.exports = { setClientSites, members, invitations, invite, cancel, accept, change, rememberOperator };
