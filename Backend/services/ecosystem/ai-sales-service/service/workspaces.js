'use strict';
const { randomUUID } = require('node:crypto');
const { inWorkspace, asUser } = require('../db');
const { isTimeZone } = require('../domain/contactWindow');
const { conflict, notFound, badRequest } = require('../utils/errors');
const { lockWorkspace } = require('./lock');
const audit = require('./audit');

const shape = (w, role) => ({
    id: w.id,
    name: w.name,
    defaultCallingCode: w.default_calling_code,
    isDemo: w.is_demo,
    industry: w.industry,
    timezone: w.timezone,
    contactStartMinute: w.contact_start_minute,
    contactEndMinute: w.contact_end_minute,
    contactDays: w.contact_days,
    maxAttempts: w.max_attempts,
    retryBaseMinutes: w.retry_base_minutes,
    role,
});

const SETTINGS = {
    timezone: 'timezone',
    contactStartMinute: 'contact_start_minute',
    contactEndMinute: 'contact_end_minute',
    contactDays: 'contact_days',
    maxAttempts: 'max_attempts',
    retryBaseMinutes: 'retry_base_minutes',
};

/** Makes a workspace inside a transaction that is already scoped to its id. */
async function insert(client, id, actorId, { name, ownerUserId, ownerName = null, industry = null, defaultCallingCode = '91', timezone = 'Asia/Kolkata', isDemo = false }) {
    const { rows } = await client.query(
        `INSERT INTO workspaces (id, name, industry, default_calling_code, timezone, is_demo, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [id, name, industry, defaultCallingCode, timezone, isDemo, actorId],
    );
    await client.query(
        `INSERT INTO workspace_members (tenant_id, user_id, role, added_by, display_name) VALUES ($1, $2, 'owner', $3, $4)`,
        [id, ownerUserId, actorId, ownerName],
    );
    await audit.record(client, {
        tenantId: id, actorId, action: 'workspace.created', entityType: 'workspace', entityId: id, detail: { ownerUserId },
    });
    return shape(rows[0], ownerUserId === actorId ? 'owner' : null);
}

async function create(actorId, fields) {
    const id = randomUUID();
    return inWorkspace(id, (client) => insert(client, id, actorId, fields));
}

const listFor = (userId) => asUser(userId, async (client) => {
    const { rows } = await client.query(
        `SELECT w.*, m.role FROM workspace_members m JOIN workspaces w ON w.id = m.tenant_id
         WHERE m.user_id = $1 ORDER BY w.name`,
        [userId],
    );
    return rows.map((r) => shape(r, r.role));
});

const membership = (tenantId, userId) => inWorkspace(tenantId, async (client) => {
    const { rows } = await client.query(
        `SELECT w.*, m.role FROM workspace_members m JOIN workspaces w ON w.id = m.tenant_id
         WHERE m.tenant_id = $1 AND m.user_id = $2`,
        [tenantId, userId],
    );
    return rows[0] ? shape(rows[0], rows[0].role) : null;
});

/** For provider callbacks, which act for a workspace without being one of its members. */
const load = (tenantId) => inWorkspace(tenantId, async (client) => {
    const { rows } = await client.query('SELECT * FROM workspaces WHERE id = $1', [tenantId]);
    if (!rows[0]) throw notFound('Workspace');
    return shape(rows[0], null);
});

const setMember = (tenantId, actorId, { userId, role }) => inWorkspace(tenantId, async (client) => {
    // Locking the workspace row stops two owners demoting each other at the same moment.
    const { rowCount } = await client.query('SELECT 1 FROM workspaces WHERE id = $1 FOR UPDATE', [tenantId]);
    if (!rowCount) throw notFound('Workspace');

    await client.query(
        `INSERT INTO workspace_members (tenant_id, user_id, role, added_by) VALUES ($1, $2, $3, $4)
         ON CONFLICT (tenant_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
        [tenantId, userId, role, actorId],
    );
    const owners = await client.query(
        `SELECT 1 FROM workspace_members WHERE tenant_id = $1 AND role = 'owner'`, [tenantId],
    );
    if (!owners.rowCount) throw conflict('A workspace must keep at least one owner.');
    await audit.record(client, {
        tenantId, actorId, action: 'member.set', entityType: 'user', entityId: userId, detail: { role },
    });
    return { userId, role };
});

const updateSettings = (workspace, actorId, changes) => inWorkspace(workspace.id, async (client) => {
    await lockWorkspace(client, workspace.id);
    if (changes.timezone && !isTimeZone(changes.timezone)) throw badRequest('That is not a known time zone.');
    const next = { ...workspace, ...changes };
    if (next.contactEndMinute - next.contactStartMinute < 60) {
        throw badRequest('Calling hours must be at least one hour long.');
    }
    const keys = Object.keys(changes);
    const { rows } = await client.query(
        `UPDATE workspaces SET ${keys.map((k, i) => `${SETTINGS[k]} = $${i + 2}`).join(', ')} WHERE id = $1 RETURNING *`,
        [workspace.id, ...keys.map((k) => changes[k])],
    );
    await audit.record(client, {
        tenantId: workspace.id, actorId, action: 'workspace.settings', entityType: 'workspace', entityId: workspace.id, detail: changes,
    });
    return shape(rows[0], workspace.role);
});

const setIndustry = (tenantId, actorId, industry) => inWorkspace(tenantId, async (client) => {
    const { rowCount } = await client.query('UPDATE workspaces SET industry = $2 WHERE id = $1', [tenantId, industry]);
    if (!rowCount) throw notFound('Workspace');
    await audit.record(client, {
        tenantId, actorId, action: 'workspace.industry', entityType: 'workspace', entityId: tenantId, detail: { industry },
    });
    return { industry };
});

const members = (tenantId) => inWorkspace(tenantId, async (client) => (await client.query(
    `SELECT user_id AS "userId", display_name AS name, role, created_at AS "addedAt" FROM workspace_members
     WHERE tenant_id = $1 ORDER BY created_at, user_id`,
    [tenantId],
)).rows);

module.exports = { create, insert, listFor, load, membership, members, setIndustry, setMember, updateSettings };
