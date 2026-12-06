'use strict';
const { readUnits } = require('../../domain/property');
const { CsvError } = require('../../domain/csv');
const { badRequest, conflict, notFound } = require('../../utils/errors');
const { inWorkspace, locked, note } = require('./common');

const PROJECT = `p.id, p.name, p.city, p.locality, p.registration_number AS "registrationNumber",
    p.possession_note AS "possessionNote", p.description`;
const UNIT = `u.id, u.project_id AS "projectId", p.name AS "projectName", u.code, u.configuration, u.area_sqft AS "areaSqft",
    u.price, u.currency, u.floor, u.note, u.status, u.approved_at AS "approvedAt",
    EXISTS (SELECT 1 FROM deals d WHERE d.tenant_id = u.tenant_id AND d.unit_id = u.id AND d.status <> 'cancelled') AS "inDeal"`;
const FROM = 'FROM units u JOIN projects p ON p.tenant_id = u.tenant_id AND p.id = u.project_id';
// What a caller may be told. A change to any of these needs a fresh approval.
const QUOTED = ['code', 'configuration', 'area_sqft', 'price', 'currency', 'floor', 'note'];
const LIST_LIMIT = 2000;

async function project(client, tenantId, id) {
    const { rows: [row] } = await client.query(`SELECT ${PROJECT} FROM projects p WHERE p.tenant_id = $1 AND p.id = $2`, [tenantId, id]);
    if (!row) throw notFound('Project');
    return row;
}

async function unit(client, tenantId, id) {
    const { rows: [row] } = await client.query(`SELECT ${UNIT} ${FROM} WHERE u.tenant_id = $1 AND u.id = $2`, [tenantId, id]);
    if (!row) throw notFound('Home');
    return row;
}

const projects = (workspace) => inWorkspace(workspace.id, async (client) => (await client.query(
    `SELECT ${PROJECT},
            count(u.id)::int AS homes,
            count(u.id) FILTER (WHERE u.status = 'available')::int AS available,
            count(u.id) FILTER (WHERE u.status = 'available' AND u.approved_at IS NOT NULL)::int AS quotable,
            count(u.id) FILTER (WHERE u.status IN ('held','booked'))::int AS taken,
            count(u.id) FILTER (WHERE u.status = 'sold')::int AS sold
     FROM projects p LEFT JOIN units u ON u.tenant_id = p.tenant_id AND u.project_id = p.id
     WHERE p.tenant_id = $1 GROUP BY p.id ORDER BY lower(p.name)`,
    [workspace.id],
)).rows);

const describe = (workspace, actorId, projectId, fields) => locked(workspace, async (client, tenantId) => {
    await project(client, tenantId, projectId);
    await client.query(
        `UPDATE projects SET city = $3, locality = $4, registration_number = $5, possession_note = $6, description = $7
         WHERE tenant_id = $1 AND id = $2`,
        [tenantId, projectId, fields.city, fields.locality, fields.registrationNumber, fields.possessionNote, fields.description],
    );
    await note(client, tenantId, actorId, 'project.described', 'project', projectId);
    return project(client, tenantId, projectId);
});

const list = (workspace, { projectId = null, status = null } = {}) => inWorkspace(workspace.id, async (client) => (await client.query(
    `SELECT ${UNIT} ${FROM} WHERE u.tenant_id = $1 AND ($2::uuid IS NULL OR u.project_id = $2) AND ($3::text IS NULL OR u.status = $3)
     ORDER BY lower(p.name), lower(u.code) LIMIT ${LIST_LIMIT}`,
    [workspace.id, projectId, status],
)).rows);

const values = (f) => [f.code, f.configuration, f.areaSqft ?? null, f.price ?? null, f.currency, f.floor ?? '', f.note ?? ''];

async function insert(client, tenantId, actorId, projectId, fields) {
    const { rows: [made] } = await client.query(
        `INSERT INTO units (tenant_id, project_id, ${QUOTED.join(', ')}, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (tenant_id, project_id, lower(code)) DO NOTHING RETURNING id`,
        [tenantId, projectId, ...values(fields), actorId],
    );
    return made?.id ?? null;
}

