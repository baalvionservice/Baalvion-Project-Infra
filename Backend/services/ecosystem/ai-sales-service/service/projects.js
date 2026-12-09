'use strict';
const { inWorkspace } = require('../db');
const { conflict } = require('../utils/errors');
const audit = require('./audit');

const create = (tenantId, actorId, { name }) => inWorkspace(tenantId, async (client) => {
    const { rows } = await client.query(
        `INSERT INTO projects (tenant_id, name, created_by) VALUES ($1, $2, $3)
         ON CONFLICT (tenant_id, lower(name)) DO NOTHING RETURNING id, name, created_at`,
        [tenantId, name, actorId],
    );
    if (!rows[0]) throw conflict('A project with that name already exists.');
    await audit.record(client, {
        tenantId, actorId, action: 'project.created', entityType: 'project', entityId: rows[0].id,
    });
    return rows[0];
});

const list = (tenantId) => inWorkspace(tenantId, async (client) => {
    const { rows } = await client.query(
        'SELECT id, name, created_at FROM projects WHERE tenant_id = $1 ORDER BY lower(name)', [tenantId],
    );
    return rows;
});

module.exports = { create, list };
