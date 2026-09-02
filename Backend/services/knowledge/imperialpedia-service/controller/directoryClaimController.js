'use strict';

const db = require('../models');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');
const claimService = require('../service/directory/claimService');
const ownerEditService = require('../service/directory/ownerEditService');
const auditService = require('../service/directory/auditService');
const profileService = require('../service/directory/profileService');
const cacheInvalidation = require('../service/directory/cacheInvalidationService');
const {
    submitClaimSchema, completeVerificationSchema, rejectClaimSchema,
    approveClaimSchema, revokeClaimSchema, listClaimsQuerySchema, ownerEditSchema,
} = require('../validators/directorySchemas');

// Ownership claims: the claimant surface, the owner surface, and the reviewer surface.
//
// One rule governs every handler here: IDENTITY COMES FROM THE TOKEN, NEVER FROM THE BODY.
// `req.auth.userId` decides who the actor is; `claimant_user_id`, `reviewer_id` and ownership
// are never read from request input. A request that names a user id is ignoring it, which is
// what makes an IDOR attempt fail rather than succeed as somebody else.

const ADMIN_ROLES = ['admin', 'owner', 'super_admin'];
const isAdmin = (req) => (req.auth?.roles || []).some((r) => ADMIN_ROLES.includes(r));

const validate = (schema, data) => {
    const result = schema.safeParse(data);
    if (!result.success) {
        const err = new AppError('VALIDATION_ERROR', 'Validation failed', 400);
        err.details = result.error.flatten();
        throw err;
    }
    return result.data;
};

/**
 * Translates a service-layer error into the transport-layer error the handler understands.
 *
 * ClaimError / OwnerEditError / AttributeError carry a `status` and a `code` but are not
 * AppError instances, and errorMiddleware maps anything that is not an AppError to a 500 —
 * so without this a "you already have an open claim" surfaces as a server fault. Mirrors the
 * existing `err.status ? new AppError(...)` translation in directoryImportController.
 */
const toAppError = (err) => {
    if (err instanceof AppError) return err;
    if (err && typeof err.status === 'number') {
        const appError = new AppError(err.code || 'ERROR', err.message, err.status);
        if (err.details) appError.details = err.details;
        return appError;
    }
    return err;
};

const requireUser = (req) => {
    const userId = req.auth?.userId;
    if (!userId) throw new AppError('UNAUTHENTICATED', 'Authentication required', 401);
    return userId;
};

const requireAdmin = (req) => {
    if (!isAdmin(req)) throw new AppError('FORBIDDEN', 'Reviewer role required', 403);
    return req.auth.userId;
};

// What a claimant may see of their own claim. Deliberately excludes the token hash and every
// reviewer-internal note — a claimant sees the decision, not the deliberation.
const serializeClaimForClaimant = (claim) => ({
    id: claim.id,
    business_id: claim.business_id,
    status: claim.status,
    verification_method: claim.verification_method,
    verification_reference: claim.verification_reference,
    verification_completed_at: claim.verification_completed_at,
    verification_expires_at: claim.verification_expires_at,
    // Masked destination and channel only — never the address, never the code, never the hash.
    verification_destination_masked: claim.verification_destination_masked,
    verification_channel: claim.verification_channel,
    submitted_at: claim.submitted_at,
    reviewed_at: claim.reviewed_at,
    rejection_reason: claim.rejection_reason,
});

// Reviewers additionally see who claimed it and the internal note. Still never the token hash.
const serializeClaimForReviewer = (claim) => ({
    ...serializeClaimForClaimant(claim),
    claimant_user_id: claim.claimant_user_id,
    claimant_note: claim.claimant_note,
    reviewer_id: claim.reviewer_id,
    reviewer_note: claim.reviewer_note,
    revoked_at: claim.revoked_at,
    business: claim.business
        ? { id: claim.business.id, name: claim.business.name, slug: claim.business.slug, status: claim.business.status }
        : undefined,
});

// --- claimant -----------------------------------------------------------------------------

