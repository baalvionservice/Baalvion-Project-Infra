'use strict';

// Audit trail for the actions where "it just changed" is not an acceptable answer.
//
// Two rules, both about what does NOT go in:
//
//   1. Only the fields that CHANGED are recorded. An audit log that copies whole records
//      becomes a second copy of the database — bigger than the thing it describes, and a
//      second place for anything sensitive to leak from.
//
//   2. Verification material never appears. Codes, documents and identity papers are not
//      written here in any form, not even hashed. A masked reference is the most an audit row
//      ever carries about how someone proved ownership.
//
// Writing an audit row must never be able to fail the action it describes: an approval that
// succeeded and then threw on its own logging would leave the reviewer with an error and the
// database with an approved claim. Failures are logged and swallowed.

// Action keys. Dotted and enumerated so queries can group on them, rather than being
// free-form strings that drift into six spellings of the same event.
const ACTIONS = {
    CLAIM_SUBMITTED: 'claim.submitted',
    CLAIM_APPROVED: 'claim.approved',
    CLAIM_REJECTED: 'claim.rejected',
    CLAIM_CANCELLED: 'claim.cancelled',
    CLAIM_REVOKED: 'claim.revoked',
    CLAIM_VERIFICATION_STARTED: 'claim.verification_started',
    CLAIM_VERIFICATION_COMPLETED: 'claim.verification_completed',
    BUSINESS_EDITED: 'business.edited',
    BUSINESS_STATUS_CHANGED: 'business.status_changed',
    BUSINESS_VERIFICATION_CHANGED: 'business.verification_changed',
    CANONICAL_FIELD_OVERRIDDEN: 'business.canonical_field_overridden',
    CANONICAL_FIELD_RESTORED: 'business.canonical_field_restored',
    IMAGE_ADDED: 'business.image_added',
    IMAGE_REMOVED: 'business.image_removed',
    // Owner image uploads and moderation. Upload and moderation are separate events on
    // purpose: "someone sent us this" and "we decided to publish it" are different facts with
    // different actors, and collapsing them would lose who approved what.
    IMAGE_UPLOAD_QUARANTINED: 'business.image_upload_quarantined',
    IMAGE_UPLOAD_REJECTED: 'business.image_upload_rejected',
    IMAGE_MODERATION_APPROVED: 'business.image_moderation_approved',
    IMAGE_MODERATION_REJECTED: 'business.image_moderation_rejected',
    IMAGE_PRIMARY_CHANGED: 'business.image_primary_changed',
    // Claim verification delivery. Kept distinct from the claim DECISION events above —
    // completing a code is not an approval, and the log must not blur the two.
    VERIFICATION_REQUESTED: 'claim.verification_requested',
    VERIFICATION_SENT: 'claim.verification_sent',
    VERIFICATION_FAILED_DELIVERY: 'claim.verification_delivery_failed',
    VERIFICATION_CODE_FAILED: 'claim.verification_failed',
    VERIFICATION_RATE_LIMITED: 'claim.verification_rate_limited',
};

// Never written to an audit row, whatever a caller passes. Belt and braces on top of callers
// choosing their own diffs: one careless `record(..., { before: claim.get() })` would
// otherwise put a token hash in the log.
const REDACTED_KEYS = new Set([
    'verification_token_hash', 'verification_token', 'token', 'password',
    'secret', 'authorization', 'api_key', 'raw_payload',
    // Delivery: the plaintext code, the destination, and anything a provider hands back.
    // The MASKED destination is a different key and is allowed through deliberately.
    'code', 'verification_code', 'destination', 'to', 'email', 'phone',
    'accessKeyId', 'secretAccessKey', 'apiKey', 'authToken',
    // Image bytes must never be written to an audit row.
    'buffer', 'bytes_content', 'data',
]);

function scrub(value) {
    if (!value || typeof value !== 'object') return value ?? null;
    const out = {};
    for (const [key, v] of Object.entries(value)) {
        if (REDACTED_KEYS.has(key)) continue;
        out[key] = v;
    }
    return Object.keys(out).length ? out : null;
}

/**
 * Reduces before/after to just the keys that differ.
 *
 * Called by writers so the log records a change rather than a snapshot. Comparison is on
 * JSON form, so a Date and its ISO string are correctly seen as equal.
 */
function diff(before = {}, after = {}) {
    const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
    const changedBefore = {};
    const changedAfter = {};
    for (const key of keys) {
        if (REDACTED_KEYS.has(key)) continue;
        const a = JSON.stringify((before || {})[key] ?? null);
        const b = JSON.stringify((after || {})[key] ?? null);
        if (a !== b) {
            changedBefore[key] = (before || {})[key] ?? null;
            changedAfter[key] = (after || {})[key] ?? null;
        }
    }
    return {
        before: Object.keys(changedBefore).length ? changedBefore : null,
        after: Object.keys(changedAfter).length ? changedAfter : null,
    };
}

/** Extracts the actor from a request without the caller having to know the token shape. */
function actorFrom(req) {
    if (!req || !req.auth) return { actorId: 'system', actorRole: 'system' };
    return {
        actorId: req.auth.userId || 'unknown',
        // The highest-privilege role is enough to explain an action; the full list is noise.
        actorRole: (req.auth.roles || [])[0] || 'user',
    };
}

async function record(db, {
    action, entityType, entityId,
    actorId = 'system', actorRole = null,
    before = null, after = null, reason = null,
    transaction = null,
} = {}) {
    try {
        return await db.DirectoryAuditLog.create({
            action,
            entity_type: entityType,
            entity_id: entityId || null,
            actor_id: actorId,
            actor_role: actorRole,
            before: scrub(before),
            after: scrub(after),
            reason: reason ? String(reason).slice(0, 500) : null,
        }, { transaction });
    } catch (err) {
        // Never fail the audited action because its own logging failed.
        console.error('[directory] audit write failed:', action, err.message);
        return null;
    }
}

/** History for one entity, newest first. Bounded — an audit trail is read, not exported. */
async function historyFor(db, entityType, entityId, { limit = 50 } = {}) {
    return db.DirectoryAuditLog.findAll({
        where: { entity_type: entityType, entity_id: entityId },
        order: [['created_at', 'DESC']],
        limit: Math.min(Math.max(Number(limit) || 50, 1), 200),
    });
}

module.exports = { ACTIONS, REDACTED_KEYS, scrub, diff, actorFrom, record, historyFor };
