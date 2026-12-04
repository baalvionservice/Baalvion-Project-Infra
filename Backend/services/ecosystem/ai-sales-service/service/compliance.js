'use strict';
const { inWorkspace, transaction } = require('../db');
const rules = require('../domain/compliance');
const { normalizePhone } = require('../domain/phone');
const { isFuture } = require('../domain/consent');
const secrets = require('../utils/secrets');
const { badRequest, conflict, notFound } = require('../utils/errors');
const { lockWorkspace } = require('./lock');
const audit = require('./audit');

const COLUMNS = `tenant_id, status, details, pan_ciphertext, pan_last4, revision, submitted_at, approved_use_cases,
    approved_numbers, to_char(valid_until, 'YYYY-MM-DD') AS valid_until, requires_preference_check,
    preference_check_days, updated_at`;

const shape = (row) => ({
    status: row?.status ?? 'not_submitted',
    revision: row?.revision ?? 0,
    details: row?.details ?? {},
    panLast4: row?.pan_last4 ?? null,
    submittedAt: row?.submitted_at ?? null,
    updatedAt: row?.updated_at ?? null,
    validUntil: row?.valid_until ?? null,
    requiresPreferenceCheck: row?.requires_preference_check ?? false,
    preferenceCheckDays: row?.preference_check_days ?? null,
    approvedUseCases: row?.approved_use_cases ?? null,
    approvedNumbers: row?.approved_numbers ?? null,
});

const find = async (client, tenantId) => (await client.query(
    `SELECT ${COLUMNS} FROM compliance_profiles WHERE tenant_id = $1`, [tenantId],
)).rows[0];

const history = async (client, tenantId) => (await client.query(
    `SELECT revision, decision, from_status AS "from", to_status AS "to", note, approval, actor_id AS "actorId",
            created_at AS "at" FROM compliance_decisions WHERE tenant_id = $1 ORDER BY id DESC`,
    [tenantId],
)).rows;

async function view(client, workspace, now = new Date()) {
    const profile = shape(await find(client, workspace.id));
    const live = rules.isLive(profile, workspace.timezone, now);
    const summary = {
        status: profile.status,
        callingAllowed: live,
        expired: profile.status === 'approved' && !live,
        approval: profile.status === 'approved' ? {
            useCases: profile.approvedUseCases,
            numbers: profile.approvedNumbers,
            validUntil: profile.validUntil,
            requiresPreferenceCheck: profile.requiresPreferenceCheck,
            preferenceCheckDays: profile.preferenceCheckDays,
        } : null,
    };
    // Sales staff need to know whether they may ring, not the company's papers.
    if (workspace.role === 'sales') return summary;
    return {
        ...summary,
        revision: profile.revision,
        details: profile.details,
        panLast4: profile.panLast4,
        submittedAt: profile.submittedAt,
        missing: rules.missingForSubmission(profile.details, Boolean(profile.panLast4)),
        decisions: await history(client, workspace.id),
    };
}

const get = (workspace) => inWorkspace(workspace.id, (client) => view(client, workspace));

const save = (workspace, actorId, { details, pan, confirmReapproval = false }) => inWorkspace(workspace.id, async (client) => {
    const tenantId = workspace.id;
    await lockWorkspace(client, tenantId);
    const row = await find(client, tenantId);
    if (row?.status === 'approved' && !confirmReapproval) {
        throw conflict('Saving changes switches phone calls off until the new details are approved.', { needsConfirmation: true });
    }
    const status = rules.statusAfterEdit(row?.status ?? 'not_submitted');
    const cipher = pan ? secrets.encrypt(pan, `pan:${tenantId}`) : row?.pan_ciphertext ?? null;
    const last4 = pan ? pan.slice(-4) : row?.pan_last4 ?? null;
    await client.query(
        `INSERT INTO compliance_profiles (tenant_id, status, details, pan_ciphertext, pan_last4, updated_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (tenant_id) DO UPDATE SET status = $2, details = $3, pan_ciphertext = $4, pan_last4 = $5,
             revision = compliance_profiles.revision + 1, updated_by = $6, updated_at = now(),
             approved_use_cases = NULL, approved_numbers = NULL, valid_until = NULL,
             requires_preference_check = NULL, preference_check_days = NULL`,
        [tenantId, status, details, cipher, last4, actorId],
    );
    await audit.record(client, {
        tenantId, actorId, action: 'compliance.saved', entityType: 'compliance', entityId: tenantId,
        detail: { from: row?.status ?? 'not_submitted', to: status, panChanged: Boolean(pan) },
    });
    return view(client, workspace);
});

