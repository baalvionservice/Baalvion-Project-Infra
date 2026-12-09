'use strict';
const { inWorkspace, transaction } = require('../db');
const { normalizePhone } = require('../domain/phone');
const { normalizeEmail } = require('../domain/leadRow');
const { badRequest, notFound } = require('../utils/errors');
const { lockWorkspace } = require('./lock');
const lifecycle = require('./lifecycle');
const audit = require('./audit');

const COLUMNS = 'id, kind, value, reason, created_by, created_at, removed_by, removed_at, removal_reason';

function normalize(kind, input, callingCode) {
    if (kind === 'email') {
        const email = normalizeEmail(input);
        if (!email) throw badRequest('That is not a usable email address.');
        return email;
    }
    const result = normalizePhone(input, callingCode);
    if (!result.ok) throw badRequest('That is not a usable phone number.', { reason: result.error });
    return result.e164;
}

async function settleMatching(client, tenantId, kind, value, context) {
    const column = kind === 'phone' ? 'phone_e164' : 'email';
    const { rows } = await client.query(`SELECT id FROM leads WHERE tenant_id = $1 AND ${column} = $2`, [tenantId, value]);
    for (const { id } of rows) await lifecycle.settle(client, tenantId, id, context);
    return rows.length;
}

/** Adds an entry inside an open, locked transaction. Adding it twice is harmless. */
async function insert(client, tenantId, actorId, { kind, value, reason }) {
    const added = await client.query(
        `INSERT INTO suppressions (tenant_id, kind, value, reason, created_by) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (tenant_id, kind, value) WHERE removed_at IS NULL DO NOTHING RETURNING ${COLUMNS}`,
        [tenantId, kind, value, reason, actorId],
    );
    const entry = added.rows[0] || (await client.query(
        `SELECT ${COLUMNS} FROM suppressions WHERE tenant_id = $1 AND kind = $2 AND value = $3 AND removed_at IS NULL`,
        [tenantId, kind, value],
    )).rows[0];
    if (added.rows[0]) {
        await audit.record(client, {
            tenantId, actorId, action: 'suppression.added', entityType: 'suppression', entityId: entry.id,
        });
    }
    const leads = await settleMatching(client, tenantId, kind, value, { actorId, reason: 'added to do-not-contact list' });
    return { ...entry, alreadyListed: !added.rows[0], leadsAffected: leads };
}

const add = (workspace, actorId, { kind, value, reason }) => inWorkspace(workspace.id, async (client) => {
    await lockWorkspace(client, workspace.id);
    return insert(client, workspace.id, actorId, { kind, value: normalize(kind, value, workspace.defaultCallingCode), reason });
});

const list = (tenantId) => inWorkspace(tenantId, async (client) => (await client.query(
    `SELECT ${COLUMNS} FROM suppressions WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 500`, [tenantId],
)).rows);

const remove = (tenantId, actorId, id, { reason }) => inWorkspace(tenantId, async (client) => {
    await lockWorkspace(client, tenantId);
    const { rows } = await client.query(
        `UPDATE suppressions SET removed_by = $3, removed_at = now(), removal_reason = $4
         WHERE tenant_id = $1 AND id = $2 AND removed_at IS NULL RETURNING ${COLUMNS}`,
        [tenantId, id, actorId, reason],
    );
    if (!rows[0]) throw notFound('Do-not-contact entry');
    await audit.record(client, {
        tenantId, actorId, action: 'suppression.removed', entityType: 'suppression', entityId: id, detail: { reason },
    });
    await settleMatching(client, tenantId, rows[0].kind, rows[0].value, { actorId, reason: 'removed from do-not-contact list' });
    return rows[0];
});

// The platform-wide list. Every contact check reads it, so a new entry takes effect at
// once without rewriting any customer's leads.
const platform = {
    add: (actorId, { kind, value, reason }) => transaction({}, async (client) => {
        const clean = normalize(kind, value, '91');
        const added = await client.query(
            `INSERT INTO platform_suppressions (kind, value, reason, created_by) VALUES ($1, $2, $3, $4)
             ON CONFLICT (kind, value) WHERE removed_at IS NULL DO NOTHING RETURNING ${COLUMNS}`,
            [kind, clean, reason, actorId],
        );
        if (added.rows[0]) return { ...added.rows[0], alreadyListed: false };
        const existing = await client.query(
            `SELECT ${COLUMNS} FROM platform_suppressions WHERE kind = $1 AND value = $2 AND removed_at IS NULL`, [kind, clean],
        );
        return { ...existing.rows[0], alreadyListed: true };
    }),
    list: () => transaction({}, async (client) => (await client.query(
        `SELECT ${COLUMNS} FROM platform_suppressions ORDER BY created_at DESC LIMIT 500`,
    )).rows),
    remove: (actorId, id, { reason }) => transaction({}, async (client) => {
        const { rows } = await client.query(
            `UPDATE platform_suppressions SET removed_by = $2, removed_at = now(), removal_reason = $3
             WHERE id = $1 AND removed_at IS NULL RETURNING ${COLUMNS}`,
            [id, actorId, reason],
        );
        if (!rows[0]) throw notFound('Do-not-contact entry');
        return rows[0];
    }),
};

module.exports = { add, insert, list, remove, platform };