/** Writes new details over a home. Returns false when nothing a caller could be told has changed. */
async function rewrite(client, tenantId, id, fields) {
    const next = values(fields);
    const { rowCount } = await client.query(
        `UPDATE units SET (${QUOTED.join(', ')}, approved_by, approved_at, updated_at) = ($3, $4, $5, $6, $7, $8, $9, NULL, NULL, now())
         WHERE tenant_id = $1 AND id = $2 AND (${QUOTED.join(', ')}) IS DISTINCT FROM ($3::text, $4::text, $5::numeric, $6::numeric, $7::text, $8::text, $9::text)`,
        [tenantId, id, ...next],
    );
    return rowCount === 1;
}

const add = (workspace, actorId, projectId, fields) => locked(workspace, async (client, tenantId) => {
    await project(client, tenantId, projectId);
    const id = await insert(client, tenantId, actorId, projectId, fields);
    if (!id) throw conflict('This project already has a home with that number.');
    await note(client, tenantId, actorId, 'unit.added', 'unit', id);
    return unit(client, tenantId, id);
});

const change = (workspace, actorId, id, fields) => locked(workspace, async (client, tenantId) => {
    const current = await unit(client, tenantId, id);
    if (current.inDeal) throw conflict('A buyer is taking this home. Cancel that first, or change it after.');
    try {
        await rewrite(client, tenantId, id, fields);
    } catch (err) {
        if (err.constraint === 'uq_unit_code') throw conflict('This project already has a home with that number.');
        throw err;
    }
    await note(client, tenantId, actorId, 'unit.changed', 'unit', id);
    return unit(client, tenantId, id);
});

const setStatus = (workspace, actorId, id, status) => locked(workspace, async (client, tenantId) => {
    const current = await unit(client, tenantId, id);
    if (current.inDeal) throw conflict('A buyer is taking this home. Its status follows their booking.');
    await client.query('UPDATE units SET status = $3, updated_at = now() WHERE tenant_id = $1 AND id = $2', [tenantId, id, status]);
    await note(client, tenantId, actorId, 'unit.status', 'unit', id, { status });
    return unit(client, tenantId, id);
});

/** Lets the assistant quote these homes, or stops it. */
const approve = (workspace, actorId, { unitIds, approved }) => locked(workspace, async (client, tenantId) => {
    const { rowCount } = await client.query(
        `UPDATE units SET approved_by = CASE WHEN $3 THEN $4 END, approved_at = CASE WHEN $3 THEN now() END, updated_at = now()
         WHERE tenant_id = $1 AND id = ANY($2::uuid[])`,
        [tenantId, unitIds, approved, actorId],
    );
    if (rowCount !== new Set(unitIds).size) throw notFound('Home');
    await note(client, tenantId, actorId, approved ? 'unit.approved' : 'unit.unapproved', 'workspace', tenantId, { count: rowCount });
    return { count: rowCount };
});

const importList = (workspace, actorId, projectId, { csv, currency }) => {
    let read;
    try {
        read = readUnits(csv);
    } catch (err) {
        if (err instanceof CsvError) throw badRequest(err.message);
        throw err;
    }
    return locked(workspace, async (client, tenantId) => {
        await project(client, tenantId, projectId);
        const { rows } = await client.query(
            `SELECT u.id, lower(u.code) AS code, u.currency,
                    EXISTS (SELECT 1 FROM deals d WHERE d.tenant_id = u.tenant_id AND d.unit_id = u.id AND d.status <> 'cancelled') AS "inDeal"
             FROM units u WHERE u.tenant_id = $1 AND u.project_id = $2`,
            [tenantId, projectId],
        );
        const existing = new Map(rows.map((r) => [r.code, r]));
        const result = { added: 0, changed: 0, unchanged: 0, problems: [...read.problems] };
        for (const row of read.units) {
            const fields = { code: row.code, configuration: row.configuration, areaSqft: row.area, price: row.price, currency, floor: row.floor, note: row.note };
            const known = existing.get(row.code.toLowerCase());
            if (!known) {
                await insert(client, tenantId, actorId, projectId, fields);
                result.added += 1;
            } else if (known.inDeal) {
                result.problems.push({ row: row.row, problem: 'A buyer is taking this home, so it was left as it is.' });
            } else if (await rewrite(client, tenantId, known.id, fields)) result.changed += 1;
            else result.unchanged += 1;
        }
        await note(client, tenantId, actorId, 'unit.imported', 'project', projectId, { added: result.added, changed: result.changed });
        return result;
    });
};

module.exports = { projects, describe, list, add, change, setStatus, approve, importList, unit, insert };
