'use strict';
const { inWorkspace } = require('../db');
const rules = require('../domain/agent');
const { TEMPLATES, fromTemplate } = require('../domain/agentTemplates');
const { normalizePhone } = require('../domain/phone');
const { badRequest, conflict, notFound } = require('../utils/errors');
const compliance = require('./compliance');
const { lockWorkspace } = require('./lock');
const audit = require('./audit');

const MAX_AGENTS = 50;
const NAME_TAKEN = 'An agent with that name already exists.';

const medical = require('../domain/medical');

const COLUMNS = `id, name, template, config, revision, published_version, published_revision, archived_at, updated_at`;

const find = async (client, tenantId, agentId, { forUpdate = false } = {}) => {
    const { rows } = await client.query(
        `SELECT ${COLUMNS} FROM agents WHERE tenant_id = $1 AND id = $2${forUpdate ? ' FOR UPDATE' : ''}`,
        [tenantId, agentId],
    );
    if (!rows[0]) throw notFound('Agent');
    return rows[0];
};

const summary = (row) => ({
    id: row.id,
    name: row.name,
    template: row.template,
    useCase: row.config.useCase,
    direction: row.config.direction,
    languages: row.config.languages,
    status: rules.statusOf(row),
    publishedVersion: row.published_version,
    updatedAt: row.updated_at,
});

async function view(client, workspace, row) {
    const { rows: versions } = await client.query(
        `SELECT version, name, published_by AS "publishedBy", published_at AS "publishedAt" FROM agent_versions
         WHERE tenant_id = $1 AND agent_id = $2 ORDER BY version DESC LIMIT 50`,
        [workspace.id, row.id],
    );
    const approved = await compliance.approvedUseCases(client, workspace, new Date());
    return {
        ...summary(row),
        revision: row.revision,
        config: row.config,
        missing: rules.missingForPublish(row.config),
        brief: rules.composeBrief(row.config, { businessName: workspace.name, timezone: workspace.timezone }),
        // Added to every call of a medical business, whatever is written above.
        safetyRules: medical.isMedical(workspace) ? medical.rulesFor(workspace).map((r) => r.replace(/^- /, '')) : [],
        // Publishing is allowed before approval; calling is not.
        useCaseApproved: approved.includes(row.config.useCase),
        versions,
    };
}

const uniqueName = async (work) => {
    try {
        return await work();
    } catch (err) {
        if (err.code === '23505' && err.constraint === 'idx_agent_name') throw conflict(NAME_TAKEN);
        throw err;
    }
};

const assertRoom = async (client, tenantId) => {
    const { rows } = await client.query('SELECT count(*)::int AS n FROM agents WHERE tenant_id = $1 AND archived_at IS NULL', [tenantId]);
    if (rows[0].n >= MAX_AGENTS) throw conflict(`An account can have ${MAX_AGENTS} agents. Archive one first.`);
};

const record = (client, workspace, actorId, action, agentId, detail) => audit.record(client, {
    tenantId: workspace.id, actorId, action: `agent.${action}`, entityType: 'agent', entityId: agentId, detail,
});

const templates = () => Object.entries(TEMPLATES).map(([id, t]) => ({
    id, label: t.label, summary: t.summary, useCase: t.config.useCase, direction: t.config.direction,
}));

const list = (workspace) => inWorkspace(workspace.id, async (client) => (await client.query(
    `SELECT ${COLUMNS} FROM agents WHERE tenant_id = $1 ORDER BY (archived_at IS NOT NULL), lower(name)`,
    [workspace.id],
)).rows.map(summary));

const get = (workspace, agentId) => inWorkspace(workspace.id, async (client) => view(client, workspace, await find(client, workspace.id, agentId)));

const create = (workspace, actorId, { template, name }) => uniqueName(() => inWorkspace(workspace.id, async (client) => {
    if (!Object.hasOwn(TEMPLATES, template)) throw badRequest('Choose one of the templates.');
    await lockWorkspace(client, workspace.id);
    await assertRoom(client, workspace.id);
    const { rows: [made] } = await client.query(
        `INSERT INTO agents (tenant_id, name, template, config, created_by, updated_by)
         VALUES ($1, $2, $3, $4, $5, $5) RETURNING ${COLUMNS}`,
        [workspace.id, name, template, fromTemplate(template, workspace.name), actorId],
    );
    await record(client, workspace, actorId, 'created', made.id, { template });
    return view(client, workspace, made);
}));

const assertCurrent = (row, revision) => {
    if (row.archived_at) throw conflict('Restore this agent before changing it.');
    if (row.revision !== revision) throw conflict('Someone else saved this agent. Reload to see their changes.');
};

const save = (workspace, actorId, agentId, { revision, name, config }) => uniqueName(() => inWorkspace(workspace.id, async (client) => {
    const row = await find(client, workspace.id, agentId, { forUpdate: true });
    assertCurrent(row, revision);
    if (config.transferNumber) {
        const parsed = normalizePhone(config.transferNumber, workspace.defaultCallingCode);
        if (!parsed.ok) throw badRequest('The transfer number is not a usable phone number.');
        config.transferNumber = parsed.e164;
    }
    const { rows: [saved] } = await client.query(
        `UPDATE agents SET name = $3, config = $4, revision = revision + 1, updated_by = $5, updated_at = now()
         WHERE tenant_id = $1 AND id = $2 RETURNING ${COLUMNS}`,
        [workspace.id, agentId, name, config, actorId],
    );
    await record(client, workspace, actorId, 'saved', agentId, { revision: saved.revision });
    return view(client, workspace, saved);
}));

const publish = (workspace, actorId, agentId, { revision }) => inWorkspace(workspace.id, async (client) => {
    const row = await find(client, workspace.id, agentId, { forUpdate: true });
    assertCurrent(row, revision);
    if (rules.statusOf(row) === 'published') throw conflict('Nothing has changed since the last published version.');
    const missing = rules.missingForPublish(row.config);
    if (missing.length) throw badRequest('Some details are still missing.', { missing });
    const version = (row.published_version ?? 0) + 1;
    const brief = rules.composeBrief(row.config, { businessName: workspace.name, timezone: workspace.timezone });
    await client.query(
        `INSERT INTO agent_versions (tenant_id, agent_id, version, name, config, brief, published_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [workspace.id, agentId, version, row.name, row.config, brief, actorId],
    );
    const { rows: [published] } = await client.query(
        `UPDATE agents SET published_version = $3, published_revision = revision, updated_at = now()
         WHERE tenant_id = $1 AND id = $2 RETURNING ${COLUMNS}`,
        [workspace.id, agentId, version],
    );
    await record(client, workspace, actorId, 'published', agentId, { version });
    return view(client, workspace, published);
});

const setArchived = (workspace, actorId, agentId, archived) => uniqueName(() => inWorkspace(workspace.id, async (client) => {
    await lockWorkspace(client, workspace.id);
    const row = await find(client, workspace.id, agentId, { forUpdate: true });
    if (Boolean(row.archived_at) === archived) return view(client, workspace, row);
    if (!archived) await assertRoom(client, workspace.id);
    const { rows: [changed] } = await client.query(
        `UPDATE agents SET archived_at = CASE WHEN $3 THEN now() END, updated_by = $4, updated_at = now()
         WHERE tenant_id = $1 AND id = $2 RETURNING ${COLUMNS}`,
        [workspace.id, agentId, archived, actorId],
    );
    await record(client, workspace, actorId, archived ? 'archived' : 'restored', agentId, {});
    return view(client, workspace, changed);
}));

module.exports = { templates, list, get, create, save, publish, setArchived };
