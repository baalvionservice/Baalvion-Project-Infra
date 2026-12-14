'use strict';
const { Op } = require('sequelize');
const db = require('../models');
const { sendSuccess, sendPaginated } = require('../utils/response');
const { AppError } = require('../utils/errors');
const { getOrCreateLedgerAccount } = require('../lib/accountProvisioning');
const { isPlatformStaff, hasCrossTenantAccess } = require('../utils/platformAccess');
const { isReservedCode } = require('../utils/partyAccess');

// Resolve an org by integer PK or by external code ('COMP-101').
const resolveOrg = (idOrCode) =>
    (/^\d+$/.test(String(idOrCode))
        ? db.Organization.findByPk(idOrCode)
        : db.Organization.findOne({ where: { code: String(idOrCode) } }));

// Profile fields a non-platform admin may set. Identity (id/tenant_id/code) and compliance
// fields (kyc_status/risk_score/status) are deliberately excluded — they are assigned
// server-side or via the platform-only KYC endpoint, never via client-supplied body.
// Phase 1 company-profile fields (legal_name/industry/business_type/company_size/
// website) are self-serve — a company completing onboarding sets its own profile.
const COMPANY_PROFILE_FIELDS = ['legal_name', 'industry', 'business_type', 'company_size', 'website'];
const ORG_CREATABLE_FIELDS = ['tenant_id', 'code', 'name', 'type', 'country', 'registration_number', 'contact_email', ...COMPANY_PROFILE_FIELDS];
const ORG_UPDATABLE_FIELDS = ['name', 'type', 'country', 'registration_number', 'contact_email', ...COMPANY_PROFILE_FIELDS];

// Returns a NEW object containing only the allowlisted keys present on the source.
const pick = (obj, fields) =>
    fields.reduce((acc, f) => (obj && obj[f] !== undefined ? { ...acc, [f]: obj[f] } : acc), {});

const isPlatformAdmin = (req) => isPlatformStaff(req.auth);

// True when the caller's tenant owns this org. Platform super_admin owns all.
const ownsOrg = (req, org) =>
    isPlatformAdmin(req) || String(org.tenant_id) === String(req.auth && req.auth.tenantId);

// What one company may learn about another. Contact details, registration numbers, KYC state,
// risk score and ledger account stay with the company itself.
const PUBLIC_PROFILE_FIELDS = ['id', 'code', 'name', 'type', 'country', 'status', 'verified_badge', ...COMPANY_PROFILE_FIELDS];
const seesAll = (req, org) => hasCrossTenantAccess(req.auth) || ownsOrg(req, org);
const profileFor = (req, org) => (seesAll(req, org) ? org.toJSON() : pick(org.toJSON(), PUBLIC_PROFILE_FIELDS));

const listOrgs = async (req, res, next) => {
    try {
        const { type, country, status, search, industry, page = 1, limit = 20 } = req.query;
        const where = {};
        if (type) where.type = type;
        if (country) where.country = country;
        if (status) where.status = status;
        if (industry) where.industry = industry;
        if (search) where.name = { [Op.iLike]: `%${search}%` };
        // The list is "my company" unless the supplier directory is asked for. Screens take the
        // first entry to be the caller's own, so it must never be someone else's by default.
        if (!hasCrossTenantAccess(req.auth) && req.query.directory !== 'true') {
            where.tenant_id = req.auth.tenantId || '__no-company__';
        }
        const offset = (Number(page) - 1) * Number(limit);
        const { count, rows } = await db.Organization.findAndCountAll({
            where, limit: Number(limit), offset, order: [['created_at', 'DESC']],
        });
        return sendPaginated(req, res, { items: rows.map((o) => profileFor(req, o)), total: count, page: Number(page), limit: Number(limit) });
    } catch (err) {
        return next(err);
    }
};

const getOrg = async (req, res, next) => {
    try {
        const org = await resolveOrg(req.params.id);
        if (!org) return next(new AppError('NOT_FOUND', 'Organization not found', 404));
        // Phase 2 integration (additive only): verified badge / trust score / risk
        // level / reputation surfaced alongside the existing profile fields — no
        // change to any field already returned here.
        const verification = await require('../service/verification/badge').getPublicSummary(org.id);
        return sendSuccess(req, res, { ...profileFor(req, org), verification });
    } catch (err) {
        return next(err);
    }
};

