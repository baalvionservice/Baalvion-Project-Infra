'use strict';

const crypto = require('node:crypto');
const { guardUpload, sniffType } = require('@baalvion/upload/validate.js');
const { processImage, generateThumbnail, extractMetadata } = require('@baalvion/upload/image.js');
const config = require('../../config/directoryConfig');
const storage = require('./storage');
const audit = require('./auditService');
const claimService = require('./claimService');

// Owner image uploads: validate, normalise, quarantine.
//
// The pipeline, in order, and every step is a gate rather than a warning:
//
//   1. size            — before anything is read into a decoder
//   2. magic bytes     — @baalvion/upload's guardUpload: the declared type must match the
//                        file's actual signature, and the malware-scan hook runs here too
//   3. allowed format  — a narrow list, not "whatever sharp can open"
//   4. real decode     — sharp must actually parse it; a valid header with a corrupt body is
//                        still not an image
//   5. dimension caps  — including a total-pixel cap, the decompression-bomb guard
//   6. normalisation   — re-encoded to a clean derivative, EXIF (and GPS) dropped
//   7. quarantine      — nothing is written to public storage by this module, at all
//
// Step 2 is why `Content-Type` and the filename extension are treated as claims, not facts.
// A file named photo.jpg, declared image/jpeg, containing HTML is rejected here — and the
// detected type is recorded, so the lie is visible afterwards.
//
// There is NO code path in this file that writes to public storage or creates an image with
// status 'active'. Publication happens only in imageModerationService, after a human decides.

