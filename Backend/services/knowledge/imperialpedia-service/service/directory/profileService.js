'use strict';

const hoursService = require('./hoursService');
const imageService = require('./imageService');
const attributeService = require('./attributeService');
const canonical = require('./canonicalService');

// Assembles the public business profile DTO.
//
// This is the ONLY place a public profile is built, and it exists to enforce two things the
// page cannot enforce for itself:
//
//   1. BOUNDED WORK. A profile loads its own detail rows and nothing else. It never loads the
//      city's businesses, the category's businesses, every provider source, or an unbounded
//      gallery. At a hundred million listings the difference between "the rows for this
//      business" and "a join that could fan out" is the difference between a page and an
//      outage. Every collection below is explicitly limited.
//
//   2. NO PROVIDER INTERNALS. The frontend never reconstructs a business from its sources —
//      it receives the canonical projection. Source rows, raw payloads, external ids, licence
//      configuration and provider keys stay server-side unless a licence positively requires
//      attribution, and then only as the attribution string itself.
//
// The shape returned here is the contract the frontend types mirror.

// A gallery is a page element, not an archive. Anything beyond this is not going to be looked
// at and would only cost bytes and layout work.
const MAX_GALLERY_IMAGES = 12;
const MAX_SERVICES = 60;
const MAX_PUBLIC_CONTACTS = 12;

/**
 * The include set for a full profile.
 *
 * One query with bounded children rather than a query per section. `separate: true` on the
 * hasMany associations makes Sequelize issue one additional query PER COLLECTION — five extra
 * queries, fixed, regardless of how many rows each holds. Without it, five joins multiply
 * into a cartesian product: 7 hours x 12 images x 20 services is 1,680 rows for one business.
 */
function profileInclude() {
    return [
        { association: 'city', attributes: ['id', 'name', 'slug', 'timezone'] },
        { association: 'region', attributes: ['id', 'name', 'slug'] },
        { association: 'country', attributes: ['id', 'name', 'slug', 'iso2'] },
        {
            association: 'categories',
            // `path` carries the ancestor chain ("restaurants/bakeries"), which is what lets
            // the frontend resolve a category's ROOT without knowing the taxonomy — an
            // accent is keyed on the root so "Italian Restaurants" inherits from Restaurants.
            attributes: ['id', 'name', 'slug', 'parent_id', 'path'],
            through: { attributes: ['is_primary'] },
        },
        // Licence flags only — never adapter options, credentials or field mappings.
        {
            association: 'primaryProvider',
            attributes: ['id', 'provider_key', 'name', 'can_display', 'can_public_serve',
                'can_index', 'attribution_required', 'attribution_text'],
            required: false,
        },
        {
            association: 'hours', separate: true,
            attributes: ['day_of_week', 'opens_at', 'closes_at', 'is_closed', 'is_24h',
                'valid_from', 'valid_to', 'label'],
            order: [['day_of_week', 'ASC'], ['opens_at', 'ASC']],
        },
        {
            association: 'images', separate: true,
            where: { status: 'active' },
            attributes: ['id', 'url', 'alt_text', 'caption', 'position', 'is_primary',
                'width', 'height', 'status', 'source_layer'],
            order: [['is_primary', 'DESC'], ['position', 'ASC'], ['id', 'ASC']],
            limit: MAX_GALLERY_IMAGES,
        },
        {
            association: 'services', separate: true,
            attributes: ['id', 'name', 'slug', 'description', 'position'],
            order: [['position', 'ASC'], ['name', 'ASC']],
            limit: MAX_SERVICES,
        },
        {
            association: 'attributes', separate: true,
            attributes: ['id', 'definition_id', 'value_boolean', 'value_text', 'value_number'],
            include: [{
                association: 'definition',
                attributes: ['key', 'label', 'data_type', 'group_name', 'is_active'],
            }],
        },
        {
            association: 'contacts', separate: true,
            // Private contacts are excluded IN THE QUERY, not filtered after loading — a
            // private address must never be in a payload that some later refactor forgets to
            // strip.
            where: { is_public: true },
            attributes: ['id', 'contact_type', 'platform', 'value', 'label', 'is_primary'],
            order: [['is_primary', 'DESC'], ['contact_type', 'ASC']],
            limit: MAX_PUBLIC_CONTACTS,
        },
    ];
}

/** Loads a business with everything a profile needs, and nothing it does not. */
async function loadForProfile(db, businessId, { transaction = null } = {}) {
    return db.DirectoryBusiness.findByPk(businessId, { include: profileInclude(), transaction });
}

/**
 * Ownership state for the page.
 *
 * "Claimed" and "verified" are deliberately separate booleans. A provider supplying rich data
 * is not verification, and a listing must never imply we confirmed anything we did not —
 * `isVerified` is true only when the platform actually completed a claim review.
 */
