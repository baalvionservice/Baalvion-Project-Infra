'use strict';

const db = require('../models');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');
const { readRawBody, parseMultipart } = require('../utils/multipart');
const config = require('../config/directoryConfig');
const uploadService = require('../service/directory/imageUploadService');
const moderationService = require('../service/directory/imageModerationService');
const storage = require('../service/directory/storage');
const audit = require('../service/directory/auditService');
const imageService = require('../service/directory/imageService');

// Owner image uploads and admin moderation.
//
// Two audiences, one rule: identity comes from the token and authorization is resolved
// server-side. `business_id` in the URL says WHICH listing is being asked about; it never says
// the caller is allowed to touch it.

const ADMIN_ROLES = ['admin', 'owner', 'super_admin'];
const isAdmin = (req) => (req.auth?.roles || []).some((r) => ADMIN_ROLES.includes(r));

const requireUser = (req) => {
    const userId = req.auth?.userId;
    if (!userId) throw new AppError('UNAUTHENTICATED', 'Authentication required', 401);
    return userId;
};
const requireAdmin = (req) => {
    if (!isAdmin(req)) throw new AppError('FORBIDDEN', 'Moderator role required', 403);
    return req.auth.userId;
};

const toAppError = (err) => {
    if (err instanceof AppError) return err;
    if (err && typeof err.status === 'number') {
        const appError = new AppError(err.code || 'ERROR', err.message, err.status);
        if (err.details) appError.details = err.details;
        return appError;
    }
    return err;
};

/**
 * Public shape of an image.
 *
 * Storage keys, quarantine keys and the uploader's id are all withheld. A storage key is an
 * internal address — publishing it invites direct probing of the object store — and who
 * uploaded a photo is nobody else's business.
 */
const serializeImage = (image, { forModerator = false } = {}) => {
    const base = {
        id: image.id,
        // Only an APPROVED image has a live public URL. For anything else the field is null
        // rather than a URL that would 404 or, worse, resolve.
        url: image.status === 'active' ? image.url : null,
        alt: image.alt_text || null,
        caption: image.caption || null,
        status: image.status,
        isPrimary: Boolean(image.is_primary),
        position: image.position,
        width: image.width || null,
        height: image.height || null,
        createdAt: image.created_at,
    };
    if (!forModerator) return base;
    return {
        ...base,
        businessId: image.business_id,
        business: image.business
            ? { id: image.business.id, name: image.business.name, slug: image.business.slug }
            : undefined,
        sourceLayer: image.source_layer,
        uploadedBy: image.uploaded_by_user_id,
        // The type read from the file's own bytes — the number a moderator actually wants.
        detectedType: image.detected_type,
        byteSize: image.byte_size,
        originalFilename: image.original_filename,
        moderatedBy: image.moderated_by,
        moderatedAt: image.moderated_at,
        rejectionReason: image.rejection_reason,
    };
};

// --- owner upload ---------------------------------------------------------------------------

exports.uploadImages = async (req, res, next) => {
    try {
        const userId = requireUser(req);
        const businessId = req.params.businessId;

        // The cap is applied while READING, not after. A request larger than the per-request
        // budget is destroyed mid-stream rather than buffered in full and then refused.
        const limit = config.uploads.maxBytes * config.uploads.maxImagesPerRequest;
        let raw;
        try {
            raw = await readRawBody(req, limit);
        } catch (err) {
            throw new AppError(err.code || 'PAYLOAD_TOO_LARGE', err.message, err.status || 413);
        }

        const parts = parseMultipart(raw, req.headers['content-type']);
        const files = parts.filter((p) => p.filename && p.data && p.data.length > 0);
        const fields = Object.fromEntries(
            parts.filter((p) => !p.filename).map((p) => [p.name, p.data.toString('utf8')]),
        );

        if (files.length === 0) throw new AppError('NO_FILE', 'No image file was supplied', 400);
        if (files.length > config.uploads.maxImagesPerRequest) {
            throw new AppError(
                'TOO_MANY_FILES',
                `At most ${config.uploads.maxImagesPerRequest} images may be uploaded per request`,
                413,
            );
        }

        const accepted = [];
        const rejected = [];
        for (const file of files) {
            try {
                const { image } = await uploadService.uploadOwnerImage(db, {
                    businessId,
                    userId,
                    buffer: file.data,
                    filename: file.filename,
                    // The client's claim. Verified against magic bytes inside the service.
                    declaredMime: file.contentType,
                    altText: fields.alt_text || null,
                    caption: fields.caption || null,
                }, { actorRole: (req.auth.roles || [])[0] || 'user' });
                accepted.push(serializeImage(image));
            } catch (err) {
                // An authorization failure is fatal for the whole request — it is not a
                // per-file problem and must not be reported as one bad file among many.
                if (err.status === 401 || err.status === 403) throw err;

                rejected.push({
                    filename: uploadService.sanitizeFilename(file.filename),
                    code: err.code || 'UPLOAD_REJECTED',
                    message: err.message,
                });
                await audit.record(db, {
                    action: audit.ACTIONS.IMAGE_UPLOAD_REJECTED,
                    entityType: 'business', entityId: businessId,
                    actorId: userId, actorRole: (req.auth.roles || [])[0] || 'user',
                    after: { code: err.code || 'UPLOAD_REJECTED' },
                    reason: err.message, });
            }
        }

        // 207 when the request was partly accepted, so a client can tell "all good" from
        // "three of five landed" without parsing the body.
        const status = accepted.length === 0 ? 422 : (rejected.length > 0 ? 207 : 201);
        sendSuccess(req, res, {
            accepted,
            rejected,
            // Said explicitly, because "uploaded" is easily read as "published".
            message: accepted.length
                ? 'Uploaded. Images are reviewed before they appear on your listing.'
                : 'No images were accepted.',
        }, status);
    } catch (err) { next(toAppError(err)); }
};

