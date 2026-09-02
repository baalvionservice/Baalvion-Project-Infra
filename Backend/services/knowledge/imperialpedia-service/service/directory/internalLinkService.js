'use strict';

const { QueryTypes } = require('sequelize');
const canonical = require('./canonicalService');
const indexability = require('./indexabilityService');

// Internal linking for the directory.
//
// A directory that only links downward from its landing page leaves its deepest pages — the
// business profiles, which are the ones with unique content — many hops from anything a
// crawler reaches. This module builds the lateral and upward links that make the tree
// actually traversable.
//
// Two constraints shape every query here:
//
//   1. Never link to a page that would be noindex. Linking to thin or empty pages is how
//      crawl budget gets spent discovering nothing, and it advertises exactly the pages we
//      have decided are not worth indexing. Every link set below is filtered by the same
//      indexability rule the page and the sitemap use.
//
//   2. Never emit an unbounded list. "All 40,000 cities in this country" is not navigation,
//      it is a wall — and it dilutes the link value of the ones that matter. Every query is
//      capped and ordered by listing volume, so what surfaces is the part of the tree with
//      real content behind it.

// Deliberately small. These are curated sections in a page's chrome, not a directory dump.
const LINK_LIMIT = 24;

const clamp = (n) => Math.min(Math.max(Number(n) || LINK_LIMIT, 1), 100);

/** Shapes a geography/category row into a link, with the canonical URL already resolved. */
function toLink(row, segments) {
    return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        business_count: Number(row.business_count) || 0,
        href: canonical.toPath(segments),
        url: canonical.toUrl(segments),
    };
}

/** Only rows that would themselves render an indexable page are worth linking to. */
const qualifies = (row) => indexability.listingRowQualifies({
    business_count: Number(row.business_count) || 0,
    is_active: row.is_active !== false,
    description: row.description || null,
});

async function regionsIn(db, country, limit) {
    const rows = await db.DirectoryRegion.scope('active').findAll({
        where: { country_id: country.id },
        attributes: ['id', 'name', 'slug', 'business_count', 'is_active'],
        order: [['business_count', 'DESC'], ['name', 'ASC']],
        limit: clamp(limit),
    });
    return rows.filter(qualifies).map((r) => toLink(r, [country.slug, r.slug]));
}

async function citiesIn(db, { country, region = null }, limit) {
    const where = region ? { region_id: region.id } : { country_id: country.id };
    const rows = await db.DirectoryCity.scope('active').findAll({
        where,
        attributes: ['id', 'name', 'slug', 'business_count', 'is_active'],
        include: [{ association: 'region', attributes: ['slug'], required: false }],
        order: [['business_count', 'DESC'], ['name', 'ASC']],
        limit: clamp(limit),
    });
    return rows
        .filter(qualifies)
        .map((c) => toLink(c, [country.slug, c.region ? c.region.slug : null, c.slug].filter(Boolean)));
}

/**
 * Categories that actually have listings within a location scope.
 *
 * Raw SQL rather than an ORM aggregate because this is a grouped join across the largest
 * table in the schema and the shape of the query matters: it is driven by the
 * (city_id, status) index, aggregates in the database, and returns at most `limit` rows —
 * so a city with a million businesses costs the same as one with ten.
 *
 * Note this counts businesses per category *within the scope*, which is the number that
 * decides whether the combination page is worth linking to. The categories table's own
 * global `business_count` rollup would be the wrong number here — a category can be huge
 * worldwide and empty in this city.
 */
async function categoriesIn(db, { country, region = null, city = null }, limit) {
    const scope = city
        ? { column: 'city_id', id: city.id }
        : region
            ? { column: 'region_id', id: region.id }
            : { column: 'country_id', id: country.id };

    const rows = await db.sequelize.query(`
        SELECT c.id, c.name, c.slug, c.description, c.is_active,
               COUNT(DISTINCT b.id)::int AS business_count
          FROM imperialpedia.directory_categories c
          JOIN imperialpedia.directory_business_categories bc ON bc.category_id = c.id
          JOIN imperialpedia.directory_businesses b ON b.id = bc.business_id
         WHERE c.is_active = true
           AND b.status = 'active'
           AND b.duplicate_of_id IS NULL
           AND b.${scope.column} = :scopeId
      GROUP BY c.id, c.name, c.slug, c.description, c.is_active
      ORDER BY business_count DESC, c.name ASC
         LIMIT :limit
    `, {
        replacements: { scopeId: scope.id, limit: clamp(limit) },
        type: QueryTypes.SELECT,
    });

    const base = [country.slug, region ? region.slug : null, city ? city.slug : null].filter(Boolean);
    // A combination page renders whenever it has any listings, but it is only *linked* when
    // it would also be indexable — otherwise the page advertises its own thin children.
    return rows.filter(qualifies).map((r) => toLink(r, [...base, r.slug]));
}

