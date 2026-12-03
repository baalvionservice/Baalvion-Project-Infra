'use strict';
const { randomUUID } = require('node:crypto');
const { inWorkspace, asUser } = require('../db');
const { conflict, notFound } = require('../utils/errors');
const audit = require('./audit');

const shape = (w, role) => ({
    id: w.id, name: w.name, defaultCallingCode: w.default_calling_code, isDemo: w.is_demo, role,
});

async function create(actorId, { name, ownerUserId, defaultCallingCode = '91', isDemo = false }) {
    const id = randomUUID();
    return inWorkspace(id, async (client) => {
        const { rows } = await client.query(
            `INSERT INTO workspaces (id, name, default_calling_code, is_demo, created_by)
             VALUES ($1, $2, $3, $4, $5) RETURNING *`,
            [id, name, defaultCallingCode, isDemo, actorId],
        );
        await client.query(
            `INSERT INTO workspace_members (tenant_id, user_id, role, added_by) VALUES ($1, $2, 'owner', $3)`,
            [id, ownerUserId, actorId],
        );
        await audit.record(client, {
            tenantId: id, actorId, action: 'workspace.created', entityType: 'workspace', entityId: id, detail: { ownerUserId },
        });
        return shape(rows[0], ownerUserId === actorId ? 'owner' : null);
    });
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

module.exports = { create, listFor, membership, setMember };
