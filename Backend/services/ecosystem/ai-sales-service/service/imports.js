'use strict';
const { createHash } = require('node:crypto');
const { inWorkspace } = require('../db');
const { parseCsv, CsvError } = require('../domain/csv');
const { resolveColumns, readRow } = require('../domain/leadRow');
const { currentConsent } = require('../domain/consent');
const { badRequest, notFound } = require('../utils/errors');
const config = require('../config/appConfig');
const leads = require('./leads');
const lifecycle = require('./lifecycle');
const { lockWorkspace } = require('./lock');
const audit = require('./audit');

// Thrown to roll a preview back after it has run through the real code path.
class Preview extends Error {
    constructor(result) { super('preview'); this.result = result; }
}

function parse(csv, mapping) {
    let parsed;
    try {
        parsed = parseCsv(csv);
    } catch (err) {
        if (err instanceof CsvError) throw badRequest(err.message);
        throw err;
    }
    const { columns, problems } = resolveColumns(parsed.headers, mapping);
    if (problems.length) throw badRequest(problems.join(' '), { headers: parsed.headers });
    if (!parsed.rows.length) throw badRequest('The file has headings but no rows.');
    if (parsed.rows.length > config.limits.importMaxRows) {
        throw badRequest(`Import at most ${config.limits.importMaxRows} rows at a time.`);
    }
    return { rows: parsed.rows, columns };
}

const fingerprintOf = (csv, projectId, mapping) => createHash('sha256')
    .update(JSON.stringify([csv, projectId || null, Object.entries(mapping || {}).sort()]))
    .digest('hex');

const findByPhone = async (client, tenantId, phone) => (await client.query(
    'SELECT id, phone_e164 FROM leads WHERE tenant_id = $1 AND phone_e164 = $2', [tenantId, phone],
)).rows[0];

const findByEmail = async (client, tenantId, email) => (await client.query(
    'SELECT id, phone_e164 FROM leads WHERE tenant_id = $1 AND email = $2 ORDER BY created_at, id', [tenantId, email],
)).rows;

/**
 * Who is this row? The phone number decides. An email only merges two records when they
 * do not carry different phone numbers, since families and offices share addresses.
 */
async function match(client, tenantId, { phone, email }) {
    if (phone) {
        const byPhone = await findByPhone(client, tenantId, phone);
        if (byPhone) return { merge: byPhone };
    }
    if (!email) return {};
    const sameEmail = await findByEmail(client, tenantId, email);
    if (!sameEmail.length) return {};
    if (!phone) return sameEmail.length === 1 ? { merge: sameEmail[0] } : { ambiguous: true };
    const withoutPhone = sameEmail.filter((l) => !l.phone_e164);
    if (sameEmail.length === 1 && withoutPhone.length === 1) return { merge: withoutPhone[0] };
    return { possibleDuplicateOf: sameEmail[0].id };
}