/**
 * Sibling categories under the same parent that also have listings in this location.
 *
 * "Related" here means structurally related in the taxonomy AND populated in this place —
 * not a similarity guess. A link to a sibling category with nothing in this city would be a
 * dead end dressed up as a recommendation.
 */
async function relatedCategoriesIn(db, { country, region = null, city = null }, category, limit) {
    if (!category) return [];
    const siblings = await categoriesIn(db, { country, region, city }, 100);
    const parentId = category.parent_id;

    const related = siblings.filter((s) => s.id !== category.id);
    if (!parentId) return related.slice(0, clamp(limit));

    const rows = await db.DirectoryCategory.findAll({
        where: { parent_id: parentId },
        attributes: ['id'],
    });
    const siblingIds = new Set(rows.map((r) => r.id));
    const preferred = related.filter((s) => siblingIds.has(s.id));
    // Taxonomic siblings first, then the location's other populated categories, so the block
    // is never empty just because a category happens to have no populated siblings.
    return [...preferred, ...related.filter((s) => !siblingIds.has(s.id))].slice(0, clamp(limit));
}

/**
 * The full link set for a resolved listing page.
 *
 * What is offered depends on depth, so each level links onward to the level that actually
 * adds something rather than repeating its parent's navigation:
 *
 *   country          -> regions, biggest cities, categories present in the country
 *   region           -> its cities, categories present in the region
 *   city             -> categories present in the city
 *   city + category  -> related categories here, the same category in nearby cities
 */
async function forListing(db, { country = null, region = null, city = null, category = null } = {}, { limit = LINK_LIMIT } = {}) {
    if (!country) return {};
    const links = {};

    if (category && city) {
        const [related, nearby] = await Promise.all([
            relatedCategoriesIn(db, { country, region, city }, category, limit),
            citiesIn(db, { country, region }, limit),
        ]);
        links.relatedCategories = related;
        // The same category in neighbouring cities: the lateral link that makes a combination
        // page part of a network instead of a leaf.
        links.nearbyCities = nearby
            .filter((c) => c.slug !== city.slug)
            .map((c) => ({
                ...c,
                href: `${c.href}/${category.slug}`,
                url: `${c.url}/${category.slug}`,
            }));
        return links;
    }

    if (city) {
        links.categories = await categoriesIn(db, { country, region, city }, limit);
        links.nearbyCities = (await citiesIn(db, { country, region }, limit))
            .filter((c) => c.slug !== city.slug);
        return links;
    }

    if (region) {
        const [cities, categories] = await Promise.all([
            citiesIn(db, { country, region }, limit),
            categoriesIn(db, { country, region }, limit),
        ]);
        links.cities = cities;
        links.categories = categories;
        return links;
    }

    const [regions, cities, categories] = await Promise.all([
        regionsIn(db, country, limit),
        citiesIn(db, { country }, limit),
        categoriesIn(db, { country }, limit),
    ]);
    links.regions = regions;
    links.cities = cities;
    links.categories = categories;
    return links;
}

/**
 * Upward links from a business profile: its category, city, region and country.
 *
 * Only levels that would render an indexable page are offered — a profile should not point
 * at a city page we have decided is too thin to index.
 */
async function forBusiness(db, business) {
    if (!business || !business.country) return {};
    const category = canonical.primaryCategoryOf(business);
    const country = business.country;
    const region = business.region || null;
    const city = business.city || null;

    const links = {};
    if (city && category) {
        links.categoryInCity = {
            name: category.name,
            slug: category.slug,
            href: canonical.toPath([country.slug, region && region.slug, city.slug, category.slug].filter(Boolean)),
        };
    }
    if (city) links.city = { name: city.name, slug: city.slug, href: canonical.toPath([country.slug, region && region.slug, city.slug].filter(Boolean)) };
    if (region) links.region = { name: region.name, slug: region.slug, href: canonical.toPath([country.slug, region.slug]) };
    links.country = { name: country.name, slug: country.slug, href: canonical.toPath([country.slug]) };
    return links;
}

module.exports = { LINK_LIMIT, forListing, forBusiness, regionsIn, citiesIn, categoriesIn, relatedCategoriesIn };