const submit = (workspace, actorId) => inWorkspace(workspace.id, async (client) => {
    const tenantId = workspace.id;
    await lockWorkspace(client, tenantId);
    const row = await find(client, tenantId);
    if (!row) throw badRequest('Fill in and save the compliance details first.');
    if (!rules.SUBMITTABLE.includes(row.status)) throw conflict(`Details that are "${row.status}" cannot be submitted.`);
    const missing = rules.missingForSubmission(row.details, Boolean(row.pan_last4));
    if (missing.length) throw badRequest('Some required details are missing.', { missing });
    await client.query(
        `UPDATE compliance_profiles SET status = 'under_review', submitted_at = now(), submitted_by = $2,
             updated_at = now() WHERE tenant_id = $1`,
        [tenantId, actorId],
    );
    await audit.record(client, { tenantId, actorId, action: 'compliance.submitted', entityType: 'compliance', entityId: tenantId });
    return view(client, workspace);
});

/** For the contact gate: the approval and the latest register check for one number. */
async function phoneState(client, workspace, phone, now) {
    const profile = shape(await find(client, workspace.id));
    const check = phone ? (await client.query(
        `SELECT result, checked_at AS "checkedAt" FROM preference_checks WHERE tenant_id = $1 AND phone_e164 = $2
         ORDER BY checked_at DESC, id DESC LIMIT 1`,
        [workspace.id, phone],
    )).rows[0] : undefined;
    return { approved: rules.isLive(profile, workspace.timezone, now), preference: rules.preferenceState(profile, check, now) };
}

const callingAllowed = async (client, workspace, now) => rules.isLive(shape(await find(client, workspace.id)), workspace.timezone, now);

/** The kinds of call a live approval covers; none without one. */
async function approvedUseCases(client, workspace, now) {
    const profile = shape(await find(client, workspace.id));
    return rules.isLive(profile, workspace.timezone, now) ? profile.approvedUseCases : [];
}

const addChecks = (workspace, actorId, { numbers, result, source, checkedAt }, now = new Date()) => inWorkspace(workspace.id, async (client) => {
    const tenantId = workspace.id;
    const at = checkedAt ? new Date(checkedAt) : now;
    if (isFuture(at, now)) throw badRequest('A check cannot be dated in the future.');
    await lockWorkspace(client, tenantId);
    const invalid = [];
    const phones = new Set();
    for (const input of numbers) {
        const parsed = normalizePhone(input, workspace.defaultCallingCode);
        if (parsed.ok) phones.add(parsed.e164);
        else invalid.push(input);
    }
    if (phones.size) {
        await client.query(
            `INSERT INTO preference_checks (tenant_id, phone_e164, result, source, checked_at, recorded_by)
             SELECT $1, phone, $3, $4, $5, $6 FROM unnest($2::text[]) AS phone`,
            [tenantId, [...phones], result, source, at, actorId],
        );
        await audit.record(client, {
            tenantId, actorId, action: 'preference.recorded', entityType: 'compliance', entityId: tenantId,
            detail: { result, count: phones.size },
        });
    }
    return { recorded: phones.size, invalid };
});

const listChecks = (workspace) => inWorkspace(workspace.id, async (client) => (await client.query(
    `SELECT id, phone_e164 AS phone, result, source, checked_at AS "checkedAt" FROM preference_checks
     WHERE tenant_id = $1 ORDER BY id DESC LIMIT 100`,
    [workspace.id],
)).rows);

