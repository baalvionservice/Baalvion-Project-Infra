'use strict';

const crypto = require('crypto');
const audit = require('./auditService');
const conflictResolution = require('./conflictResolutionService');
const deliver = require('./delivery');
const config = require('../../config/directoryConfig');

// Business ownership claims: submit -> verify -> review -> approve/reject, and revoke.
//
// The security property this module exists to guarantee:
//
//   KNOWING A BUSINESS'S DETAILS IS NOT EVIDENCE OF OWNING IT.
//
// The directory publishes each listing's name, phone, address and website. If any of those
// could satisfy a claim, the claim system would be a form that hands control of a listing to
// whoever read it first. So a claim NEVER self-approves: it records an intent plus a
// verification method, and only a challenge the claimant could not have obtained from the
// public page — or a human reviewer — can move it forward.
//
// Nothing here writes to directory_business_sources. An approved owner's corrections become
// rows in directory_business_field_overrides, which the precedence engine consults ahead of
// providers. Revocation therefore restores provider data by deactivating those rows: there is
// no "undo" path that could be incomplete, because nothing was overwritten.

class ClaimError extends Error {
    constructor(message, status = 422, code = 'CLAIM_ERROR') {
        super(message);
        this.status = status;
        this.code = code;
    }
}

// How long a delivered challenge stays usable. Short enough that an intercepted code is
// mostly worthless, long enough for a human to check an inbox.
const VERIFICATION_TTL_MS = 30 * 60 * 1000;

/**
 * Creates a one-time challenge, returning the PLAINTEXT to deliver and the HASH to store.
 *
 * The plaintext is never persisted and never logged — it exists only long enough to be handed
 * to the delivery provider. A leak of the claims table therefore does not let anyone complete
 * a pending verification, which is the whole point of storing a hash.
 *
 * A numeric code is used when the challenge will be READ BY A HUMAN off an email or a text
 * message; the entropy loss versus a random token is compensated by the attempt cap and the
 * send rate limit, without which a six-digit code would be brute-forceable.
 */
function createChallenge({ numeric = false, length = config.verification.codeLength } = {}) {
    const token = numeric
        // randomInt is drawn from the CSPRNG and is free of the modulo bias that
        // `randomBytes % 10` introduces.
        ? Array.from({ length }, () => crypto.randomInt(0, 10)).join('')
        : crypto.randomBytes(24).toString('base64url');
    return {
        token,
        hash: crypto.createHash('sha256').update(token).digest('hex'),
        expiresAt: new Date(Date.now() + (numeric ? config.verification.ttlSeconds * 1000 : VERIFICATION_TTL_MS)),
    };
}

/**
 * Resolves WHERE a verification code may be sent, from the BUSINESS record.
 *
 * This is the security core of the whole flow. If the claimant could nominate the destination,
 * "verification" would consist of them sending a code to themselves — which proves nothing and
 * would hand over any listing on request. So the destination is read from the listing being
 * claimed, never from the request.
 *
 * For email, the address must also belong to the business's own website domain when one is
 * known. A generic mailbox that merely appears on a listing is weaker evidence than control of
 * the business's domain, and where we cannot establish that link the correct answer is to
 * route the claimant to document review rather than to accept weaker proof silently.
 */
function resolveDestination(business, method) {
    if (method === 'email_domain') {
        const email = (business.email || '').trim();
        if (!email || !email.includes('@')) {
            throw new ClaimError(
                'This listing has no email address on record, so email verification is not available. '
                + 'Choose document review instead.',
                409, 'NO_VERIFICATION_DESTINATION',
            );
        }
        const website = (business.website || '').trim();
        if (website) {
            let host;
            try { host = new URL(website).hostname.toLowerCase().replace(/^www\./, ''); } catch { host = null; }
            const emailDomain = email.split('@').pop().toLowerCase();
            // Exact domain or a subdomain of it. Compared on labels so "notexample.com"
            // cannot pass as a match for "example.com".
            const matches = host && (emailDomain === host || emailDomain.endsWith(`.${host}`));
            if (!matches) {
                throw new ClaimError(
                    'The email on this listing does not belong to its website domain, so it cannot be '
                    + 'used to prove ownership. Choose document review instead.',
                    409, 'DESTINATION_DOMAIN_MISMATCH',
                );
            }
        }
        return { channel: 'email', destination: email };
    }

    if (method === 'phone_code') {
        const phone = (business.phone || '').trim();
        if (!phone) {
            throw new ClaimError(
                'This listing has no phone number on record, so phone verification is not available. '
                + 'Choose document review instead.',
                409, 'NO_VERIFICATION_DESTINATION',
            );
        }
        return { channel: 'sms', destination: phone };
    }

    throw new ClaimError(
        `Verification method "${method}" is reviewed manually and has no code to send`,
        409, 'METHOD_HAS_NO_CHALLENGE',
    );
}