function ownershipFor(business, { viewerClaim = null } = {}) {
    const isClaimed = Boolean(business.claimed_by_claim_id);
    return {
        isClaimed,
        isVerified: business.verification_status === 'verified',
        verifiedAt: business.verified_at || null,
        // Whether THIS viewer owns it — drives "manage your listing" instead of "claim this".
        viewerIsOwner: Boolean(viewerClaim),
        // Only an unclaimed, active listing can be claimed, so the CTA is not offered where
        // it would only produce a rejection.
        claimable: !isClaimed && business.status === 'active' && !business.duplicate_of_id,
    };
}

/** Public serialisation of the profile. Every section is omitted when it holds nothing. */
function serializeProfile(business, { permissions, seo, viewerClaim = null } = {}) {
    const images = imageService.orderForDisplay(business.images || []);
    const attributes = attributeService.forDisplay(business.attributes || []);
    const hours = hoursService.buildHoursPayload(business.hours || [], {
        // Times are stored as local wall-clock; without the city's zone a reader elsewhere
        // cannot interpret them.
        timezone: business.city ? business.city.timezone : null,
    });

    return {
        id: business.id,
        name: business.name,
        slug: business.slug,
        legal_name: business.legal_name || null,
        description: business.description || null,
        short_description: business.short_description || null,
        status: business.status,
        verification_status: business.verification_status,

        website: business.website || null,
        email: business.email || null,
        phone: business.phone || null,

        address_line_1: business.address_line_1 || null,
        address_line_2: business.address_line_2 || null,
        postal_code: business.postal_code || null,
        latitude: business.latitude === null || business.latitude === undefined ? null : Number(business.latitude),
        longitude: business.longitude === null || business.longitude === undefined ? null : Number(business.longitude),

        city: business.city && { id: business.city.id, name: business.city.name, slug: business.city.slug },
        region: business.region && { id: business.region.id, name: business.region.name, slug: business.region.slug },
        // iso2 travels with the country because schema.org's addressCountry wants the ISO
        // code, not the display name — see lib/directory/seo.ts.
        country: business.country && {
            id: business.country.id, name: business.country.name,
            slug: business.country.slug, iso2: business.country.iso2 || null,
        },
        categories: (business.categories || []).map((c) => ({
            id: c.id, name: c.name, slug: c.slug,
            // Top of the ancestor chain. A root category is its own root.
            root: c.path ? String(c.path).split('/')[0] : c.slug,
        })),

        hours,
        images: images.map((i) => ({
            id: i.id,
            url: i.url,
            // Empty alt is meaningful for a decorative image; null forces the renderer to
            // decide rather than silently shipping a missing accessible name.
            alt: i.alt_text || null,
            caption: i.caption || null,
            isPrimary: Boolean(i.is_primary),
            width: i.width || null,
            height: i.height || null,
        })),
        services: (business.services || []).map((s) => ({
            id: s.id, name: s.name, slug: s.slug, description: s.description || null,
        })),
        attributes,
        attributeGroups: attributeService.grouped(attributes),
        contacts: (business.contacts || []).map((c) => ({
            id: c.id, type: c.contact_type, platform: c.platform || null,
            value: c.value, label: c.label || null, isPrimary: Boolean(c.is_primary),
        })),

        ownership: ownershipFor(business, { viewerClaim }),
        // Only ever present for a CLAIMED listing whose stored colour still passes contrast.
        // Revoking a claim retires the branding without any separate cleanup step.
        accentColor: require('./accentService').renderableAccent(business),
        canonicalUrl: canonical.businessUrl(business),
        // Rendered on every page carrying this provider's data when the licence demands it —
        // a licence obligation, never a design choice. Absent otherwise: attribution is not
        // invented for providers that do not require it.
        attribution: permissions && permissions.attributionRequired ? permissions.attributionText : null,
        seo,
    };
}

/**
 * Per-field provenance, for REVIEWERS only.
 *
 * Answers "name -> Provider A, website -> claimed owner" without re-running the resolver. It
 * is deliberately not part of the public DTO: which vendor supplied which field is commercial
 * information, and exposing internal source ids publicly serves no visitor.
 */
function fieldProvenance(business) {
    const provenance = business.field_provenance || {};
    return Object.entries(provenance).map(([field, origin]) => ({
        field,
        layer: origin.layer || 'provider',
        providerKey: origin.providerKey || null,
        claimId: origin.claimId || null,
    }));
}

module.exports = {
    MAX_GALLERY_IMAGES, MAX_SERVICES, MAX_PUBLIC_CONTACTS,
    profileInclude, loadForProfile, ownershipFor, serializeProfile, fieldProvenance,
};