exports.submitClaim = async (req, res, next) => {
    try {
        const userId = requireUser(req);
        const input = validate(submitClaimSchema, req.body);

        const { claim, requiresVerification } = await db.sequelize.transaction((transaction) =>
            claimService.submitClaim(db, {
                businessId: input.businessId,
                userId,
                verificationMethod: input.verificationMethod,
                verificationReference: input.verificationReference,
                note: input.note,
            }, { transaction, actor: auditService.actorFrom(req) }));

        sendSuccess(req, res, {
            claim: serializeClaimForClaimant(claim),
            // No code is generated here and none is returned. When a challenge is required the
            // client calls the send endpoint, and the code goes to the destination on the
            // BUSINESS record — never back through this response.
            verification: {
                required: requiresVerification,
                method: claim.verification_method,
                sendPath: requiresVerification
                    ? `/directory/claims/${claim.id}/verification/send`
                    : null,
            },
        }, 201);
    } catch (err) { next(toAppError(err)); }
};

/**
 * Generates and sends a verification code.
 *
 * Separate from submission so a delivery outage cannot fail a claim, and so a resend has one
 * code path rather than two. The response carries the MASKED destination only — never the
 * code, never the unmasked address. A claimant who cannot already see the listing's contact
 * details must not learn them by starting a claim.
 */
exports.sendVerification = async (req, res, next) => {
    try {
        const userId = requireUser(req);
        const result = await db.sequelize.transaction((transaction) =>
            claimService.sendVerificationCode(db, {
                claimId: req.params.claimId,
                userId,
                isAdmin: isAdmin(req),
            }, { transaction }));

        sendSuccess(req, res, {
            claim: serializeClaimForClaimant(result.claim),
            delivery: {
                channel: result.channel,
                // "o****@example.com" — enough for the right person to recognise, useless to
                // anyone else.
                destination: result.maskedDestination,
                expiresAt: result.expiresAt,
            },
            message: 'A verification code has been sent. Entering it confirms your contact details; '
                + 'a reviewer still checks your claim.',
        });
    } catch (err) { next(toAppError(err)); }
};

exports.completeVerification = async (req, res, next) => {
    try {
        const userId = requireUser(req);
        const input = validate(completeVerificationSchema, req.body);
        const claim = await db.sequelize.transaction((transaction) =>
            claimService.completeVerification(db, {
                claimId: req.params.claimId, userId, token: input.code || input.token,
            }, { transaction }));
        sendSuccess(req, res, {
            claim: serializeClaimForClaimant(claim),
            // Deliberate wording. NOT "your business is verified" — a completed code proves
            // control of a contact channel, nothing more, and the claim is still pending.
            message: 'Contact verification completed. Your claim is awaiting review.',
        });
    } catch (err) { next(toAppError(err)); }
};

exports.listMyClaims = async (req, res, next) => {
    try {
        const userId = requireUser(req);
        const { page, perPage } = validate(listClaimsQuerySchema, req.query);
        const { rows, count } = await db.DirectoryBusinessClaim.findAndCountAll({
            // Scoped to the token's user. There is no parameter that widens this.
            where: { claimant_user_id: userId },
            include: [{ association: 'business', attributes: ['id', 'name', 'slug', 'status'] }],
            order: [['submitted_at', 'DESC']],
            limit: perPage, offset: (page - 1) * perPage,
        });
        sendSuccess(req, res, {
            claims: rows.map((c) => ({
                ...serializeClaimForClaimant(c),
                business: c.business
                    ? { id: c.business.id, name: c.business.name, slug: c.business.slug, status: c.business.status }
                    : null,
            })),
            total: count, page, perPage,
        });
    } catch (err) { next(toAppError(err)); }
};

exports.cancelClaim = async (req, res, next) => {
    try {
        const userId = requireUser(req);
        const claim = await db.sequelize.transaction((transaction) =>
            claimService.cancelClaim(db, { claimId: req.params.claimId, userId }, { transaction }));
        sendSuccess(req, res, { claim: serializeClaimForClaimant(claim) });
    } catch (err) { next(toAppError(err)); }
};