/** The owner's own view: every image on their listing, including pending and rejected ones. */
exports.listOwnerImages = async (req, res, next) => {
    try {
        const userId = requireUser(req);
        const businessId = req.params.businessId;
        // Ownership resolved from an approved claim, server-side.
        const ownerEditService = require('../service/directory/ownerEditService');
        await ownerEditService.requireOwnership(db, { businessId, userId });

        const images = await db.DirectoryBusinessImage.findAll({
            where: { business_id: businessId },
            order: [['is_primary', 'DESC'], ['position', 'ASC'], ['created_at', 'ASC']],
            limit: 100,
        });
        sendSuccess(req, res, {
            images: images.map((i) => ({
                ...serializeImage(i),
                rejectionReason: i.status === 'rejected' ? i.rejection_reason : null,
            })),
            limits: {
                maxBytes: config.uploads.maxBytes,
                maxPerBusiness: config.uploads.maxImagesPerBusiness,
                maxPerRequest: config.uploads.maxImagesPerRequest,
                acceptedTypes: [...uploadService.ACCEPTED_TYPES],
            },
        });
    } catch (err) { next(toAppError(err)); }
};

/** An owner withdrawing their own image. Provider media is not theirs to remove. */
exports.removeOwnImage = async (req, res, next) => {
    try {
        const userId = requireUser(req);
        const image = await db.DirectoryBusinessImage.findByPk(req.params.imageId);
        if (!image) throw new AppError('NOT_FOUND', 'Image not found', 404);

        const ownerEditService = require('../service/directory/ownerEditService');
        await ownerEditService.requireOwnership(db, { businessId: image.business_id, userId });

        // A licence to DISPLAY a provider's photograph is not a licence to hand editorial
        // control of it to a third party.
        if (!imageService.canMutate(image, { isOwner: true })) {
            throw new AppError('FORBIDDEN', 'This image was not supplied by you and cannot be removed', 403);
        }

        await db.sequelize.transaction((transaction) =>
            moderationService.removeImage(db, {
                imageId: image.id, reviewerId: userId, reviewerRole: 'owner',
                reason: 'removed by the listing owner',
            }, { transaction }));

        await moderationService.invalidateFor(db, image.business_id);
        sendSuccess(req, res, { id: image.id, status: 'removed' });
    } catch (err) { next(toAppError(err)); }
};

// --- admin moderation -------------------------------------------------------------------------

exports.listPendingImages = async (req, res, next) => {
    try {
        requireAdmin(req);
        const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
        const perPage = Math.min(Math.max(Number.parseInt(req.query.perPage, 10) || 25, 1), 100);
        const { rows, count } = await moderationService.listPending(db, { page, perPage });
        sendSuccess(req, res, {
            images: rows.map((i) => serializeImage(i, { forModerator: true })),
            total: count, page, perPage,
        });
    } catch (err) { next(toAppError(err)); }
};