/**
 * Enforces the send rate limits, and returns the window state to persist.
 *
 * Two independent limits, because they stop different things: the COOLDOWN stops a retrying
 * frontend (or an impatient resend button) turning one intent into a burst, and the WINDOW CAP
 * stops a determined caller using resends to farm codes or run up an SMS bill. Both are
 * configurable, and both are deliberately generous enough not to obstruct a real owner who
 * mistypes once and asks again.
 */
function assertCanSend(claim, now = new Date()) {
    const { resendCooldownSeconds, maxSendsPerClaim, maxSendsWindowSeconds } = config.verification;

    if (claim.verification_last_sent_at) {
        const elapsed = (now - new Date(claim.verification_last_sent_at)) / 1000;
        if (elapsed < resendCooldownSeconds) {
            const wait = Math.ceil(resendCooldownSeconds - elapsed);
            throw new ClaimError(
                `Please wait ${wait} seconds before requesting another code`,
                429, 'VERIFICATION_COOLDOWN',
            );
        }
    }

    // A rolling window: once it expires the counter restarts, so a legitimate claimant coming
    // back the next day is not permanently locked out by yesterday's attempts.
    const windowStart = claim.verification_window_started_at
        ? new Date(claim.verification_window_started_at) : null;
    const windowExpired = !windowStart || (now - windowStart) / 1000 > maxSendsWindowSeconds;

    if (!windowExpired && claim.verification_sends >= maxSendsPerClaim) {
        throw new ClaimError(
            'Too many verification codes have been requested for this claim. Please try again later.',
            429, 'VERIFICATION_SEND_LIMIT',
        );
    }

    return {
        sends: windowExpired ? 1 : claim.verification_sends + 1,
        windowStartedAt: windowExpired ? now : windowStart,
    };
}