const platform = {
    list: ({ status } = {}) => transaction({ 'app.platform_review': 'on' }, async (client) => (await client.query(
        `SELECT p.tenant_id AS "workspaceId", w.name, p.status, p.revision, p.submitted_at AS "submittedAt"
         FROM compliance_profiles p JOIN workspaces w ON w.id = p.tenant_id
         WHERE ($1::text IS NULL OR p.status = $1) ORDER BY p.submitted_at ASC NULLS LAST, w.name LIMIT 200`,
        [status ?? null],
    )).rows),

    get: (actorId, tenantId) => inWorkspace(tenantId, async (client) => {
        const workspace = (await client.query('SELECT id, name, timezone, is_demo FROM workspaces WHERE id = $1', [tenantId])).rows[0];
        const row = workspace && await find(client, tenantId);
        if (!row) throw notFound('Compliance submission');
        const pan = row.pan_ciphertext ? secrets.decrypt(row.pan_ciphertext, `pan:${tenantId}`) : null;
        await audit.record(client, { tenantId, actorId, action: 'compliance.reviewed', entityType: 'compliance', entityId: tenantId });
        const profile = shape(row);
        return {
            workspaceId: tenantId,
            name: workspace.name,
            isDemo: workspace.is_demo,
            ...profile,
            pan,
            expired: profile.status === 'approved' && !rules.isLive(profile, workspace.timezone, new Date()),
            missing: rules.missingForSubmission(profile.details, Boolean(profile.panLast4)),
            decisions: await history(client, tenantId),
        };
    }),

    decide: (actorId, tenantId, input, now = new Date()) => inWorkspace(tenantId, async (client) => {
        await lockWorkspace(client, tenantId);
        const row = await find(client, tenantId);
        if (!row) throw notFound('Compliance submission');
        const rule = rules.DECISIONS[input.decision];
        if (!rule.from.includes(row.status)) throw conflict(`That decision is not possible while the status is "${row.status}".`);
        if (row.revision !== input.revision) throw conflict('The details changed since you opened them. Reload and read them again.');

        let approval = null;
        if (input.decision === 'approve') {
            const declared = row.details.useCases || [];
            if (!input.approvedUseCases?.length || input.approvedUseCases.some((u) => !declared.includes(u))) {
                throw badRequest('Choose which of the declared kinds of call you approve.');
            }
            if (!input.approvedNumbers) throw badRequest('Record which caller numbers or number series are permitted.');
            const { timezone } = (await client.query('SELECT timezone FROM workspaces WHERE id = $1', [tenantId])).rows[0];
            if (input.validUntil && input.validUntil < rules.dayIn(timezone, now)) throw badRequest('The approval would already have expired.');
            const requires = input.requiresPreferenceCheck !== false;
            approval = {
                useCases: input.approvedUseCases,
                numbers: input.approvedNumbers,
                validUntil: input.validUntil ?? null,
                requiresPreferenceCheck: requires,
                preferenceCheckDays: requires ? input.preferenceCheckDays ?? 7 : null,
            };
        }
        await client.query(
            `UPDATE compliance_profiles SET status = $2, approved_use_cases = $3, approved_numbers = $4, valid_until = $5,
                 requires_preference_check = $6, preference_check_days = $7, updated_by = $8, updated_at = now()
             WHERE tenant_id = $1`,
            [tenantId, rule.to, approval?.useCases ?? null, approval?.numbers ?? null, approval?.validUntil ?? null,
                approval?.requiresPreferenceCheck ?? null, approval?.preferenceCheckDays ?? null, actorId],
        );
        await client.query(
            `INSERT INTO compliance_decisions (tenant_id, revision, decision, from_status, to_status, note, approval, actor_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [tenantId, row.revision, input.decision, row.status, rule.to, input.note, approval, actorId],
        );
        await audit.record(client, {
            tenantId, actorId, action: `compliance.${input.decision}`, entityType: 'compliance', entityId: tenantId,
        });
        return { workspaceId: tenantId, status: rule.to };
    }),
};

module.exports = { get, save, submit, phoneState, callingAllowed, approvedUseCases, addChecks, listChecks, platform };