// --- owner (approved claimant) --------------------------------------------------------------

// The claimed-business dashboard, deliberately minimal: the listing as the owner sees it plus
// the claim's state. Not a SaaS console — just enough to view and correct a listing.
exports.getOwnedBusiness = async (req, res, next) => {
    try {
        const userId = requireUser(req);
        const businessId = req.params.businessId;
        // Ownership is resolved server-side from the token. A caller cannot assert it.
        const claim = await ownerEditService.requireOwnership(db, { businessId, userId });

        const business = await profileService.loadForProfile(db, businessId);

        // Per-field origin, for the owner's own listing.
        //
        // Deliberately NOT the admin provenance view: it says whether a value came from the
        // owner or from a data source, and never names the provider. Which vendor supplied a
        // field is commercial information; that a field "came from a data source and may be
        // out of date" is exactly what the owner needs in order to know what to correct.
        const provenance = business.field_provenance || {};
        const fieldOrigins = Object.fromEntries(
            ownerEditService.OWNER_EDITABLE_FIELDS.map((field) => [
                field,
                provenance[field]?.layer === 'owner' ? 'owner'
                    : provenance[field] ? 'source'
                        : 'none',
            ]),
        );

        sendSuccess(req, res, {
            business: profileService.serializeProfile(business, { viewerClaim: claim }),
            claim: serializeClaimForClaimant(claim),
            editableFields: ownerEditService.OWNER_EDITABLE_FIELDS,
            fieldOrigins,
        });
    } catch (err) { next(toAppError(err)); }
};

exports.updateOwnedBusiness = async (req, res, next) => {
    try {
        const userId = requireUser(req);
        const fields = validate(ownerEditSchema, req.body);
        if (Object.keys(fields).length === 0) {
            throw new AppError('VALIDATION_ERROR', 'No editable fields supplied', 400);
        }

        const { business, changedFields } = await db.sequelize.transaction((transaction) =>
            ownerEditService.applyOwnerEdits(db, {
                businessId: req.params.businessId,
                userId,
                fields,
                actorRole: (req.auth.roles || [])[0] || 'user',
            }, { transaction }));

        // An owner edit changes page CONTENT but not whether the page may be indexed, so the
        // sitemap cache is deliberately left alone.
        const invalidation = await cacheInvalidation.invalidateBusiness(db, business.id, {
            indexabilityChanged: false,
        });

        const reloaded = await profileService.loadForProfile(db, business.id);
        sendSuccess(req, res, {
            business: profileService.serializeProfile(reloaded, { viewerClaim: true }),
            changedFields,
            invalidatedPaths: invalidation.paths,
        });
    } catch (err) { next(toAppError(err)); }
};

// --- reviewer / admin -----------------------------------------------------------------------

exports.listClaims = async (req, res, next) => {
    try {
        requireAdmin(req);
        const { page, perPage, status, business_id: businessId } = validate(listClaimsQuerySchema, req.query);
        const where = {};
        if (status) where.status = status;
        if (businessId) where.business_id = businessId;

        const { rows, count } = await db.DirectoryBusinessClaim.findAndCountAll({
            where,
            include: [{ association: 'business', attributes: ['id', 'name', 'slug', 'status'] }],
            order: [['submitted_at', 'ASC']], // oldest first: a review queue, not a feed
            limit: perPage, offset: (page - 1) * perPage,
        });
        sendSuccess(req, res, {
            claims: rows.map(serializeClaimForReviewer), total: count, page, perPage,
        });
    } catch (err) { next(toAppError(err)); }
};

/**
 * Everything a reviewer needs to decide, in one response: the claim, the listing, its provider
 * sources and the per-field provenance. Reviewer-only — which vendor supplied which field is
 * commercial information and is never part of a public payload.
 */