const createOrg = async (req, res, next) => {
    try {
        const data = pick(req.body, ORG_CREATABLE_FIELDS);
        // Non-platform admins may only create orgs within their own tenant; never trust a
        // client-supplied tenant_id from them.
        if (!isPlatformAdmin(req)) data.tenant_id = req.auth.tenantId;
        if (data.code && !isPlatformAdmin(req) && isReservedCode(data.code)) {
            return next(new AppError('BAD_REQUEST', 'This company code is reserved. Use letters in the code.', 400));
        }
        const org = await db.Organization.create(data);
        return sendSuccess(req, res, org, 201);
    } catch (err) {
        return next(err);
    }
};

const updateOrg = async (req, res, next) => {
    try {
        const org = await resolveOrg(req.params.id);
        if (!org) return next(new AppError('NOT_FOUND', 'Organization not found', 404));
        if (!ownsOrg(req, org)) {
            return next(new AppError('FORBIDDEN', 'Organization belongs to another tenant', 403));
        }
        await org.update(pick(req.body, ORG_UPDATABLE_FIELDS));
        return sendSuccess(req, res, org);
    } catch (err) {
        return next(err);
    }
};

const deleteOrg = async (req, res, next) => {
    try {
        const org = await resolveOrg(req.params.id);
        if (!org) return next(new AppError('NOT_FOUND', 'Organization not found', 404));
        await org.destroy();
        return sendSuccess(req, res, { deleted: true });
    } catch (err) {
        return next(err);
    }
};

const updateKyc = async (req, res, next) => {
    try {
        const org = await resolveOrg(req.params.id);
        if (!org) return next(new AppError('NOT_FOUND', 'Organization not found', 404));
        const { kyc_status, risk_score } = req.body;
        await org.update({ kyc_status, risk_score });
        return sendSuccess(req, res, org);
    } catch (err) {
        return next(err);
    }
};

// Resolves (lazily provisioning on first call) the org's account-service ledger account UUID.
// The frontend calls this before constructing an escrow/ledger request, since those need real
// account ids, not org ids (see lib/accountProvisioning.js).
const getLedgerAccount = async (req, res, next) => {
    try {
        const org = await resolveOrg(req.params.id);
        if (!org) return next(new AppError('NOT_FOUND', 'Organization not found', 404));
        if (!ownsOrg(req, org)) {
            return next(new AppError('FORBIDDEN', 'Organization belongs to another tenant', 403));
        }
        const ctx = {
            tenantId: req.auth && req.auth.tenantId,
            bearer: (req.headers.authorization || '').split(' ')[1] || undefined,
        };
        const ledgerAccountId = await getOrCreateLedgerAccount(org, ctx);
        return sendSuccess(req, res, { orgId: org.id, ledgerAccountId });
    } catch (err) {
        return next(err);
    }
};

// Invite a supplier org to a tender/RFQ. Real, persisted: creates a Notification the invited
// org sees (mirrors the pattern already used for quotation/RFQ notifications) rather than
// inventing a separate token-based invitation subsystem for what is fundamentally a message.
const inviteToTender = async (req, res, next) => {
    try {
        const org = await resolveOrg(req.params.id);
        if (!org) return next(new AppError('NOT_FOUND', 'Organization not found', 404));

        const inviterName = (req.auth && (req.auth.orgName || req.auth.orgCode)) || 'A buyer organization';
        const { rfqId, message } = req.body || {};

        const notification = await db.Notification.create({
            tenant_id: org.tenant_id,
            recipient_org_id: String(org.id),
            type: 'tender_invitation',
            title: 'You have been invited to tender',
            message: message || `${inviterName} has invited you to participate in a tender${rfqId ? ` (RFQ ${rfqId})` : ''}.`,
            entity_type: rfqId ? 'rfq' : 'organization',
            entity_id: rfqId ? String(rfqId) : String(org.id),
        });
        return sendSuccess(req, res, notification, 201);
    } catch (err) {
        return next(err);
    }
};

module.exports = { listOrgs, getOrg, createOrg, updateOrg, deleteOrg, updateKyc, getLedgerAccount, inviteToTender };
