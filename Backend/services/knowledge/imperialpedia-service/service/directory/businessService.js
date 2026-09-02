'use strict';

const { deriveBusinessFields } = require('./normalizationService');
const { generateBusinessSlug, renameBusinessSlug } = require('./slugService');
const duplicateDetection = require('./duplicateDetectionService');
const sitemapService = require('./sitemapService');

// Write path for businesses. Every create/update funnels through here so derived columns
// (slug, *_normalized, completeness_score) can never drift from the data they describe —
// the importer calls exactly these functions rather than reimplementing the rules.

// Only these columns may be set from request input. Anything not listed — id, status
// transitions handled elsewhere, verified_at, duplicate_of_id, the derived columns — is
// unassignable from the outside, which is the mass-assignment guard for this module.
const ASSIGNABLE = [
    'name', 'legal_name', 'description', 'short_description',
    'website', 'email', 'phone',
    'address_line_1', 'address_line_2', 'postal_code',
    'country_id', 'region_id', 'city_id', 'locality_id',
    'latitude', 'longitude',
    'source_type', 'source_provider', 'source_reference',
];

function pickAssignable(input) {
    const out = {};
    for (const key of ASSIGNABLE) {
        if (Object.prototype.hasOwnProperty.call(input, key)) out[key] = input[key];
    }
    return out;
}

// Location integrity: a city must belong to the stated country/region, or the URL chain
// that renders this business would be incoherent.
async function assertLocationConsistent(db, attrs, { transaction = null } = {}) {
    const country = await db.DirectoryCountry.findByPk(attrs.country_id, { transaction });
    if (!country) throw Object.assign(new Error('country_id does not exist'), { status: 422 });

    if (attrs.region_id) {
        const region = await db.DirectoryRegion.findByPk(attrs.region_id, { transaction });
        if (!region) throw Object.assign(new Error('region_id does not exist'), { status: 422 });
        if (region.country_id !== attrs.country_id) {
            throw Object.assign(new Error('region does not belong to country'), { status: 422 });
        }
    }
    if (attrs.city_id) {
        const city = await db.DirectoryCity.findByPk(attrs.city_id, { transaction });
        if (!city) throw Object.assign(new Error('city_id does not exist'), { status: 422 });
        if (city.country_id !== attrs.country_id) {
            throw Object.assign(new Error('city does not belong to country'), { status: 422 });
        }
        if (attrs.region_id && city.region_id && city.region_id !== attrs.region_id) {
            throw Object.assign(new Error('city does not belong to region'), { status: 422 });
        }
    }
    return country;
}

/**
 * `isNew` and `preValidated` are the importer's fast path, and both are safe only because of
 * something the importer already knows:
 *
 *   isNew        — the business was created moments ago, so it has no category rows to delete.
 *   preValidated — the ids came from directory_category_mappings, which holds a foreign key
 *                  to directory_categories. They exist by construction; re-selecting them to
 *                  confirm is a query per record for an answer the schema already guarantees.
 *
 * An admin-supplied payload gets neither, because there the ids are arbitrary user input.
 */
async function syncCategories(db, business, categoryIds, {
    transaction = null, isNew = false, preValidated = false,
} = {}) {
    if (!Array.isArray(categoryIds)) return;
    const unique = [...new Set(categoryIds.filter(Boolean))];
    if (!isNew) {
        await db.DirectoryBusinessCategory.destroy({ where: { business_id: business.id }, transaction });
    }
    if (unique.length === 0) return;

    if (!preValidated) {
        const found = await db.DirectoryCategory.findAll({ where: { id: unique }, transaction });
        if (found.length !== unique.length) {
            throw Object.assign(new Error('one or more category_ids do not exist'), { status: 422 });
        }
    }
    await db.DirectoryBusinessCategory.bulkCreate(
        unique.map((id, i) => ({ business_id: business.id, category_id: id, is_primary: i === 0 })),
        { transaction }
    );
}

async function createBusiness(db, input, {
    transaction = null, runDuplicateCheck = true, resolvedCountry = null,
    preValidatedCategories = false,
} = {}) {
    const attrs = pickAssignable(input);
    // `resolvedCountry` is the importer's fast path. assertLocationConsistent issues three
    // findByPk calls (country, region, city) to prove the hierarchy is coherent — which is
    // correct for an admin-supplied payload, where the ids are arbitrary user input.
    //
    // The importer has ALREADY established that: locationResolverService found the city
    // *within* the country and region, so the hierarchy is coherent by construction. Repeating
    // the check per record was three redundant queries on every row of a ten-million-row file,
    // and they were the same three rows every time. Callers that cannot make that guarantee
    // simply omit the option and get the full check.
    const country = resolvedCountry || await assertLocationConsistent(db, attrs, { transaction });

    const slug = await generateBusinessSlug(db, { name: attrs.name, cityId: attrs.city_id || null, transaction });
    const derived = deriveBusinessFields(attrs, { dialCode: country.phone_code });

    const business = await db.DirectoryBusiness.create({
        ...attrs,
        ...derived,
        slug,
        // New listings start as drafts. Nothing reaches a public listing or a sitemap until
        // it is explicitly activated — that is what keeps an import from publishing itself.
        status: input.status === 'active' ? 'active' : 'draft',
        verification_status: 'unverified',
    }, { transaction });

    // A business created here has no existing category rows, so the delete is skipped.
    // Validation is skipped only when the caller states the ids are already trusted.
    await syncCategories(db, business, input.category_ids, {
        transaction, isNew: true, preValidated: Boolean(preValidatedCategories),
    });
    if (runDuplicateCheck) await duplicateDetection.detectForBusiness(db, business, { transaction });
    return business;
}

async function updateBusiness(db, business, input, { transaction = null } = {}) {
    const attrs = pickAssignable(input);
    const merged = { ...business.get({ plain: true }), ...attrs };
    const country = await assertLocationConsistent(db, merged, { transaction });

    // A published slug is never silently rewritten. Renaming is opt-in and always leaves a
    // 301 behind it.
    if (attrs.name && attrs.name !== business.name && input.regenerate_slug === true) {
        await renameBusinessSlug(db, business, attrs.name, { transaction });
    }

    const derived = deriveBusinessFields(merged, { dialCode: country.phone_code });
    await business.update({ ...attrs, ...derived }, { transaction });

    if (input.category_ids) await syncCategories(db, business, input.category_ids, { transaction });
    return business;
}

// Status changes are their own operation, not a field on update — activating a listing is a
// publishing decision with SEO consequences.
async function setStatus(db, business, status, { transaction = null } = {}) {
    if (!db.DirectoryBusiness.STATUSES.includes(status)) {
        throw Object.assign(new Error(`invalid status "${status}"`), { status: 422 });
    }
    const updated = await business.update({ status }, { transaction });
    // Publishing or retiring a listing changes which URLs belong in the sitemap. Cached
    // shards are dropped here rather than left to expire, so a de-activated business stops
    // being offered to Google immediately instead of up to a TTL later. The TTL remains the
    // backstop for changes made outside this service (and for other processes' caches).
    sitemapService.invalidate();
    return updated;
}

module.exports = {
    ASSIGNABLE,
    pickAssignable,
    assertLocationConsistent,
    syncCategories,
    createBusiness,
    updateBusiness,
    setStatus,
};
