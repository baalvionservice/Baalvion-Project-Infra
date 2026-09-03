'use strict';

const crypto = require('crypto');

// Deterministic field-level conflict resolution across providers.
//
// When Provider A says the phone is X and Provider B says Y, the canonical business row must
// not depend on which import happened to run last. The winner is chosen by an explicit,
// configurable ordering — and every provider's original value is preserved on its own
// directory_business_sources row, so a priority change can be re-applied without re-importing.
//
// Ordering, highest first:
//   0. VERIFIED OWNER OVERRIDE    — a field corrected by an approved claim
//   1. provider priority          (admin-configured, not hardcoded)
//   2. source freshness           (last_seen_at) — a newer statement from the same tier wins
//   3. source id                  — a stable tiebreak so the result never flip-flops
//
// The owner tier sits ABOVE every provider because a verified owner is the primary source of
// truth about their own business. Crucially it does not REPLACE provider data — it is consulted
// first and nothing in directory_business_sources is written. That is what makes an approved
// claim reversible by construction: deactivate the overrides, re-project, and the provider
// value reappears because it was never overwritten. There is no restore procedure to get wrong.
//
// Every resolved field records WHERE it came from, and that provenance is persisted on the
// canonical row (`field_provenance`), so "name -> Provider A, website -> claimed owner" is a
// lookup rather than a re-derivation.

// Fields the canonical row projects from its sources. Location and category are resolved by
// their own services, so they are not contested here.
const CANONICAL_FIELDS = [
    'name', 'legal_name', 'description', 'short_description',
    'website', 'email', 'phone',
    'address_line_1', 'address_line_2', 'postal_code',
    'latitude', 'longitude',
];

/** Stable hash of a source's contribution — lets a re-import detect "unchanged" cheaply. */
function contentHash(fieldValues) {
    const ordered = {};
    for (const key of Object.keys(fieldValues || {}).sort()) {
        const value = fieldValues[key];
        if (value !== null && value !== undefined && value !== '') ordered[key] = value;
    }
    return crypto.createHash('sha256').update(JSON.stringify(ordered)).digest('hex').slice(0, 64);
}

function isPresent(value) {
    return value !== null && value !== undefined && String(value).trim() !== '';
}

/**
 * Sorts sources into precedence order. `sources` must carry their provider (or a
 * providerPriority) — a source whose provider could not be loaded sorts last rather than
 * throwing, so one bad row cannot break a whole projection.
 */
function orderSources(sources) {
    return [...sources].sort((a, b) => {
        const pa = a.provider ? a.provider.priority : (a.providerPriority ?? -1);
        const pb = b.provider ? b.provider.priority : (b.providerPriority ?? -1);
        if (pb !== pa) return pb - pa;

        const ta = new Date(a.last_seen_at || 0).getTime();
        const tb = new Date(b.last_seen_at || 0).getTime();
        if (tb !== ta) return tb - ta;

        return String(a.id).localeCompare(String(b.id));
    });
}

/**
 * Projects a canonical field set from a business's sources.
 *
 * Returns { values, attribution } where `values` holds only the fields some source actually
 * supplied — a field nobody provides is omitted rather than nulled, so the projection never
 * erases data that arrived by another route (an admin edit, say).
 *
 * `withdrawn` sources are excluded: a provider that pulled a record must stop influencing
 * the public row, without the record itself being deleted.
 */