/** One image plus a short-lived URL for its quarantined bytes. Moderators only. */
exports.getImageForReview = async (req, res, next) => {
    try {
        requireAdmin(req);
        const { image, previewUrl } = await moderationService.reviewView(db, req.params.imageId);
        sendSuccess(req, res, {
            image: serializeImage(image, { forModerator: true }),
            // Null when the driver cannot mint one; the moderator then uses the stream
            // endpoint below rather than a guessable path.
            previewUrl,
            previewStreamPath: `/admin/directory/images/${image.id}/preview`,
            audit: await audit.historyFor(db, 'business_image', image.id),
        });
    } catch (err) { next(toAppError(err)); }
};

/**
 * Streams a QUARANTINED image to an authenticated moderator.
 *
 * The only way to see an unapproved image. It is served through this authenticated handler
 * rather than a public path so nothing in quarantine is ever reachable by URL alone, whatever
 * the storage driver's capabilities.
 */
exports.previewImage = async (req, res, next) => {
    try {
        requireAdmin(req);
        const image = await db.DirectoryBusinessImage.findByPk(req.params.imageId);
        if (!image) throw new AppError('NOT_FOUND', 'Image not found', 404);
        const key = image.storage_key || image.quarantine_key;
        if (!key) throw new AppError('NOT_FOUND', 'Image has no stored object', 404);

        const visibility = image.status === 'active' ? 'public' : 'quarantine';
        const buffer = await storage.get(key, { visibility });
        res.setHeader('Content-Type', image.mime_type || 'image/jpeg');
        // Never cached by a shared cache: this is unmoderated content behind an auth check.
        res.setHeader('Cache-Control', 'no-store, private');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(buffer);
    } catch (err) { next(toAppError(err)); }
};

exports.approveImage = async (req, res, next) => {
    try {
        const reviewerId = requireAdmin(req);
        const image = await db.sequelize.transaction((transaction) =>
            moderationService.approveImage(db, {
                imageId: req.params.imageId,
                reviewerId,
                reviewerRole: (req.auth.roles || [])[0] || 'admin',
                makePrimary: req.body?.makePrimary === true,
                note: req.body?.note || null,
            }, { transaction }));

        // Outside the transaction: the decision must stand even if the frontend is unreachable.
        const invalidation = await moderationService.invalidateFor(db, image.business_id);
        sendSuccess(req, res, {
            image: serializeImage(image, { forModerator: true }),
            invalidatedPaths: invalidation.paths,
        });
    } catch (err) { next(toAppError(err)); }
};

exports.rejectImage = async (req, res, next) => {
    try {
        const reviewerId = requireAdmin(req);
        const reason = req.body?.reason;
        if (!reason) throw new AppError('REASON_REQUIRED', 'A rejection reason is required', 400);
        const image = await db.sequelize.transaction((transaction) =>
            moderationService.rejectImage(db, {
                imageId: req.params.imageId, reviewerId,
                reviewerRole: (req.auth.roles || [])[0] || 'admin', reason,
            }, { transaction }));
        // No invalidation: a rejected image was never public, so no cached page can show it.
        sendSuccess(req, res, { image: serializeImage(image, { forModerator: true }) });
    } catch (err) { next(toAppError(err)); }
};

exports.removeImage = async (req, res, next) => {
    try {
        const reviewerId = requireAdmin(req);
        const image = await db.sequelize.transaction((transaction) =>
            moderationService.removeImage(db, {
                imageId: req.params.imageId, reviewerId,
                reviewerRole: (req.auth.roles || [])[0] || 'admin',
                reason: req.body?.reason || null,
            }, { transaction }));
        const invalidation = await moderationService.invalidateFor(db, image.business_id);
        sendSuccess(req, res, {
            image: serializeImage(image, { forModerator: true }),
            invalidatedPaths: invalidation.paths,
        });
    } catch (err) { next(toAppError(err)); }
};

exports.setPrimaryImage = async (req, res, next) => {
    try {
        const reviewerId = requireAdmin(req);
        const image = await db.sequelize.transaction((transaction) =>
            moderationService.setPrimary(db, {
                imageId: req.params.imageId, reviewerId,
                reviewerRole: (req.auth.roles || [])[0] || 'admin',
            }, { transaction }));
        const invalidation = await moderationService.invalidateFor(db, image.business_id);
        sendSuccess(req, res, {
            image: serializeImage(image, { forModerator: true }),
            invalidatedPaths: invalidation.paths,
        });
    } catch (err) { next(toAppError(err)); }
};