exports.getClaimForReview = async (req, res, next) => {
    try {
        requireAdmin(req);
        const claim = await db.DirectoryBusinessClaim.findByPk(req.params.claimId, {
            include: [{ association: 'business', attributes: ['id', 'name', 'slug', 'status'] }],
        });
        if (!claim) throw new AppError('NOT_FOUND', 'Claim not found', 404);

        const business = await profileService.loadForProfile(db, claim.business_id);
        const sources = await db.DirectoryBusinessSource.findAll({
            where: { business_id: claim.business_id },
            include: [{ association: 'provider', attributes: ['id', 'provider_key', 'name', 'priority'] }],
            // field_values is what a reviewer needs to compare against the claim; raw_payload
            // is the untouched vendor blob and is deliberately not shipped.
            attributes: ['id', 'provider_id', 'external_id', 'status', 'field_values', 'last_seen_at'],
        });

        sendSuccess(req, res, {
            claim: serializeClaimForReviewer(claim),
            business: profileService.serializeProfile(business),
            provenance: profileService.fieldProvenance(business),
            sources: sources.map((s) => ({
                id: s.id,
                provider: s.provider ? { key: s.provider.provider_key, name: s.provider.name, priority: s.provider.priority } : null,
                external_id: s.external_id,
                status: s.status,
                field_values: s.field_values,
                last_seen_at: s.last_seen_at,
            })),
            audit: await auditService.historyFor(db, 'business_claim', claim.id),
        });
    } catch (err) { next(toAppError(err)); }
};

exports.approveClaim = async (req, res, next) => {
    try {
        const reviewerId = requireAdmin(req);
        const { note } = validate(approveClaimSchema, req.body || {});
        const claim = await db.sequelize.transaction((transaction) =>
            claimService.approveClaim(db, {
                claimId: req.params.claimId, reviewerId,
                reviewerRole: (req.auth.roles || [])[0] || 'admin', note,
            }, { transaction }));

        // Verification status is part of the rendered page, so the cached surfaces must go.
        await cacheInvalidation.invalidateBusiness(db, claim.business_id, { indexabilityChanged: false });
        sendSuccess(req, res, { claim: serializeClaimForReviewer(claim) });
    } catch (err) { next(toAppError(err)); }
};

exports.rejectClaim = async (req, res, next) => {
    try {
        const reviewerId = requireAdmin(req);
        const { reason } = validate(rejectClaimSchema, req.body || {});
        const claim = await db.sequelize.transaction((transaction) =>
            claimService.rejectClaim(db, {
                claimId: req.params.claimId, reviewerId,
                reviewerRole: (req.auth.roles || [])[0] || 'admin', reason,
            }, { transaction }));
        sendSuccess(req, res, { claim: serializeClaimForReviewer(claim) });
    } catch (err) { next(toAppError(err)); }
};

exports.revokeClaim = async (req, res, next) => {
    try {
        const reviewerId = requireAdmin(req);
        const { reason } = validate(revokeClaimSchema, req.body || {});
        const { claim, restoredFields } = await db.sequelize.transaction((transaction) =>
            claimService.revokeClaim(db, {
                claimId: req.params.claimId, reviewerId,
                reviewerRole: (req.auth.roles || [])[0] || 'admin', reason,
            }, { transaction }));

        await cacheInvalidation.invalidateBusiness(db, claim.business_id, { indexabilityChanged: false });
        sendSuccess(req, res, {
            claim: serializeClaimForReviewer(claim),
            // Named explicitly so a reviewer can see exactly what reverted to provider data.
            restoredFields,
        });
    } catch (err) { next(toAppError(err)); }
};

/** Per-field origin for one business — the "where did this come from?" reviewer view. */
exports.getBusinessProvenance = async (req, res, next) => {
    try {
        requireAdmin(req);
        const business = await db.DirectoryBusiness.findByPk(req.params.businessId);
        if (!business) throw new AppError('NOT_FOUND', 'Business not found', 404);
        sendSuccess(req, res, {
            business_id: business.id,
            provenance: profileService.fieldProvenance(business),
            audit: await auditService.historyFor(db, 'business', business.id),
        });
    } catch (err) { next(toAppError(err)); }
};
