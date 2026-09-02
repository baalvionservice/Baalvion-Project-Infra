'use strict';

const { Op } = require('sequelize');
const { slugify } = require('./normalizationService');

// Slug generation and the guarantee that a published URL never 404s.
//
// Two rules drive everything here:
//   1. A business slug is unique within its CITY, not globally — the public URL always
//      carries the city segment, so "joes-pizza" can exist in a hundred cities.
//   2. A slug that has been published is never silently changed. Renames go through
//      `renameBusinessSlug`, which writes the old slug to directory_business_slug_history
//      so the retired URL can 301 instead of dying.

const NIL_UUID = '00000000-0000-0000-0000-000000000000';

// Reserved first-segment words that must never become a country/category slug, or the
// directory would shadow its own routes.
const RESERVED_SLUGS = new Set([
    'directory', 'search', 'api', 'admin', 'sitemap', 'robots', 'assets',
    'static', 'new', 'edit', 'claim', 'login', 'register', 'about',
    // Ownership surfaces. A country or category slugged "manage" would shadow
    // /directory/manage/{id} and make the owner's own listing unreachable.
    'claims', 'manage', 'owned',
]);

function isReserved(slug) {
    return RESERVED_SLUGS.has(slug);
}

// Collision strategy: append -2, -3, ... The first writer keeps the clean slug.
// `exists` is injected so this is testable without a database and reusable for any entity.
async function generateUniqueSlug(source, exists, { fallback = 'listing', maxAttempts = 500 } = {}) {
    let base = slugify(source, fallback);
    if (isReserved(base)) base = `${base}-listing`;

    if (!(await exists(base))) return base;

    for (let i = 2; i <= maxAttempts; i += 1) {
        const candidate = `${base}-${i}`;
        if (!(await exists(candidate))) return candidate;
    }
    // Pathological case (500 identical names in one city). Fall back to a random suffix
    // rather than looping forever or throwing during a bulk import.
    const suffix = Math.random().toString(36).slice(2, 8);
    return `${base}-${suffix}`;
}

// --- business slugs, scoped to city ---------------------------------------------------

function cityScope(cityId) {
    return cityId || NIL_UUID;
}

async function businessSlugExists(db, cityId, slug, { excludeId = null, transaction = null } = {}) {
    // Match the COALESCE-based unique index: a NULL city is its own "global" bucket.
    const where = { slug, city_id: cityId || null };
    if (excludeId) where.id = { [Op.ne]: excludeId };

    const taken = await db.DirectoryBusiness.count({ where, transaction });
    if (taken > 0) return true;

    // A slug retired by a rename still owns its URL — reusing it would hijack an existing
    // 301 target and silently point an old link at a different business.
    const historical = await db.DirectoryBusinessSlugHistory.count({
        where: { old_slug: slug, city_id: cityId || null },
        transaction,
    });
    return historical > 0;
}

async function generateBusinessSlug(db, { name, cityId, excludeId = null, transaction = null }) {
    return generateUniqueSlug(
        name,
        (candidate) => businessSlugExists(db, cityId, candidate, { excludeId, transaction }),
        { fallback: 'business' }
    );
}

// Rename with history. Returns the new slug, or the current one if nothing changed.
async function renameBusinessSlug(db, business, newName, { transaction = null } = {}) {
    const desired = slugify(newName, 'business');
    if (desired === business.slug) return business.slug;

    const next = await generateBusinessSlug(db, {
        name: newName,
        cityId: business.city_id,
        excludeId: business.id,
        transaction,
    });

    await db.DirectoryBusinessSlugHistory.create(
        { business_id: business.id, old_slug: business.slug, city_id: business.city_id },
        { transaction }
    );
    await business.update({ slug: next }, { transaction });
    return next;
}

// Resolve a possibly-retired slug. Returns { business, redirect } — the caller issues a 301
// when `redirect` is true.
async function resolveBusinessSlug(db, { cityId, slug, transaction = null }) {
    const current = await db.DirectoryBusiness.findOne({
        where: { slug, city_id: cityId || null },
        transaction,
    });
    if (current) return { business: current, redirect: false };

    const historical = await db.DirectoryBusinessSlugHistory.findOne({
        where: { old_slug: slug, city_id: cityId || null },
        transaction,
    });
    if (!historical) return { business: null, redirect: false };

    const target = await db.DirectoryBusiness.findByPk(historical.business_id, { transaction });
    return { business: target, redirect: Boolean(target) };
}

module.exports = {
    RESERVED_SLUGS,
    isReserved,
    generateUniqueSlug,
    generateBusinessSlug,
    businessSlugExists,
    renameBusinessSlug,
    resolveBusinessSlug,
    cityScope,
    NIL_UUID,
};