class UploadError extends Error {
    constructor(message, code = 'UPLOAD_REJECTED', status = 422) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

// Formats we will publish. Deliberately narrower than what sharp can decode:
//
//   SVG   — an executable document. Rejected outright; there is no sanitisation pipeline here,
//           and the brief is explicit that one would be required first.
//   GIF   — animation adds a frame-bomb surface for no benefit on a business listing.
//   TIFF/BMP/ICO — not web delivery formats.
//
// AVIF is absent as an INPUT because browser export support is still uneven; it is a fine
// output format and can be added to the derivative step without touching this list.
const ACCEPTED_TYPES = new Set(['jpeg', 'png', 'webp']);

const DECLARED_MIME_FOR_TYPE = {
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
};

/** Filename kept for display only — never for a storage path. */
function sanitizeFilename(filename) {
    if (!filename) return null;
    return String(filename)
        .replace(/[\r\n\0]/g, '')
        .split(/[\\/]/).pop()
        .slice(0, 255) || null;
}

/**
 * Validates one uploaded buffer and returns normalised derivatives.
 *
 * Pure with respect to storage and the database: it decides whether the bytes are acceptable
 * and produces the derivatives, so it can be unit-tested against crafted buffers without a
 * filesystem or a Postgres.
 */
async function validateAndNormalize(buffer, { declaredMime = null, filename = null, scanner } = {}) {
    if (!buffer || buffer.length === 0) throw new UploadError('The uploaded file is empty', 'EMPTY_UPLOAD');
    if (buffer.length > config.uploads.maxBytes) {
        throw new UploadError(
            `File exceeds the ${Math.round(config.uploads.maxBytes / 1024 / 1024)}MB limit`,
            'FILE_TOO_LARGE', 413,
        );
    }

    // The file's real type, from its own bytes. Everything downstream keys off THIS, never
    // off what the request claimed.
    const detected = sniffType(buffer);

    if (!ACCEPTED_TYPES.has(detected)) {
        // Named explicitly so the refusal is actionable and so SVG in particular reads as a
        // deliberate policy rather than an unsupported format.
        const reason = detected === 'svg'
            ? 'SVG is not accepted: it is an executable document, not a photograph'
            : `Unsupported image type "${detected}". Accepted: ${[...ACCEPTED_TYPES].join(', ')}`;
        throw new UploadError(reason, 'UNSUPPORTED_IMAGE_TYPE', 415);
    }

    // Magic-byte/declared-type agreement plus the malware-scan hook. In production with no
    // scanner wired this FAILS CLOSED (503) unless an operator has explicitly opted out —
    // that behaviour lives in the shared package, not here, so every service inherits it.
    const guard = await guardUpload(buffer, {
        // Compared against the DETECTED type, not the caller's claim: passing the caller's
        // header through would let a request satisfy the check by simply lying consistently.
        declaredMime: DECLARED_MIME_FOR_TYPE[detected],
        filename: sanitizeFilename(filename),
        ...(scanner !== undefined ? { scanner } : {}),
    });
    if (!guard.ok) {
        throw new UploadError(guard.message || 'File failed upload validation', guard.code, guard.status);
    }

    // A matching signature is not proof of a usable image — a valid header with a truncated or
    // corrupt body passes every byte check above and still cannot be rendered.
    let metadata;
    try {
        metadata = await extractMetadata(buffer);
    } catch (err) {
        throw new UploadError(`The image could not be decoded: ${err.message}`, 'IMAGE_DECODE_FAILED');
    }
    if (!metadata.width || !metadata.height) {
        throw new UploadError('The image could not be decoded', 'IMAGE_DECODE_FAILED');
    }

    const { minDimension, maxDimension, maxPixels } = config.uploads;
    if (metadata.width < minDimension || metadata.height < minDimension) {
        throw new UploadError(
            `Image must be at least ${minDimension}x${minDimension} pixels`, 'IMAGE_TOO_SMALL',
        );
    }
    if (metadata.width > maxDimension || metadata.height > maxDimension) {
        throw new UploadError(
            `Image must be no more than ${maxDimension}x${maxDimension} pixels`, 'IMAGE_TOO_LARGE',
        );
    }
    // The decompression-bomb guard: a highly compressible image can be small on disk and
    // enormous once decoded, so total pixels is capped independently of the edge lengths.
    if (metadata.width * metadata.height > maxPixels) {
        throw new UploadError('Image resolution exceeds the supported limit', 'IMAGE_TOO_LARGE');
    }

    // Re-encoded from the decoded pixels rather than copied. That is what actually removes
    // EXIF — including GPS coordinates, which an owner uploading a phone photo would otherwise
    // publish without realising — and neutralises any trailing data appended after the image.
    // sharp drops metadata unless withMetadata() is called, and .rotate() bakes in the EXIF
    // orientation first so the visible result is not turned sideways by dropping it.
    let publicBuffer;
    let thumbnailBuffer;
    try {
        publicBuffer = await processImage(buffer, {
            width: config.uploads.publicMaxDimension,
            height: config.uploads.publicMaxDimension,
            fit: 'inside',
            format: 'jpeg',
            quality: config.uploads.publicQuality,
        });
        thumbnailBuffer = await generateThumbnail(buffer);
    } catch (err) {
        throw new UploadError(`The image could not be processed: ${err.message}`, 'IMAGE_PROCESSING_FAILED');
    }

    const publicMeta = await extractMetadata(publicBuffer);

    return {
        detected,
        mimeType: DECLARED_MIME_FOR_TYPE[detected],
        original: { buffer, bytes: buffer.length, width: metadata.width, height: metadata.height },
        publicImage: { buffer: publicBuffer, bytes: publicBuffer.length, width: publicMeta.width, height: publicMeta.height },
        thumbnail: { buffer: thumbnailBuffer, bytes: thumbnailBuffer.length },
        // Hash of the ORIGINAL bytes: identifies the file the owner actually sent, so a
        // re-upload of the same photo is detectable even if the derivative differs.
        contentHash: crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 64),
    };
}

/**
 * Accepts an upload from a verified owner and places it in quarantine.
 *
 * Authorisation is resolved SERVER-SIDE from the token's user id against an approved claim.
 * Nothing in the request participates in deciding who may upload to which business.
 */
