'use strict';
const { createHash, randomBytes, timingSafeEqual } = require('node:crypto');
const { inWorkspace } = require('../db');
const { resolveColumns, readRow } = require('../domain/leadRow');
const { readEnquiry } = require('../domain/enquiry');
const { badRequest, conflict, notFound } = require('../utils/errors');
const imports = require('./imports');
const workspaces = require('./workspaces');
const { lockWorkspace } = require('./lock');
const audit = require('./audit');

// Asked for when used: campaigns reach the voice service, which reaches back to much of this one.
const campaigns = () => require('./campaigns');

const ACTOR = 'enquiry';
const MOST = 20;
const KEY = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{32})$/;
const COLUMNS = `c.id, c.name, c.project_id AS "projectId", p.name AS "projectName", c.consent_text AS "consentText",
    c.channels, c.active, c.created_at AS "createdAt"`;
const FROM = 'FROM lead_connections c LEFT JOIN projects p ON p.tenant_id = c.tenant_id AND p.id = c.project_id';

const hashOf = (secret) => createHash('sha256').update(secret).digest('hex');
const newSecret = () => randomBytes(24).toString('base64url');

async function find(client, tenantId, id) {
    const { rows: [row] } = await client.query(`SELECT ${COLUMNS} ${FROM} WHERE c.tenant_id = $1 AND c.id = $2`, [tenantId, id]);
    if (!row) throw notFound('Lead source');
    return row;
}

const locked = (workspace, fn) => inWorkspace(workspace.id, async (client) => {
    await lockWorkspace(client, workspace.id);
    return fn(client, workspace.id);
});

const record = (client, tenantId, actorId, action, id) => audit.record(client, {
    tenantId, actorId, action: `connection.${action}`, entityType: 'lead_connection', entityId: id,
});

const list = (workspace) => inWorkspace(workspace.id, async (client) => ({
    sources: (await client.query(
        `SELECT ${COLUMNS},
                (SELECT count(*)::int FROM enquiries e WHERE e.tenant_id = c.tenant_id AND e.connection_id = c.id AND e.outcome IN ('created','merged')) AS received,
                (SELECT max(received_at) FROM enquiries e WHERE e.tenant_id = c.tenant_id AND e.connection_id = c.id) AS "lastAt"
         ${FROM} WHERE c.tenant_id = $1 ORDER BY lower(c.name)`,
        [workspace.id],
    )).rows,
    recent: (await client.query(
        `SELECT e.id, c.name AS source, e.lead_id AS "leadId", l.full_name AS "fullName", l.phone_e164 AS phone, l.email,
                e.outcome, e.problem, e.message, e.received_at AS "receivedAt"
         FROM enquiries e JOIN lead_connections c ON c.tenant_id = e.tenant_id AND c.id = e.connection_id
         LEFT JOIN leads l ON l.tenant_id = e.tenant_id AND l.id = e.lead_id
         WHERE e.tenant_id = $1 ORDER BY e.received_at DESC LIMIT 30`,
        [workspace.id],
    )).rows,
}));

/** Makes a lead source. The key in the answer is the only time it can be read. */
const create = (workspace, actorId, { name, projectId, consentText, channels }) => {
    if (workspace.isDemo) throw conflict('A demo account cannot collect real people’s details.');
    if (channels.length && !consentText) throw badRequest('Write the exact words people agree to.');
    return locked(workspace, async (client, tenantId) => {
        const { rows: [{ n }] } = await client.query('SELECT count(*)::int AS n FROM lead_connections WHERE tenant_id = $1', [tenantId]);
        if (n >= MOST) throw conflict(`You can have ${MOST} lead sources at most.`);
        if (projectId) {
            const project = await client.query('SELECT 1 FROM projects WHERE tenant_id = $1 AND id = $2', [tenantId, projectId]);
            if (!project.rowCount) throw notFound('Project');
        }
        const secret = newSecret();
        const { rows: [made] } = await client.query(
            `INSERT INTO lead_connections (tenant_id, name, project_id, secret_hash, consent_text, channels, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (tenant_id, lower(name)) DO NOTHING RETURNING id`,
            [tenantId, name, projectId, hashOf(secret), consentText, channels, actorId],
        );
        if (!made) throw conflict('You already have a lead source with that name.');
        await record(client, tenantId, actorId, 'created', made.id);
        return { ...await find(client, tenantId, made.id), key: `${tenantId}.${secret}` };
    });
};

