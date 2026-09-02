'use strict';

const audit = require('./auditService');
const claimService = require('./claimService');
const conflictResolution = require('./conflictResolutionService');
const { deriveBusinessFields } = require('./normalizationService');
const accentService = require('./accentService');

// Edits made by a verified business owner.
//
// An owner edit is NOT an UPDATE on directory_businesses. It writes a row to
// directory_business_field_overrides and re-projects the canonical record. Three things follow
// from that, and all three are requirements rather than side effects:
//
//   * provider data is never overwritten, so it cannot be lost;
//   * revoking the claim restores the provider value by deactivating a row;
//   * every canonical field keeps an explainable origin in `field_provenance`.
//
// Authorisation is by APPROVED CLAIM, looked up server-side from the token's user id. No
// request field participates in deciding who owns what.

class OwnerEditError extends Error {
    constructor(message, status = 403, code = 'FORBIDDEN') {
        super(message);
        this.status = status;
        this.code = code;
    }
}

// The complete set of canonical fields an owner may correct. An allow-list, not a deny-list:
// a field added to the business model later is NOT editable until someone deliberately adds
// it here, which is the safe direction for that mistake to fail in.
const OWNER_EDITABLE_FIELDS = [
    'name', 'legal_name', 'description', 'short_description',
    'website', 'email', 'phone',
    'address_line_1', 'address_line_2', 'postal_code',
];

// Explicitly enumerated so the reason each is excluded is written down rather than implied.
const FORBIDDEN_FIELD_REASONS = {
    id: 'canonical identity',
    slug: 'published URL — renaming goes through the slug service so a 301 is always left behind',
    status: 'publication decision, not an owner decision',
    verification_status: 'set by claim review, never by the claimant',
    duplicate_of_id: 'identity resolution',
    country_id: 'geography drives the canonical URL and is validated on import',
    region_id: 'geography drives the canonical URL and is validated on import',
    city_id: 'geography drives the canonical URL and is validated on import',
    locality_id: 'geography drives the canonical URL and is validated on import',
    primary_provider_id: 'provider provenance',
    source_provider: 'provider provenance',
    source_reference: 'provider provenance',
    completeness_score: 'derived',
    field_provenance: 'derived',
    claimed_by_claim_id: 'set by claim review',
};

/**
 * Confirms the user owns this business, returning the claim.
 * Admins are NOT silently treated as owners here — an admin edit is a different action with a
 * different audit actor, and blurring them would make the log unable to say who really changed a field.
 */
async function requireOwnership(db, { businessId, userId }, { transaction = null } = {}) {
    const claim = await claimService.activeClaimFor(db, { businessId, userId }, { transaction });
    if (!claim) throw new OwnerEditError('You do not have an approved claim on this listing', 403, 'NOT_CLAIM_OWNER');
    return claim;
}

/** Rejects anything outside the allow-list, naming the field so the error is actionable. */
function assertEditable(fields) {
    const rejected = Object.keys(fields).filter((f) => !OWNER_EDITABLE_FIELDS.includes(f));
    if (rejected.length) {
        const err = new OwnerEditError(
            `These fields cannot be edited by a business owner: ${rejected.join(', ')}`,
            422, 'FIELD_NOT_EDITABLE',
        );
        err.details = Object.fromEntries(
            rejected.map((f) => [f, FORBIDDEN_FIELD_REASONS[f] || 'not an owner-editable field']),
        );
        throw err;
    }
}

/**
 * Applies owner edits as override rows, then re-projects the canonical business.
 *
 * A field set to null/'' DEACTIVATES its override rather than storing an empty value, which
 * is how an owner "reverts to whatever the providers say" — the provider value reappears on
 * the next projection.
 */