/** Constant-time comparison, so a token cannot be recovered by timing repeated attempts. */
function challengeMatches(token, storedHash) {
    if (!token || !storedHash) return false;
    const candidate = crypto.createHash('sha256').update(String(token)).digest('hex');
    const a = Buffer.from(candidate);
    const b = Buffer.from(String(storedHash));
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

/**
 * Submits a claim. Always lands as 'pending' — there is no argument that makes this approve.
 *
 * The business must be publicly visible: a listing nobody may see cannot be claimed, or the
 * claim form becomes a way to probe for records that are deliberately not served.
 */
async function submitClaim(db, {
    businessId, userId, verificationMethod, verificationReference = null, note = null,
}, { transaction = null, actor = null } = {}) {
    if (!userId) throw new ClaimError('Authentication is required to claim a business', 401, 'UNAUTHENTICATED');

    const business = await db.DirectoryBusiness.findByPk(businessId, { transaction });
    if (!business) throw new ClaimError('Business not found', 404, 'NOT_FOUND');
    if (business.status !== 'active') {
        throw new ClaimError('Only an active listing can be claimed', 409, 'BUSINESS_NOT_CLAIMABLE');
    }
    if (business.duplicate_of_id) {
        // Claiming a record we already believe is a duplicate would attach ownership to the
        // copy rather than the real listing.
        throw new ClaimError('This listing is marked as a duplicate and cannot be claimed', 409, 'BUSINESS_IS_DUPLICATE');
    }
    if (!db.DirectoryBusinessClaim.VERIFICATION_METHODS.includes(verificationMethod)) {
        throw new ClaimError(`Unsupported verification method "${verificationMethod}"`, 422, 'UNSUPPORTED_VERIFICATION_METHOD');
    }

    // One live claim per business. Also enforced by a partial unique index, which is what
    // actually holds under concurrent submissions — this check is for the friendly error.
    const existing = await db.DirectoryBusinessClaim.findOne({
        where: { business_id: businessId, status: ['pending', 'approved'] },
        transaction,
    });
    if (existing) {
        if (existing.claimant_user_id === userId) {
            throw new ClaimError('You already have an open claim on this listing', 409, 'CLAIM_ALREADY_OPEN');
        }
        throw new ClaimError('This listing already has a claim under review', 409, 'CLAIM_IN_PROGRESS');
    }

    // A challenge is NOT minted here. Submission and delivery are separate steps so that a
    // delivery outage cannot fail the submission, and so a resend has exactly one code path
    // (`sendVerificationCode`) rather than one here and a different one later.
    const requiresChallenge = db.DirectoryBusinessClaim.METHODS_REQUIRING_COMPLETION.includes(verificationMethod);

    let claim;
    try {
        claim = await db.DirectoryBusinessClaim.create({
            business_id: businessId,
            claimant_user_id: userId,
            status: 'pending',
            verification_method: verificationMethod,
            // A non-sensitive pointer only — a masked address, a domain, a ticket id.
            verification_reference: verificationReference ? String(verificationReference).slice(0, 255) : null,
            verification_token_hash: null,
            verification_expires_at: null,
            claimant_note: note ? String(note).slice(0, 2000) : null,
            submitted_at: new Date(),
        }, { transaction });
    } catch (err) {
        // The partial unique index fired: another submission won the race.
        if (err.name === 'SequelizeUniqueConstraintError') {
            throw new ClaimError('This listing already has a claim under review', 409, 'CLAIM_IN_PROGRESS');
        }
        throw err;
    }

    await audit.record(db, {
        action: audit.ACTIONS.CLAIM_SUBMITTED,
        entityType: 'business_claim',
        entityId: claim.id,
        actorId: userId,
        actorRole: actor ? actor.actorRole : 'user',
        after: { business_id: businessId, verification_method: verificationMethod, status: 'pending' },
        transaction,
    });

    // No code leaves this function. The caller triggers delivery separately, and the plaintext
    // never travels back through an API response at all.
    return { claim, requiresVerification: requiresChallenge };
}

/**
 * Generates a challenge and asks the delivery provider to send it.
 *
 * The ordering is the important part, and it is chosen so that no failure can leave the claim
 * in a state that lies:
 *
 *   1. rate limits           — checked before anything is generated
 *   2. destination           — resolved from the BUSINESS, never from the request
 *   3. challenge generated   — held in memory only
 *   4. provider sends it     — may throw
 *   5. claim row updated     — ONLY after a successful send
 *
 * Step 5 last is what matters. Persisting the hash before the send would leave a claim
 * advertising a live code that nobody received; the claimant would be stuck entering a code
 * that does not exist and the cooldown would block them from asking again. On a delivery
 * failure the claim is left exactly as it was, apart from a recorded error, and the claimant
 * can retry.
 */
async function sendVerificationCode(db, { claimId, userId, isAdmin = false }, { transaction = null } = {}) {
    const claim = await db.DirectoryBusinessClaim.findByPk(claimId, { transaction });
    if (!claim) throw new ClaimError('Claim not found', 404, 'NOT_FOUND');
    // Ownership of the CLAIM, from the token. An admin may resend on a claimant's behalf.
    if (!isAdmin && claim.claimant_user_id !== userId) throw new ClaimError('Not your claim', 403, 'FORBIDDEN');
    if (claim.status !== 'pending') throw new ClaimError('This claim is no longer pending', 409, 'CLAIM_NOT_PENDING');

    const business = await db.DirectoryBusiness.findByPk(claim.business_id, { transaction });
    if (!business) throw new ClaimError('Business not found', 404, 'NOT_FOUND');

    const now = new Date();
    let windowState;
    try {
        windowState = assertCanSend(claim, now);
    } catch (err) {
        // Recorded OUTSIDE the caller's transaction: this function throws immediately after,
        // and a row written with `{ transaction }` would be rolled back by that very throw —
        // leaving repeated abuse with no trace at all. Same reasoning as the failed-attempt
        // counter in completeVerification.
        await audit.record(db, {
            action: audit.ACTIONS.VERIFICATION_RATE_LIMITED,
            entityType: 'business_claim', entityId: claim.id,
            actorId: userId || 'system', actorRole: isAdmin ? 'admin' : 'user',
            after: { code: err.code }, reason: 'verification send rate limited',
        });
        throw err;
    }

    const { channel, destination } = resolveDestination(business, claim.verification_method);
    const masked = deliver.maskDestination(destination, channel);

    await audit.record(db, {
        action: audit.ACTIONS.VERIFICATION_REQUESTED,
        entityType: 'business_claim', entityId: claim.id,
        actorId: userId || 'system', actorRole: isAdmin ? 'admin' : 'user',
        // The MASKED destination only — the real address never reaches the audit log.
        after: { channel, verification_destination_masked: masked },
        transaction,
    });

    const challenge = createChallenge({ numeric: true });

    try {
        await deliver.sendCode({
            channel,
            destination,
            code: challenge.token,
            claimId: claim.id,
            businessName: business.name,
            ttlMinutes: Math.round(config.verification.ttlSeconds / 60),
        });
    } catch (err) {
        // The claim stays PENDING and its existing challenge (if any) is untouched. Only the
        // error is recorded, and only its message — never a credential or a code.
        //
        // Both writes bypass the caller's transaction deliberately. This path ends in a throw,
        // so anything written with `{ transaction }` would be rolled back with it, and a
        // delivery outage would be invisible in both the claim row and the audit trail —
        // exactly when an operator most needs to see it.
        await db.DirectoryBusinessClaim.update(
            { verification_last_error: String(err.message).slice(0, 255) },
            { where: { id: claim.id } },
        );
        await audit.record(db, {
            action: audit.ACTIONS.VERIFICATION_FAILED_DELIVERY,
            entityType: 'business_claim', entityId: claim.id,
            actorId: userId || 'system', actorRole: isAdmin ? 'admin' : 'user',
            after: { channel, error_code: err.code || 'DELIVERY_FAILED' },
            reason: 'verification delivery failed',
        });
        throw new ClaimError(
            err.status === 503
                ? 'Verification delivery is not available right now. Please try again shortly.'
                : 'We could not send the verification code. Please try again.',
            err.status || 502,
            err.code || 'DELIVERY_FAILED',
        );
    }

    // Sent. The new challenge REPLACES any previous one — an old code must never stay valid
    // alongside a new one — and the attempt counter resets so a fresh code gets fresh tries.
    await claim.update({
        verification_token_hash: challenge.hash,
        verification_expires_at: challenge.expiresAt,
        verification_attempts: 0,
        verification_sends: windowState.sends,
        verification_last_sent_at: now,
        verification_window_started_at: windowState.windowStartedAt,
        verification_destination_masked: masked,
        verification_channel: channel,
        verification_last_error: null,
    }, { transaction });

    await audit.record(db, {
        action: audit.ACTIONS.VERIFICATION_SENT,
        entityType: 'business_claim', entityId: claim.id,
        actorId: userId || 'system', actorRole: isAdmin ? 'admin' : 'user',
        after: { channel, verification_destination_masked: masked, sends: windowState.sends },
        transaction,
    });

    // Only the masked destination goes back to the caller. The code is not in this object and
    // never has been.
    return { claim, channel, maskedDestination: masked, expiresAt: challenge.expiresAt };
}

/**
 * Completes a code-based verification. Does NOT approve the claim — it records that the
 * challenge was met, which is a precondition for a reviewer to approve, not a substitute for
 * one. Automatic approval on a correct code would make an email inbox the only thing between
 * a stranger and control of a listing.
 */
async function completeVerification(db, { claimId, userId, token }, { transaction = null } = {}) {
    const claim = await db.DirectoryBusinessClaim.findByPk(claimId, { transaction });
    if (!claim) throw new ClaimError('Claim not found', 404, 'NOT_FOUND');
    // Checked against the token's user, never against a body field.
    if (claim.claimant_user_id !== userId) throw new ClaimError('Not your claim', 403, 'FORBIDDEN');
    if (claim.status !== 'pending') throw new ClaimError('This claim is no longer pending', 409, 'CLAIM_NOT_PENDING');
    if (!claim.verification_token_hash) {
        throw new ClaimError('No verification code has been sent for this claim', 409, 'NO_ACTIVE_CHALLENGE');
    }
    if (!claim.verification_expires_at || claim.verification_expires_at < new Date()) {
        throw new ClaimError('The verification code has expired', 410, 'VERIFICATION_EXPIRED');
    }
    if (claim.verification_attempts >= config.verification.maxAttempts) {
        throw new ClaimError(
            'Too many incorrect attempts. Request a new code.', 429, 'VERIFICATION_ATTEMPT_LIMIT',
        );
    }

    if (!challengeMatches(token, claim.verification_token_hash)) {
        const attempts = claim.verification_attempts + 1;
        const exhausted = attempts >= config.verification.maxAttempts;

        // Written OUTSIDE the caller's transaction, deliberately.
        //
        // This function throws on a wrong code, and the controller runs it inside a
        // transaction — so a counter written with `{ transaction }` would be rolled back by
        // the very throw that follows it. The attempt cap would then never increment and
        // would provide no protection at all, while looking entirely correct in the source.
        // Committing on its own connection is what makes the limit real.
        //
        // On the last allowed miss the challenge is BURNED, not merely counted: leaving a live
        // hash behind an exhausted counter would let the limit be reset by a resend and the
        // same code attacked again — the cap has to consume the secret to mean anything.
        await db.DirectoryBusinessClaim.update({
            verification_attempts: attempts,
            ...(exhausted ? { verification_token_hash: null, verification_expires_at: null } : {}),
        }, { where: { id: claim.id } });

        await audit.record(db, {
            action: audit.ACTIONS.VERIFICATION_CODE_FAILED,
            entityType: 'business_claim', entityId: claim.id, actorId: userId, actorRole: 'user',
            // Same reasoning: an audit row for a failed attempt must survive the rollback, or
            // repeated guessing would leave no trace. The attempted code is never recorded.
            after: { attempts, exhausted },
        });

        throw new ClaimError(
            exhausted
                ? 'Too many incorrect attempts. Request a new code.'
                : 'That code is not correct.',
            exhausted ? 429 : 422,
            exhausted ? 'VERIFICATION_ATTEMPT_LIMIT' : 'VERIFICATION_FAILED',
        );
    }

    await claim.update({
        verification_completed_at: new Date(),
        // The hash is discarded once used: a one-time challenge that survives its own use is
        // a replayable credential. This is also what makes a REUSED code fail — the second
        // attempt finds no active challenge.
        verification_token_hash: null,
        verification_expires_at: null,
        verification_attempts: 0,
    }, { transaction });

    await audit.record(db, {
        action: audit.ACTIONS.CLAIM_VERIFICATION_COMPLETED,
        entityType: 'business_claim', entityId: claim.id, actorId: userId, actorRole: 'user',
        // `status` is included precisely to make the invariant visible in the log: a completed
        // verification leaves the claim PENDING. Approval is a separate, reviewed act.
        after: { verification_completed_at: claim.verification_completed_at, status: claim.status },
        transaction,
    });
    return claim;
}

/**
 * Approves a claim. Reviewer-only, and refuses to approve a challenge-based claim whose
 * challenge was never met — otherwise the verification step would be decorative.
 */
async function approveClaim(db, { claimId, reviewerId, reviewerRole = 'admin', note = null }, { transaction = null } = {}) {
    const claim = await db.DirectoryBusinessClaim.findByPk(claimId, { transaction });
    if (!claim) throw new ClaimError('Claim not found', 404, 'NOT_FOUND');
    if (claim.status !== 'pending') throw new ClaimError(`Cannot approve a ${claim.status} claim`, 409, 'CLAIM_NOT_PENDING');

    if (db.DirectoryBusinessClaim.METHODS_REQUIRING_COMPLETION.includes(claim.verification_method)
        && !claim.verification_completed_at) {
        throw new ClaimError(
            `Verification by ${claim.verification_method} has not been completed`,
            409, 'VERIFICATION_INCOMPLETE',
        );
    }

    const business = await db.DirectoryBusiness.findByPk(claim.business_id, { transaction });
    if (!business) throw new ClaimError('Business not found', 404, 'NOT_FOUND');

    const before = { status: claim.status };
    await claim.update({
        status: 'approved',
        reviewer_id: reviewerId,
        reviewer_note: note ? String(note).slice(0, 2000) : null,
        reviewed_at: new Date(),
    }, { transaction });

    // Ownership has now actually been established and reviewed, so the listing may say so.
    // This is the ONLY path that sets verification_status to 'verified' from a claim — a
    // provider supplying rich data never implies platform verification.
    const businessBefore = {
        verification_status: business.verification_status,
        claimed_by_claim_id: business.claimed_by_claim_id,
    };
    await business.update({
        verification_status: 'verified',
        verified_at: new Date(),
        claimed_at: new Date(),
        claimed_by_claim_id: claim.id,
    }, { transaction });

    await audit.record(db, {
        action: audit.ACTIONS.CLAIM_APPROVED,
        entityType: 'business_claim', entityId: claim.id,
        actorId: reviewerId, actorRole: reviewerRole,
        before, after: { status: 'approved', verification_method: claim.verification_method },
        reason: note, transaction,
    });
    await audit.record(db, {
        action: audit.ACTIONS.BUSINESS_VERIFICATION_CHANGED,
        entityType: 'business', entityId: business.id,
        actorId: reviewerId, actorRole: reviewerRole,
        before: businessBefore,
        after: { verification_status: 'verified', claimed_by_claim_id: claim.id },
        reason: 'ownership claim approved', transaction,
    });
    return claim;
}

/** Rejects a claim. A reason is mandatory — an unexplained rejection cannot be appealed. */
async function rejectClaim(db, { claimId, reviewerId, reviewerRole = 'admin', reason }, { transaction = null } = {}) {
    if (!reason || !String(reason).trim()) {
        throw new ClaimError('A rejection reason is required', 422, 'REASON_REQUIRED');
    }
    const claim = await db.DirectoryBusinessClaim.findByPk(claimId, { transaction });
    if (!claim) throw new ClaimError('Claim not found', 404, 'NOT_FOUND');
    if (claim.status !== 'pending') throw new ClaimError(`Cannot reject a ${claim.status} claim`, 409, 'CLAIM_NOT_PENDING');

    await claim.update({
        status: 'rejected',
        reviewer_id: reviewerId,
        rejection_reason: String(reason).slice(0, 500),
        reviewed_at: new Date(),
        // A rejected claim keeps no live challenge.
        verification_token_hash: null,
    }, { transaction });

    await audit.record(db, {
        action: audit.ACTIONS.CLAIM_REJECTED,
        entityType: 'business_claim', entityId: claim.id,
        actorId: reviewerId, actorRole: reviewerRole,
        before: { status: 'pending' }, after: { status: 'rejected' },
        reason, transaction,
    });
    return claim;
}

/** A claimant withdrawing their own pending claim. */
async function cancelClaim(db, { claimId, userId }, { transaction = null } = {}) {
    const claim = await db.DirectoryBusinessClaim.findByPk(claimId, { transaction });
    if (!claim) throw new ClaimError('Claim not found', 404, 'NOT_FOUND');
    if (claim.claimant_user_id !== userId) throw new ClaimError('Not your claim', 403, 'FORBIDDEN');
    if (claim.status !== 'pending') throw new ClaimError(`Cannot cancel a ${claim.status} claim`, 409, 'CLAIM_NOT_PENDING');

    await claim.update({ status: 'cancelled', verification_token_hash: null }, { transaction });
    await audit.record(db, {
        action: audit.ACTIONS.CLAIM_CANCELLED,
        entityType: 'business_claim', entityId: claim.id, actorId: userId, actorRole: 'user',
        before: { status: 'pending' }, after: { status: 'cancelled' }, transaction,
    });
    return claim;
}

/**
 * Revokes an approved claim and restores the pre-claim canonical values.
 *
 * Restoration is not a copy-back: the owner's overrides are DEACTIVATED and the business is
 * re-projected from its sources. The provider value returns because it was never overwritten
 * in the first place — which is why this cannot silently fail to restore something.
 *
 * The override rows survive, deactivated, so the record of what the owner asserted is not
 * destroyed along with their access.
 */
async function revokeClaim(db, { claimId, reviewerId, reviewerRole = 'admin', reason = null }, { transaction = null } = {}) {
    const claim = await db.DirectoryBusinessClaim.findByPk(claimId, { transaction });
    if (!claim) throw new ClaimError('Claim not found', 404, 'NOT_FOUND');
    if (claim.status !== 'approved') throw new ClaimError(`Cannot revoke a ${claim.status} claim`, 409, 'CLAIM_NOT_APPROVED');

    const business = await db.DirectoryBusiness.findByPk(claim.business_id, { transaction });

    const overrides = await db.DirectoryBusinessFieldOverride.findAll({
        where: { business_id: claim.business_id, is_active: true },
        transaction,
    });
    const restoredFields = overrides.map((o) => o.field);
    for (const override of overrides) {
        await override.update({ is_active: false, deactivated_at: new Date() }, { transaction });
    }

    await claim.update({
        status: 'revoked',
        reviewer_id: reviewerId,
        revoked_at: new Date(),
        reviewer_note: reason ? String(reason).slice(0, 2000) : claim.reviewer_note,
    }, { transaction });

    if (business) {
        await business.update({
            // Verification was tied to the claim; without the claim it no longer holds, and
            // leaving a "Verified" badge behind would be the page asserting something untrue.
            verification_status: 'unverified',
            verified_at: null,
            claimed_at: null,
            claimed_by_claim_id: null,
        }, { transaction });
        // Recomputes the canonical row WITHOUT the owner layer. Provider values reappear.
        await conflictResolution.reprojectBusiness(db, claim.business_id, { transaction });
    }

    await audit.record(db, {
        action: audit.ACTIONS.CLAIM_REVOKED,
        entityType: 'business_claim', entityId: claim.id,
        actorId: reviewerId, actorRole: reviewerRole,
        before: { status: 'approved' }, after: { status: 'revoked' }, reason, transaction,
    });
    if (restoredFields.length) {
        await audit.record(db, {
            action: audit.ACTIONS.CANONICAL_FIELD_RESTORED,
            entityType: 'business', entityId: claim.business_id,
            actorId: reviewerId, actorRole: reviewerRole,
            after: { restored_fields: restoredFields },
            reason: 'claim revoked — owner overrides deactivated, canonical re-projected from sources',
            transaction,
        });
    }
    return { claim, restoredFields };
}

/**
 * The approved claim granting a user edit rights over a business, or null.
 * Every owner-authorisation decision goes through this — never through a request field.
 */
async function activeClaimFor(db, { businessId, userId }, { transaction = null } = {}) {
    if (!userId || !businessId) return null;
    return db.DirectoryBusinessClaim.findOne({
        where: { business_id: businessId, claimant_user_id: userId, status: 'approved' },
        transaction,
    });
}

module.exports = {
    ClaimError,
    VERIFICATION_TTL_MS,
    createChallenge,
    challengeMatches,
    resolveDestination,
    assertCanSend,
    sendVerificationCode,
    submitClaim,
    completeVerification,
    approveClaim,
    rejectClaim,
    cancelClaim,
    revokeClaim,
    activeClaimFor,
};