const setActive = (workspace, actorId, id, active) => locked(workspace, async (client, tenantId) => {
    await find(client, tenantId, id);
    await client.query('UPDATE lead_connections SET active = $3 WHERE tenant_id = $1 AND id = $2', [tenantId, id, active]);
    await record(client, tenantId, actorId, active ? 'on' : 'off', id);
    return find(client, tenantId, id);
});

/** A new address; the old one stops working at once. */
const renew = (workspace, actorId, id) => locked(workspace, async (client, tenantId) => {
    const source = await find(client, tenantId, id);
    const secret = newSecret();
    await client.query('UPDATE lead_connections SET secret_hash = $3 WHERE tenant_id = $1 AND id = $2', [tenantId, id, hashOf(secret)]);
    await record(client, tenantId, actorId, 'renewed', id);
    return { ...source, key: `${tenantId}.${secret}` };
});

/** Runs fn for the source a key opens. A wrong, old or switched-off key looks like no address at all. */
async function withKey(key, fn) {
    const parts = KEY.exec(String(key));
    if (!parts) throw notFound('Route');
    const [, tenantId, secret] = parts;
    const workspace = await workspaces.load(tenantId).catch(() => { throw notFound('Route'); });
    return inWorkspace(tenantId, async (client) => {
        const { rows } = await client.query(
            `SELECT id, name, project_id AS "projectId", secret_hash AS hash, consent_text AS "consentText", channels
             FROM lead_connections WHERE tenant_id = $1 AND active`,
            [tenantId],
        );
        const given = Buffer.from(hashOf(secret));
        const source = rows.find((r) => timingSafeEqual(Buffer.from(r.hash), given));
        if (!source) throw notFound('Route');
        return fn(client, workspace, source);
    });
}

/** What the enquiry page shows. */
const describe = (key) => withKey(key, async (client, workspace, source) => ({
    business: workspace.name,
    consentText: source.channels.length ? source.consentText : '',
}));

async function save(client, workspace, source, enquiry, now) {
    const consent = enquiry.agreed && source.channels.length;
    const fields = {
        name: enquiry.name, phone: enquiry.phone, email: enquiry.email, source: source.name, notes: enquiry.message,
        ...(consent ? {
            consent_date: now.toISOString(),
            consent_source: `Form “${source.name}”: ${source.consentText}`.slice(0, 200),
            ...Object.fromEntries(source.channels.map((c) => [`consent_${c}`, 'yes'])),
        } : {}),
    };
    const { columns } = resolveColumns(Object.keys(fields));
    const row = readRow(Object.values(fields), columns, { defaultCallingCode: workspace.defaultCallingCode, now });
    if (row.errors.length) return { outcome: 'rejected', problem: 'No usable phone number or email' };
    const saved = await imports.saveRow(client, {
        tenantId: workspace.id, actorId: ACTOR, projectId: source.projectId, reason: `enquiry from ${source.name}`,
    }, row);
    if (saved.outcome === 'rejected') return { outcome: 'rejected', problem: 'The email belongs to several leads' };
    return { outcome: saved.outcome, leadId: saved.leadId };
}

/** Takes one enquiry. The sender is told only that it arrived, never whether the person was already known. */
async function receive(key, body, now = new Date()) {
    const enquiry = readEnquiry(body);
    const result = await withKey(key, async (client, workspace, source) => {
        await lockWorkspace(client, workspace.id);
        if (enquiry.reference) {
            const seen = await client.query(
                `SELECT 1 FROM enquiries WHERE tenant_id = $1 AND connection_id = $2 AND external_id = $3 AND outcome <> 'rejected'`,
                [workspace.id, source.id, enquiry.reference],
            );
            if (seen.rowCount) return { outcome: 'repeat' };
        }
        const done = enquiry.test ? { outcome: 'test' } : await save(client, workspace, source, enquiry, now);
        if (done.leadId) await campaigns().feed(client, workspace.id, source.id, done.leadId);
        await client.query(
            `INSERT INTO enquiries (tenant_id, connection_id, external_id, lead_id, outcome, problem, message, received_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [workspace.id, source.id, done.outcome === 'rejected' ? null : enquiry.reference, done.leadId ?? null,
                done.outcome, done.problem ?? '', done.leadId ? enquiry.message : '', now],
        );
        return done;
    });
    // Raised after the transaction, so that the rejection stays in the business's list.
    if (result.outcome === 'rejected') throw badRequest('Give a phone number or an email address we can use.');
    return { received: true };
}

module.exports = { list, create, setActive, renew, describe, receive };