async function uploadOwnerImage(db, {
    businessId, userId, buffer, filename = null, declaredMime = null, altText = null, caption = null,
}, { transaction = null, actorRole = 'user', scanner } = {}) {
    if (!userId) throw new UploadError('Authentication is required', 'UNAUTHENTICATED', 401);

    // An APPROVED claim, not merely a submitted one. A pending claimant has asserted ownership;
    // they have not established it, and letting them attach media to a listing they may not own
    // would make the upload surface a way to deface a business while "under review".
    const claim = await claimService.activeClaimFor(db, { businessId, userId }, { transaction });
    if (!claim) {
        throw new UploadError('You do not have an approved claim on this listing', 'NOT_CLAIM_OWNER', 403);
    }

    const existing = await db.DirectoryBusinessImage.count({
        where: { business_id: businessId, status: ['pending', 'active'] },
        transaction,
    });
    if (existing >= config.uploads.maxImagesPerBusiness) {
        throw new UploadError(
            `This listing already has the maximum of ${config.uploads.maxImagesPerBusiness} images`,
            'IMAGE_LIMIT_REACHED', 409,
        );
    }

    const processed = await validateAndNormalize(buffer, { declaredMime, filename, scanner });

    // Same file, same business, already awaiting or holding a place — accepted silently would
    // mean two rows for one photograph and a duplicate in the gallery.
    const duplicate = await db.DirectoryBusinessImage.findOne({
        where: { business_id: businessId, content_hash: processed.contentHash, status: ['pending', 'active'] },
        transaction,
    });
    if (duplicate) {
        throw new UploadError('This image has already been uploaded for this listing', 'DUPLICATE_IMAGE', 409);
    }

    const imageId = storage.newImageId();
    const quarantineKey = storage.keyFor(businessId, imageId, 'original');
    const publicKey = storage.keyFor(businessId, imageId, 'public');
    const thumbnailKey = storage.keyFor(businessId, imageId, 'thumbnail');

    // ALL THREE objects go to quarantine. The derivative is generated now so a moderator
    // reviews exactly what would be published, but it is not in the public subtree until the
    // moderation step copies it there.
    await storage.put(quarantineKey, processed.original.buffer, { visibility: 'quarantine', contentType: processed.mimeType });
    await storage.put(publicKey, processed.publicImage.buffer, { visibility: 'quarantine', contentType: 'image/jpeg' });
    await storage.put(thumbnailKey, processed.thumbnail.buffer, { visibility: 'quarantine', contentType: 'image/jpeg' });

    const image = await db.DirectoryBusinessImage.create({
        id: imageId,
        business_id: businessId,
        // Placeholder until approval. The row carries the URL the image WOULD have; nothing
        // reads it while status is 'pending', and the public serialiser filters on status.
        url: storage.publicUrl(publicKey),
        storage_key: publicKey,
        quarantine_key: quarantineKey,
        thumbnail_key: thumbnailKey,
        storage_provider: storage.providerName(),
        // Never auto-promoted. A human decides.
        status: 'pending',
        // Owner media: an admin may moderate it, but a provider's licensed photograph is not
        // this owner's to replace — enforced by imageService.canMutate.
        source_layer: 'owner',
        uploaded_by_user_id: userId,
        claim_id: claim.id,
        alt_text: altText ? String(altText).slice(0, 320) : null,
        caption: caption ? String(caption).slice(0, 500) : null,
        width: processed.publicImage.width,
        height: processed.publicImage.height,
        mime_type: 'image/jpeg',
        detected_type: processed.detected,
        byte_size: processed.original.bytes,
        original_filename: sanitizeFilename(filename),
        content_hash: processed.contentHash,
        // Appended to the end of the gallery; ordering is a moderation-time concern.
        position: existing,
        is_primary: false,
    }, { transaction });

    await audit.record(db, {
        action: audit.ACTIONS.IMAGE_UPLOAD_QUARANTINED,
        entityType: 'business_image',
        entityId: image.id,
        actorId: userId,
        actorRole,
        // Metadata only. Image bytes are never written to the audit log.
        after: {
            business_id: businessId,
            detected_type: processed.detected,
            byte_size: processed.original.bytes,
            status: 'pending',
        },
        reason: 'owner upload accepted into quarantine',
        transaction,
    });

    return { image, processed: { detected: processed.detected, bytes: processed.original.bytes } };
}

module.exports = {
    UploadError,
    ACCEPTED_TYPES,
    DECLARED_MIME_FOR_TYPE,
    sanitizeFilename,
    validateAndNormalize,
    uploadOwnerImage,
};