function resolveCanonical(sources, { fields = CANONICAL_FIELDS, ownerOverrides = [] } = {}) {
    const usable = orderSources(
        (sources || [])
            .filter((s) => s.status !== 'withdrawn')
            // A share-alike source is excluded from the CANONICAL row even when its licence
            // permits display. ODbL's obligation attaches to a Derivative Database, and this
            // function IS the derivation — it takes a field from one provider and a field from
            // another and produces a new merged record. Letting such a source contribute one
            // value here would pull the share-alike obligation onto the merged row and, through
            // it, onto everything merged alongside it. The data remains stored, attributable
            // and displayable in its own right; it simply does not enter the merge.
            //
            // Defaults to permitted, so a provider predating this rule behaves exactly as
            // before; only a provider explicitly marked otherwise is held out.
            .filter((s) => {
                const provider = s.provider;
                if (!provider) return true;
                if (provider.can_merge_into_canonical === false) return false;
                return provider.requires_share_alike !== true;
            }),
    );
    const values = {};
    const provenance = {};

    // The owner tier, indexed by field. Only ACTIVE overrides count — a deactivated row is
    // the record of a past assertion, not a current one, which is precisely what lets a
    // revoked claim fall back to provider data without deleting the owner's history.
    const overrideByField = new Map(
        (ownerOverrides || [])
            .filter((o) => o.is_active !== false)
            .map((o) => [o.field, o]),
    );

    for (const field of fields) {
        // 0. Verified owner override, ahead of every provider.
        const override = overrideByField.get(field);
        if (override && isPresent(override.value)) {
            values[field] = override.value;
            provenance[field] = {
                layer: 'owner',
                claimId: override.claim_id || null,
                overrideId: override.id || null,
                setByUserId: override.set_by_user_id || null,
            };
            continue;
        }

        // 1-3. Providers, in precedence order.
        for (const source of usable) {
            const candidate = (source.field_values || {})[field];
            if (isPresent(candidate)) {
                values[field] = candidate;
                provenance[field] = {
                    layer: 'provider',
                    sourceId: source.id,
                    providerId: source.provider_id,
                    providerKey: source.provider ? source.provider.provider_key : null,
                };
                break; // first source in precedence order wins
            }
        }
    }

    // The highest-priority contributing source becomes the primary provider — the one whose
    // licence governs display and indexing of the canonical row.
    const primary = usable[0] || null;

    return {
        values,
        provenance,
        primaryProviderId: primary ? primary.provider_id : null,
        primaryProviderKey: primary && primary.provider ? primary.provider.provider_key : null,
        contributingSourceCount: usable.length,
    };
}

/**
 * Recomputes and persists the canonical projection for one business.
 * Called after any source is added, updated or withdrawn — including after an admin changes a
 * provider's priority, which is what makes priority changes take effect without re-importing.
 */
async function reprojectBusiness(db, businessId, { transaction = null } = {}) {
    const [sources, ownerOverrides] = await Promise.all([
        db.DirectoryBusinessSource.findAll({
            where: { business_id: businessId },
            include: [{ association: 'provider', attributes: ['id', 'provider_key', 'priority'] }],
            transaction,
        }),
        // Owner corrections are a projection input, exactly like a provider source.
        db.DirectoryBusinessFieldOverride
            ? db.DirectoryBusinessFieldOverride.findAll({
                where: { business_id: businessId, is_active: true },
                transaction,
            })
            : [],
    ]);
    // Nothing to project from. A business with neither sources nor overrides was created
    // directly (admin/first-party) and its row IS the truth — re-projecting would blank it.
    if (!sources.length && !ownerOverrides.length) return null;

    const projection = resolveCanonical(sources, { ownerOverrides });
    const business = await db.DirectoryBusiness.findByPk(businessId, { transaction });
    if (!business) return null;

    const { deriveBusinessFields } = require('./normalizationService');
    const country = business.country_id
        ? await db.DirectoryCountry.findByPk(business.country_id, { transaction })
        : null;

    const merged = { ...business.get({ plain: true }), ...projection.values };
    const derived = deriveBusinessFields(merged, { dialCode: country ? country.phone_code : null });

    await business.update({
        ...projection.values,
        ...derived,
        primary_provider_id: projection.primaryProviderId,
        source_provider: projection.primaryProviderKey,
        // Persisted so a reviewer can see the origin of every canonical field without the
        // resolver being re-run — and so the answer cannot drift from what was actually applied.
        field_provenance: projection.provenance,
    }, { transaction });

    return { business, projection };
}

module.exports = {
    CANONICAL_FIELDS,
    contentHash,
    orderSources,
    resolveCanonical,
    reprojectBusiness,
    isPresent,
};
