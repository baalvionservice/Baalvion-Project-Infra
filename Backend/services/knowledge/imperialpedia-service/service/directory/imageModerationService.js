'use strict';

const storage = require('./storage');
const audit = require('./auditService');
const cacheInvalidation = require('./cacheInvalidationService');

// Image moderation: the only place an uploaded image can become public.
//
// `approve` is the sole code path that writes to the public storage subtree and the sole path
// that moves an image to status 'active'. Nothing in the upload path can do either, so an
// unreviewed file cannot reach a public URL even if the upload code has a bug.
//
// The `AutomatedModerationProvider` seam at the bottom exists so an image-classification
// service can be added later WITHOUT changing this flow: it would produce a recommendation
// that a human confirms, or auto-reject the clear-cut cases. Nothing here calls an AI service
// today, because the project has none — a stub that pretended to moderate would be worse than
// an honest manual queue.

class ModerationError extends Error {
    constructor(message, code = 'MODERATION_ERROR', status = 422) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

/**
 * Approves a pending image and publishes it.
 *
 * Order matters: the bytes are copied to public storage BEFORE the row is marked active. The
 * reverse order would leave a window in which the profile advertises an image whose object
 * does not exist yet — a broken image on a live page. If the copy fails, nothing is published
 * and the row stays pending, which is a retryable state rather than a corrupt one.
 */
async function approveImage(db, { imageId, reviewerId, reviewerRole = 'admin', makePrimary = false, note = null }, { transaction = null } = {}) {
    const image = await db.DirectoryBusinessImage.findByPk(imageId, { transaction });
    if (!image) throw new ModerationError('Image not found', 'NOT_FOUND', 404);
    if (image.status !== 'pending') {
        throw new ModerationError(`Cannot approve an image with status "${image.status}"`, 'NOT_PENDING', 409);
    }
    if (!image.quarantine_key || !image.storage_key) {
        throw new ModerationError('Image has no stored object to publish', 'MISSING_OBJECT', 422);
    }

    // The normalised derivative is what gets published — never the original bytes. The
    // original stays in quarantine as the provenance record.
    await storage.promote(image.storage_key, image.storage_key, { contentType: image.mime_type || 'image/jpeg' });
    if (image.thumbnail_key) {
        await storage.promote(image.thumbnail_key, image.thumbnail_key, { contentType: 'image/jpeg' });
    }

    await image.update({
        status: 'active',
        url: storage.publicUrl(image.storage_key),
        moderated_by: reviewerId,
        moderated_at: new Date(),
        rejection_reason: null,
    }, { transaction });

    if (makePrimary) await setPrimary(db, { imageId: image.id, reviewerId, reviewerRole }, { transaction });

    await audit.record(db, {
        action: audit.ACTIONS.IMAGE_MODERATION_APPROVED,
        entityType: 'business_image', entityId: image.id,
        actorId: reviewerId, actorRole: reviewerRole,
        before: { status: 'pending' },
        after: { status: 'active', is_primary: Boolean(makePrimary) },
        reason: note, transaction,
    });

    return image;
}

/**
 * Rejects a pending image. The row and the quarantined object are both retained — a rejection
 * that destroyed the evidence would make an appeal or an audit impossible — but nothing is
 * ever copied to public storage.
 */
async function rejectImage(db, { imageId, reviewerId, reviewerRole = 'admin', reason }, { transaction = null } = {}) {
    if (!reason || !String(reason).trim()) {
        throw new ModerationError('A rejection reason is required', 'REASON_REQUIRED', 422);
    }
    const image = await db.DirectoryBusinessImage.findByPk(imageId, { transaction });
    if (!image) throw new ModerationError('Image not found', 'NOT_FOUND', 404);
    if (image.status !== 'pending') {
        throw new ModerationError(`Cannot reject an image with status "${image.status}"`, 'NOT_PENDING', 409);
    }

    await image.update({
        status: 'rejected',
        moderated_by: reviewerId,
        moderated_at: new Date(),
        rejection_reason: String(reason).slice(0, 500),
    }, { transaction });

    await audit.record(db, {
        action: audit.ACTIONS.IMAGE_MODERATION_REJECTED,
        entityType: 'business_image', entityId: image.id,
        actorId: reviewerId, actorRole: reviewerRole,
        before: { status: 'pending' }, after: { status: 'rejected' },
        reason, transaction,
    });
    return image;
}

/**
 * Removes an image that is already public.
 *
 * The public objects are deleted so the URL stops resolving — leaving them served while the
 * row says removed would make "removed" a lie. The quarantined original is kept.
 *
 * If the removed image was primary, the next active image is promoted in its place. A business
 * left pointing at a removed image would render a broken gallery, and picking the successor
 * here (rather than in the renderer) keeps that decision in one place.
 */
async function removeImage(db, { imageId, reviewerId, reviewerRole = 'admin', reason = null }, { transaction = null } = {}) {
    const image = await db.DirectoryBusinessImage.findByPk(imageId, { transaction });
    if (!image) throw new ModerationError('Image not found', 'NOT_FOUND', 404);
    if (image.status === 'removed') return image;

    const wasPrimary = image.is_primary;

    if (image.status === 'active' && image.storage_key) {
        // Best-effort: an object already gone is the desired end state. A storage hiccup must
        // not leave the row stuck as active, which would keep advertising the image.
        await storage.remove(image.storage_key, { visibility: 'public' }).catch(() => {});
        if (image.thumbnail_key) {
            await storage.remove(image.thumbnail_key, { visibility: 'public' }).catch(() => {});
        }
    }

    await image.update({
        status: 'removed',
        is_primary: false,
        moderated_by: reviewerId,
        moderated_at: new Date(),
        rejection_reason: reason ? String(reason).slice(0, 500) : image.rejection_reason,
    }, { transaction });

    if (wasPrimary) {
        const successor = await db.DirectoryBusinessImage.findOne({
            where: { business_id: image.business_id, status: 'active' },
            order: [['position', 'ASC'], ['id', 'ASC']],
            transaction,
        });
        // A business with no remaining approved image simply has no primary. That is a valid
        // state; inventing one from a pending or rejected row is not.
        if (successor) await successor.update({ is_primary: true }, { transaction });
    }

    await audit.record(db, {
        action: audit.ACTIONS.IMAGE_REMOVED,
        entityType: 'business_image', entityId: image.id,
        actorId: reviewerId, actorRole: reviewerRole,
        before: { status: 'active', is_primary: wasPrimary }, after: { status: 'removed' },
        reason, transaction,
    });
    return image;
}

/**
 * Sets the primary image, atomically.
 *
 * Both statements run in ONE transaction because the intermediate state — zero primaries, or
 * two — is a broken gallery. The database also carries a partial unique index
 * (`directory_business_images_primary_unique`), so even a concurrent writer that got past this
 * check cannot commit a second primary.
 *
 * Only an ACTIVE image may be primary: pointing a profile at a pending or rejected image would
 * publish exactly what moderation exists to prevent.
 */
async function setPrimary(db, { imageId, reviewerId, reviewerRole = 'admin' }, { transaction = null } = {}) {
    const image = await db.DirectoryBusinessImage.findByPk(imageId, { transaction });
    if (!image) throw new ModerationError('Image not found', 'NOT_FOUND', 404);
    if (image.status !== 'active') {
        throw new ModerationError(
            `Only an approved image can be primary (this one is "${image.status}")`, 'NOT_ACTIVE', 409,
        );
    }

    // Cleared first, so the unique index never sees two primaries mid-update.
    await db.DirectoryBusinessImage.update(
        { is_primary: false },
        { where: { business_id: image.business_id, is_primary: true }, transaction },
    );
    await image.update({ is_primary: true }, { transaction });

    await audit.record(db, {
        action: audit.ACTIONS.IMAGE_PRIMARY_CHANGED,
        entityType: 'business_image', entityId: image.id,
        actorId: reviewerId, actorRole: reviewerRole,
        after: { business_id: image.business_id, is_primary: true },
        transaction,
    });
    return image;
}

/** The moderation queue: pending images, oldest first, bounded. */
async function listPending(db, { page = 1, perPage = 25 } = {}) {
    const limit = Math.min(Math.max(Number(perPage) || 25, 1), 100);
    const offset = (Math.max(Number(page) || 1, 1) - 1) * limit;
    return db.DirectoryBusinessImage.findAndCountAll({
        where: { status: 'pending' },
        include: [{ association: 'business', attributes: ['id', 'name', 'slug', 'status'] }],
        order: [['created_at', 'ASC']],
        limit, offset,
    });
}

/**
 * A moderator's view of one image, including a short-lived URL for the QUARANTINED bytes.
 *
 * This is the only way to look at an unapproved image, and it requires an authenticated
 * reviewer. Drivers that cannot mint a credentialed URL return null, and the caller falls back
 * to streaming through the authenticated endpoint rather than exposing a guessable path.
 */
async function reviewView(db, imageId) {
    const image = await db.DirectoryBusinessImage.findByPk(imageId, {
        include: [{ association: 'business', attributes: ['id', 'name', 'slug'] }],
    });
    if (!image) throw new ModerationError('Image not found', 'NOT_FOUND', 404);
    const previewUrl = image.quarantine_key
        ? await Promise.resolve(storage.signedUrl(image.storage_key || image.quarantine_key, { visibility: 'quarantine' })).catch(() => null)
        : null;
    return { image, previewUrl };
}

/**
 * Invalidates the public surfaces an image change affects.
 *
 * Separated from the decision functions so a moderation action and its cache purge are not
 * entangled in one transaction: the decision must commit even if the frontend is unreachable.
 */
async function invalidateFor(db, businessId, { logger = console } = {}) {
    // Image changes alter page CONTENT, not whether the page may be indexed, so the sitemap
    // cache is deliberately left alone.
    return cacheInvalidation.invalidateBusiness(db, businessId, { indexabilityChanged: false, logger });
}

// --- automated moderation seam ---------------------------------------------------------------
//
// The interface a future image-classification provider implements. Registering one does not
// change any flow above: `classify` returns a RECOMMENDATION, and the decision functions still
// require a reviewer id. Nothing is wired today, and no stub pretends to classify.
//
//   classify(buffer, context) -> { recommendation: 'approve'|'reject'|'review', labels, score }
let _automatedProvider = null;
function registerAutomatedProvider(provider) { _automatedProvider = provider; }
function automatedProvider() { return _automatedProvider; }

module.exports = {
    ModerationError,
    approveImage, rejectImage, removeImage, setPrimary,
    listPending, reviewView, invalidateFor,
    registerAutomatedProvider, automatedProvider,
};