async function applyOwnerEdits(db, { businessId, userId, fields, actorRole = 'user' }, { transaction = null } = {}) {
    const claim = await requireOwnership(db, { businessId, userId }, { transaction });

    // The brand accent is PRESENTATION, not a canonical business field, so it is written
    // directly rather than through the provider-precedence override layer — no provider ever
    // supplies it and none can be outranked by it. Split out before the allow-list check.
    const { owner_accent_color: accentInput, ...canonicalFields } = fields;
    const hasAccent = Object.prototype.hasOwnProperty.call(fields, 'owner_accent_color');
    assertEditable(canonicalFields);

    const business = await db.DirectoryBusiness.findByPk(businessId, { transaction });
    if (!business) throw new OwnerEditError('Business not found', 404, 'NOT_FOUND');

    const before = {};
    const after = {};

    if (hasAccent) {
        // Rejects an unreadable colour at write time with an actionable message, rather than
        // accepting it and silently dropping it at render — which would look like a bug.
        const accent = accentService.validateAccent(accentInput);
        await business.update({ owner_accent_color: accent }, { transaction });
        before.owner_accent_color = business.owner_accent_color ?? null;
        after.owner_accent_color = accent;
    }

    for (const [field, rawValue] of Object.entries(canonicalFields)) {
        const value = rawValue === null || rawValue === undefined || String(rawValue).trim() === ''
            ? null
            : String(rawValue).trim();

        const existing = await db.DirectoryBusinessFieldOverride.findOne({
            where: { business_id: businessId, field, is_active: true },
            transaction,
        });

        before[field] = business[field] ?? null;
        after[field] = value;

        if (value === null) {
            // Revert to the provider layer: deactivate, never delete — the assertion the owner
            // once made stays on the record.
            if (existing) await existing.update({ is_active: false, deactivated_at: new Date() }, { transaction });
            continue;
        }

        if (existing) {
            await existing.update({ value, set_by_user_id: userId, claim_id: claim.id }, { transaction });
        } else {
            await db.DirectoryBusinessFieldOverride.create({
                business_id: businessId,
                claim_id: claim.id,
                field,
                value,
                // What the canonical row held at the moment of the edit. Informational: the
                // real restore path is re-projection, not replaying this.
                previous_value: business[field] ?? null,
                source_layer: 'owner',
                set_by_user_id: userId,
                is_active: true,
            }, { transaction });
        }
    }

    // Re-projects with the owner layer on top of the providers. Skipped when the edit was
    // presentation only — there is nothing in the canonical projection to recompute.
    const projected = Object.keys(canonicalFields).length
        ? await conflictResolution.reprojectBusiness(db, businessId, { transaction })
        : true;

    // A business with no provider sources at all has nothing to project from, so the override
    // is applied to the canonical row directly. Derived columns are recomputed the same way
    // the projection would, so completeness and normalised keys never go stale.
    if (!projected) {
        const patch = Object.fromEntries(
            Object.entries(after).filter(([, v]) => v !== null),
        );
        const merged = { ...business.get({ plain: true }), ...patch };
        const country = business.country_id
            ? await db.DirectoryCountry.findByPk(business.country_id, { transaction })
            : null;
        await business.update({
            ...patch,
            ...deriveBusinessFields(merged, { dialCode: country ? country.phone_code : null }),
            field_provenance: {
                ...(business.field_provenance || {}),
                ...Object.fromEntries(Object.keys(patch).map((f) => [f, { layer: 'owner', claimId: claim.id }])),
            },
        }, { transaction });
    }

    const changed = audit.diff(before, after);
    if (changed.after) {
        await audit.record(db, {
            action: audit.ACTIONS.CANONICAL_FIELD_OVERRIDDEN,
            entityType: 'business', entityId: businessId,
            actorId: userId, actorRole,
            before: changed.before, after: changed.after,
            reason: 'verified owner edit',
            transaction,
        });
    }

    await business.reload({ transaction });
    return { business, claim, changedFields: Object.keys(changed.after || {}) };
}

module.exports = {
    OwnerEditError,
    OWNER_EDITABLE_FIELDS,
    FORBIDDEN_FIELD_REASONS,
    requireOwnership,
    assertEditable,
    applyOwnerEdits,
};