async function saveRow(client, { tenantId, actorId, projectId, reason = 'imported' }, row) {
    const { lead, warnings } = row;
    const found = await match(client, tenantId, lead);
    if (found.ambiguous) return { outcome: 'rejected', errors: ['email_matches_several_leads'], warnings };

    let id;
    if (found.merge) {
        id = found.merge.id;
        // Fill gaps only. A later file never overwrites what is already known.
        await client.query(
            `UPDATE leads SET full_name = COALESCE(full_name, $3), phone_e164 = COALESCE(phone_e164, $4),
                    email = COALESCE(email, $5), source = COALESCE(source, $6), notes = COALESCE(notes, $7),
                    updated_at = now()
             WHERE tenant_id = $1 AND id = $2`,
            [tenantId, id, lead.fullName, lead.phone, lead.email, lead.source, lead.notes],
        );
    } else {
        const { rows } = await client.query(
            `INSERT INTO leads (tenant_id, full_name, phone_e164, email, source, notes, possible_duplicate_of, duplicate_review, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
            [tenantId, lead.fullName, lead.phone, lead.email, lead.source, lead.notes,
                found.possibleDuplicateOf || null, found.possibleDuplicateOf ? 'pending' : null, actorId],
        );
        id = rows[0].id;
        if (found.possibleDuplicateOf) warnings.push('possible_duplicate_same_email');
    }

    if (projectId) {
        await client.query(
            'INSERT INTO lead_projects (tenant_id, lead_id, project_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
            [tenantId, id, projectId],
        );
    }

    let consentAdded = 0;
    if (row.consents.length) {
        // A lead created a moment ago has no history to read.
        const state = currentConsent(found.merge ? await lifecycle.consentHistory(client, tenantId, id) : []);
        for (const consent of row.consents) {
            // A spreadsheet cannot undo an opt-out: that needs a person and evidence.
            if (consent.action === 'granted' && state[consent.channel].status === 'withdrawn') {
                warnings.push(`consent_${consent.channel}_ignored_person_opted_out`);
                continue;
            }
            if (await leads.addConsent(client, tenantId, id, actorId, consent)) consentAdded += 1;
            if (consent.action === 'withdrawn') state[consent.channel] = { status: 'withdrawn' };
        }
    }

    const settled = await lifecycle.settle(client, tenantId, id, { actorId, reason });
    if (settled.suppressed) warnings.push('on_do_not_contact_list');

    return { outcome: found.merge ? 'merged' : 'created', leadId: id, errors: [], warnings, consentAdded };
}

async function processRows(client, ctx, parsed) {
    const results = [];
    const summary = { total: parsed.rows.length, created: 0, merged: 0, rejected: 0, consentRecords: 0, rowsWithWarnings: 0 };
    for (const [index, values] of parsed.rows.entries()) {
        const row = readRow(values, parsed.columns, { defaultCallingCode: ctx.defaultCallingCode });
        const result = row.errors.length
            ? { outcome: 'rejected', errors: row.errors, warnings: row.warnings }
            : await saveRow(client, ctx, row);
        // Row 1 is the heading line, so numbers match what a spreadsheet shows.
        results.push({ rowNumber: index + 2, ...result });
        summary[result.outcome] += 1;
        summary.consentRecords += result.consentAdded || 0;
        if (result.warnings.length) summary.rowsWithWarnings += 1;
    }
    return { summary, results };
}

const publicRow = (r) => ({
    rowNumber: r.rowNumber, outcome: r.outcome, leadId: r.leadId || null, errors: r.errors, warnings: r.warnings,
});

async function run(workspace, actorId, { filename, csv, projectId = null, mapping = {}, dryRun = false }) {
    if (Buffer.byteLength(csv) > config.limits.importMaxBytes) throw badRequest('The file is too large.');
    const parsed = parse(csv, mapping);
    const tenantId = workspace.id;
    const fingerprint = fingerprintOf(csv, projectId, mapping);

    try {
        return await inWorkspace(tenantId, async (client) => {
            // One change at a time per workspace, so two uploads cannot both create a lead.
            await lockWorkspace(client, tenantId);

            if (projectId) {
                const project = await client.query('SELECT 1 FROM projects WHERE tenant_id = $1 AND id = $2', [tenantId, projectId]);
                if (!project.rowCount) throw notFound('Project');
            }

            const previous = await client.query(
                'SELECT id, summary FROM imports WHERE tenant_id = $1 AND fingerprint = $2', [tenantId, fingerprint],
            );
            if (previous.rows[0]) {
                return { importId: previous.rows[0].id, dryRun, alreadyImported: true, summary: previous.rows[0].summary };
            }

            const ctx = { tenantId, actorId, projectId, defaultCallingCode: workspace.defaultCallingCode };
            const { summary, results } = await processRows(client, ctx, parsed);

            if (dryRun) {
                // Lead ids from a preview are discarded with the rollback.
                throw new Preview({
                    importId: null, dryRun: true, alreadyImported: false, summary,
                    rows: results.map((r) => ({ ...publicRow(r), leadId: null })),
                });
            }

            const saved = await client.query(
                `INSERT INTO imports (tenant_id, filename, fingerprint, project_id, summary, created_by)
                 VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
                [tenantId, filename, fingerprint, projectId, summary, actorId],
            );
            const importId = saved.rows[0].id;
            await client.query(
                `INSERT INTO import_rows (tenant_id, import_id, row_number, outcome, lead_id, errors, warnings)
                 SELECT $1, $2, r."rowNumber", r.outcome, r."leadId", r.errors, r.warnings
                 FROM jsonb_to_recordset($3::jsonb)
                   AS r("rowNumber" int, outcome text, "leadId" uuid, errors text[], warnings text[])`,
                [tenantId, importId, JSON.stringify(results.map(publicRow))],
            );
            await audit.record(client, {
                tenantId, actorId, action: 'import.committed', entityType: 'import', entityId: importId, detail: summary,
            });
            return { importId, dryRun: false, alreadyImported: false, summary, rows: results.map(publicRow) };
        });
    } catch (err) {
        if (err instanceof Preview) return err.result;
        throw err;
    }
}

const list = (tenantId) => inWorkspace(tenantId, async (client) => {
    const { rows } = await client.query(
        `SELECT id, filename, project_id, summary, created_by, created_at FROM imports
         WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [tenantId],
    );
    return rows;
});

const get = (tenantId, importId) => inWorkspace(tenantId, async (client) => {
    const found = await client.query(
        'SELECT id, filename, project_id, summary, created_by, created_at FROM imports WHERE tenant_id = $1 AND id = $2',
        [tenantId, importId],
    );
    if (!found.rows[0]) throw notFound('Import');
    const { rows } = await client.query(
        `SELECT row_number AS "rowNumber", outcome, lead_id AS "leadId", errors, warnings
         FROM import_rows WHERE tenant_id = $1 AND import_id = $2 ORDER BY row_number`,
        [tenantId, importId],
    );
    return { ...found.rows[0], rows };
});

module.exports = { run, list, get, saveRow };
