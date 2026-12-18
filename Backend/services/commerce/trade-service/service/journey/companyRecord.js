'use strict';
/**
 * The company's own entry in trade.organizations: the list that requests, invitations and email alerts
 * look in. Signing in creates no entry, so each company adds its own the first time.
 *
 * The type is taken from the signed-in session, never from the request. Public sign-up can only make a
 * buyer or a seller; every other type exists only because platform staff created or approved it, so a
 * new entry is active. An entry that staff later suspend stays suspended: nothing here changes status.
 */
const { AppError } = require('../../utils/errors');
const db = require('./db');

const STORED_TYPE = Object.freeze({
    buyer: 'buyer', seller: 'seller', logistics_provider: 'carrier', trade_agent: 'trade_agent',
    bank: 'bank', insurance_provider: 'insurer', regulator: 'regulator',
});
const EDITORS = new Set(['owner', 'admin', 'super_admin']);
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

const bad = (m) => new AppError('VALIDATION_ERROR', m, 422);
const forbidden = (m) => new AppError('FORBIDDEN', m, 403);

const view = (r) => ({ name: r.name, contactEmail: r.contact_email, country: r.country, registrationNumber: r.registration_number, type: r.type, status: r.status });

async function find(sq, orgId, transaction) {
    const [rows] = await sq.query(
        'SELECT id, name, contact_email, country, registration_number, type::text AS type, status::text AS status FROM trade.organizations WHERE tenant_id = :org ORDER BY id LIMIT 1',
        { replacements: { org: String(orgId) }, transaction },
    );
    return rows[0] || null;
}

async function mine({ orgId, orgType, role }) {
    const row = await find(db.mainPool(), orgId);
    return { record: row ? view(row) : null, canEdit: EDITORS.has(role), canBeListed: Boolean(STORED_TYPE[orgType]) };
}

async function save({ orgId, orgType, role, input = {} }) {
    const type = STORED_TYPE[orgType];
    if (!type) throw forbidden('This kind of account is not listed as a trading company.');
    if (!EDITORS.has(role)) throw forbidden('Only an owner or admin of your company can change its details.');
    const text = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
    const name = text(input.name, 255);
    const email = text(input.contactEmail, 255).toLowerCase();
    const country = text(input.country, 100) || null;
    const registration = text(input.registrationNumber, 100) || null;
    if (name.length < 2) throw bad('Enter your company name.');
    if (!EMAIL.test(email)) throw bad('Enter one email address where requests should reach you.');

    const sq = db.mainPool();
    return sq.transaction(async (transaction) => {
        // Two quick saves must not create two entries for one company.
        await sq.query('SELECT pg_advisory_xact_lock(hashtext(:org))', { replacements: { org: String(orgId) }, transaction });
        const existing = await find(sq, orgId, transaction);
        const values = { org: String(orgId), name, email, country, registration, type };
        if (existing) {
            await sq.query(
                'UPDATE trade.organizations SET name = :name, contact_email = :email, country = :country, registration_number = :registration, updated_at = now() WHERE id = :id',
                { replacements: { ...values, id: existing.id }, transaction },
            );
        } else {
            await sq.query(
                `INSERT INTO trade.organizations (tenant_id, name, type, status, contact_email, country, registration_number, created_at, updated_at)
                 VALUES (:org, :name, :type, 'active', :email, :country, :registration, now(), now())`,
                { replacements: values, transaction },
            );
        }
        return view(await find(sq, orgId, transaction));
    });
}

module.exports = { mine, save, STORED_TYPE };
