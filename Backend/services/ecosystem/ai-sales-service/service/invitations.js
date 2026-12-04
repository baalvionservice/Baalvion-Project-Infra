'use strict';
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { inWorkspace, transaction } = require('../db');
const { COUNTRIES } = require('../domain/market');
const { conflict, notFound } = require('../utils/errors');
const workspaces = require('./workspaces');
const knowledge = require('./knowledge');
const audit = require('./audit');
const salesLog = require('./salesLog');

const VALID_DAYS = 7;
const MAX_PENDING_MEMBERS = 20;
// One message for every dead link, so a guess learns nothing about why it failed.
const GONE = 'This invitation link is no longer valid. Ask for a new one.';

const hashOf = (token) => createHash('sha256').update(token).digest('hex');

/** Returns the token once; it cannot be read back later. */
async function insert(client, actorId, fields) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + VALID_DAYS * 24 * 60 * 60 * 1000);
    const { rows: [made] } = await client.query(
        `INSERT INTO invitations (kind, token_hash, customer_id, tenant_id, role, person_name, areas, created_by, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [fields.kind, hashOf(token), fields.customerId ?? null, fields.tenantId ?? null, fields.role ?? null,
            fields.personName ?? null, fields.areas ?? null, actorId, expiresAt],
    );
    return { id: made.id, token, expiresAt };
}

const PENDING = 'accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()';

async function open(client, token, { lock = false } = {}) {
    await client.query('SELECT set_config($1, $2, true)', ['app.invite_token', hashOf(token)]);
    const { rows: [row] } = await client.query(
        `SELECT * FROM invitations WHERE token_hash = $1 AND ${PENDING}${lock ? ' FOR UPDATE' : ''}`,
        [hashOf(token)],
    );
    if (!row) throw notFound('Invitation', GONE);
    return row;
}

const inWorkspaceScope = (client, tenantId) => client.query('SELECT set_config($1, $2, true)', ['app.current_tenant', tenantId]);

/** What the holder of a link is being offered, shown before they accept it. */
const preview = (token) => transaction({}, async (client) => {
    const row = await open(client, token);
    const base = { kind: row.kind, expiresAt: row.expires_at };
    if (row.kind === 'salesperson') return { ...base, name: row.person_name, areas: row.areas };
    if (row.kind === 'customer') {
        const { rows: [customer] } = await client.query('SELECT business_name FROM customers WHERE id = $1', [row.customer_id]);
        return { ...base, businessName: customer.business_name, role: 'owner' };
    }
    await inWorkspaceScope(client, row.tenant_id);
    const { rows: [workspace] } = await client.query('SELECT name FROM workspaces WHERE id = $1', [row.tenant_id]);
    return { ...base, businessName: workspace.name, role: row.role };
});

const accepting = {
    async customer(client, row, person) {
        const { rows: [customer] } = await client.query('SELECT * FROM customers WHERE id = $1 FOR UPDATE', [row.customer_id]);
        if (customer.workspace_id) throw conflict('This business already has an account.');
        const id = randomUUID();
        await inWorkspaceScope(client, id);
        const country = COUNTRIES[customer.country];
        await workspaces.insert(client, id, person.userId, {
            name: customer.business_name, ownerUserId: person.userId, ownerName: person.name, industry: customer.industry,
            defaultCallingCode: country.callingCode, timezone: country.timezone,
        });
        // Moved, not copied: from here on only the business holds it.
        const { rows: prepared } = await client.query(
            'DELETE FROM customer_documents WHERE customer_id = $1 RETURNING *', [customer.id],
        );
        prepared.sort((a, b) => a.created_at - b.created_at);
        await knowledge.receive(client, id, person.userId, prepared);
        await client.query(
            `UPDATE customers SET status = 'joined', workspace_id = $2, updated_at = now() WHERE id = $1`,
            [customer.id, id],
        );
        await salesLog.record(client, person.userId, 'customer.joined', customer.id, { workspaceId: id });
        return { kind: 'customer', workspaceId: id };
    },

    async member(client, row, person) {
        await inWorkspaceScope(client, row.tenant_id);
        const { rowCount: stillOwner } = await client.query(
            `SELECT 1 FROM workspace_members WHERE tenant_id = $1 AND user_id = $2 AND role = 'owner'`,
            [row.tenant_id, row.created_by],
        );
        if (!stillOwner) throw notFound('Invitation', GONE);
        const { rowCount } = await client.query(
            `INSERT INTO workspace_members (tenant_id, user_id, role, added_by, display_name) VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (tenant_id, user_id) DO NOTHING`,
            [row.tenant_id, person.userId, row.role, row.created_by, person.name],
        );
        if (!rowCount) throw conflict('You are already part of this account.');
        await audit.record(client, {
            tenantId: row.tenant_id, actorId: person.userId, action: 'member.joined', entityType: 'user',
            entityId: person.userId, detail: { role: row.role, invitedBy: row.created_by },
        });
        return { kind: 'member', workspaceId: row.tenant_id };
    },

    async salesperson(client, row, person) {
        const { rowCount } = await client.query(
            `INSERT INTO salespeople (user_id, name, areas, added_by) VALUES ($1, $2, $3, $4)
             ON CONFLICT (user_id) DO UPDATE SET name = EXCLUDED.name, areas = EXCLUDED.areas,
               added_by = EXCLUDED.added_by, removed_by = NULL, removed_at = NULL
             WHERE salespeople.removed_at IS NOT NULL`,
            [person.userId, row.person_name, row.areas, row.created_by],
        );
        if (!rowCount) throw conflict('You are already on the sales team.');
        await salesLog.record(client, person.userId, 'salesperson.joined', person.userId, { areas: row.areas });
        return { kind: 'salesperson' };
    },
};

/** A link works once, for whoever is signed in when it is accepted. */
const accept = (token, person) => transaction({}, async (client) => {
    const row = await open(client, token, { lock: true });
    // Someone who made a link cannot be the customer or colleague it invites.
    if (row.kind !== 'salesperson' && row.created_by === person.userId) {
        throw conflict('This link is for the person you are inviting. Send it to them.');
    }
    const result = await accepting[row.kind](client, row, person);
    await client.query(
        'UPDATE invitations SET accepted_by = $2, accepted_name = $3, accepted_at = now() WHERE id = $1',
        [row.id, person.userId, person.name],
    );
    return result;
});

const memberInvites = {
    list: (tenantId) => inWorkspace(tenantId, async (client) => (await client.query(
        `SELECT id, role, created_at AS "createdAt", expires_at AS "expiresAt" FROM invitations
         WHERE tenant_id = $1 AND kind = 'member' AND ${PENDING} ORDER BY created_at DESC`,
        [tenantId],
    )).rows),

    create: (tenantId, actorId, { role }) => transaction({ 'app.current_tenant': tenantId }, async (client) => {
        const { rows: [{ n }] } = await client.query(
            `SELECT count(*)::int AS n FROM invitations WHERE tenant_id = $1 AND ${PENDING}`, [tenantId],
        );
        if (n >= MAX_PENDING_MEMBERS) throw conflict('Too many invitations are waiting. Cancel one first.');
        const made = await insert(client, actorId, { kind: 'member', tenantId, role });
        await audit.record(client, {
            tenantId, actorId, action: 'invitation.created', entityType: 'invitation', entityId: made.id, detail: { role },
        });
        return made;
    }),

    revoke: (tenantId, actorId, id) => transaction({ 'app.current_tenant': tenantId }, async (client) => {
        const { rowCount } = await client.query(
            `UPDATE invitations SET revoked_by = $3, revoked_at = now() WHERE tenant_id = $1 AND id = $2 AND ${PENDING}`,
            [tenantId, id, actorId],
        );
        if (!rowCount) throw notFound('Invitation');
        await audit.record(client, { tenantId, actorId, action: 'invitation.revoked', entityType: 'invitation', entityId: id });
        return { id };
    }),
};

module.exports = { insert, preview, accept, memberInvites, PENDING };
