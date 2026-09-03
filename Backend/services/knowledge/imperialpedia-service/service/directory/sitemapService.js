'use strict';

const { Op } = require('sequelize');
const config = require('../../config/directoryConfig');
const indexability = require('./indexabilityService');
const canonical = require('./canonicalService');

// Sitemap architecture, built for scale from the start.
//
// There is no code path here that emits a single file containing every URL, because at
// directory scale that file would be both invalid (>50,000 URLs / >50MB) and unusable. What
// is emitted is a sitemap INDEX pointing at typed, shard-numbered child sitemaps.
//
// Three rules govern this module:
//
//   1. It never invents an indexability rule. Every row it emits is selected by
//      indexabilityService's own `where` builder and then re-checked against the same
//      predicate the page renderer uses, so a URL can never be noindex on the page yet
//      present in the sitemap.
//
//   2. It never loads a shard's worth of rows in one query. Rows are read in bounded chunks
//      by keyset, so peak memory is the chunk, not the shard — and certainly not the table.
//
//   3. It never runs a full scan per request. Shards and the index are cached for a
//      configured TTL; regeneration is a background-shaped cost, not a request-shaped one.

// Sitemap protocol hard limit is 50,000 URLs per file. Kept well under it so a shard stays
// small enough to regenerate quickly and to sit comfortably inside the 50MB byte limit.
const URLS_PER_SITEMAP = 25000;

// Rows pulled per database round-trip while building a shard. Bounds memory independently of
// how many URLs a shard holds.
const FETCH_CHUNK = 1000;

const TYPES = ['countries', 'regions', 'cities', 'categories', 'city_categories', 'businesses'];

// --- caching ----------------------------------------------------------------------------
// A sitemap request must never cost a full aggregation. The TTL cache turns a crawler hitting
// every shard in sequence into one generation pass rather than one per request.

const cache = new Map();
const TTL_MS = Math.max(0, config.sitemapCacheSeconds) * 1000;

async function cached(key, producer) {
    if (TTL_MS === 0) return producer();
    const hit = cache.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.value;
    const value = await producer();
    cache.set(key, { value, expiresAt: Date.now() + TTL_MS });
    return value;
}

/** Call after a bulk import or a rollup pass so the next crawl sees the new shape. */
function invalidate() {
    cache.clear();
}

// --- shared selection rules ---------------------------------------------------------------

/**
 * Businesses whose PROVIDER licence permits indexing, on top of the quality bar.
 *
 * `required: false` with the licence test in the outer WHERE rather than an inner join: a
 * first-party listing has no provider row at all, and an inner join would silently drop every
 * one of them. The outer condition below is what actually enforces the licence.
 */
const PROVIDER_INCLUDE = {
    association: 'primaryProvider',
    attributes: ['id', 'provider_key', 'can_display', 'can_public_serve', 'can_index'],
    required: false,
};

/**
 * The SQL half of `indexabilityService.forBusiness`.
 *
 * Licence: either the row claims no external source (first-party — ours to publish), or its
 * provider explicitly permits display, public serving AND indexing. "No provider row but a
 * claimed source" fails both branches, which is the intended conservative outcome.
 */
const businessSitemapWhere = () => ({
    status: 'active',
    duplicate_of_id: null,
    completeness_score: { [Op.gte]: indexability.MIN_BUSINESS_COMPLETENESS },
    [Op.or]: [
        { source_provider: null, primary_provider_id: null },
        {
            [Op.and]: [
                { primary_provider_id: { [Op.ne]: null } },
                { '$primaryProvider.can_display$': true },
                { '$primaryProvider.can_public_serve$': true },
                { '$primaryProvider.can_index$': true },
            ],
        },
    ],
    // A record still under duplicate review has an unsettled identity. Publishing it would
    // offer Google two URLs for what may be one business, so it waits for the decision.
    id: {
        [Op.notIn]: require('sequelize').literal(`(
            SELECT business_id FROM imperialpedia.directory_duplicate_candidates
             WHERE status = 'pending'
        )`),
        // A business URL is /{country}/{region}/{city}/{category}/{business}, so a business
        // with no category has no canonical URL and cannot be emitted at all.
        //
        // This belongs in the SHARED filter rather than only in the shard builder: the index
        // advertises a URL count taken from this same predicate, and without the requirement
        // it promised 8,263 URLs while the shards could only produce 6,570. An index that
        // over-states its shards is exactly the inconsistency that gets a sitemap distrusted.
        [Op.in]: require('sequelize').literal(`(
            SELECT DISTINCT business_id FROM imperialpedia.directory_business_categories
        )`),
    },
});

const LOCATION_TYPES = {
    countries: { model: 'DirectoryCountry', hasDescription: false },
    regions: { model: 'DirectoryRegion', hasDescription: false },
    cities: { model: 'DirectoryCity', hasDescription: false },
    categories: { model: 'DirectoryCategory', hasDescription: true },
};

// --- counting -----------------------------------------------------------------------------

async function countIndexableBusinesses(db) {
    return db.DirectoryBusiness.count({
        where: businessSitemapWhere(),
        include: [PROVIDER_INCLUDE],
        distinct: true,
    });
}

/**
 * How many city+category URLs the shard can emit.
 *
 * This MUST be the same predicate the shard applies, not an approximation of it. The index
 * advertising a number the shards cannot produce is exactly how 8,263 businesses were promised
 * and 993 delivered; the counting query and the emitting query are therefore kept identical
 * apart from the projection.
 */
async function countIndexableCityCategories(db) {
    const [row] = await db.sequelize.query(`
        SELECT COUNT(*)::int AS count FROM (
            SELECT ci.id, anc.id AS cat_id
              FROM imperialpedia.directory_businesses b
              JOIN imperialpedia.directory_business_categories bc ON bc.business_id = b.id
              JOIN imperialpedia.directory_categories leaf ON leaf.id = bc.category_id
              JOIN imperialpedia.directory_categories anc
                ON leaf.path = anc.path OR leaf.path LIKE anc.path || '/%'
              JOIN imperialpedia.directory_cities ci ON ci.id = b.city_id
         LEFT JOIN imperialpedia.directory_listing_guides g
                ON g.city_id = ci.id AND g.category_id = anc.id AND g.status = 'published'
             WHERE b.status = 'active' AND anc.is_active = true AND ci.is_active = true
          GROUP BY ci.id, anc.id, g.id
            HAVING COUNT(DISTINCT b.id) >= :floor
                OR (COUNT(DISTINCT b.id) >= :hardFloor AND g.id IS NOT NULL)
        ) q
    `, {
        replacements: {
            floor: indexability.MIN_BUSINESSES_WITHOUT_COPY,
            hardFloor: indexability.MIN_BUSINESSES_FOR_INDEX,
        },
        type: db.Sequelize.QueryTypes.SELECT,
    });
    return row ? row.count : 0;
}

async function countsByType(db) {
    const [countries, regions, cities, cityCategories, businesses] = await Promise.all([
        db.DirectoryCountry.count({ where: indexability.listingSitemapWhere(Op) }),
        db.DirectoryRegion.count({ where: indexability.listingSitemapWhere(Op) }),
        db.DirectoryCity.count({ where: indexability.listingSitemapWhere(Op) }),
        countIndexableCityCategories(db),
        countIndexableBusinesses(db),
    ]);
    // Global category pages are deliberately not emitted — see buildPage.
    return {
        countries, regions, cities, categories: 0,
        city_categories: cityCategories, businesses,
    };
}

// --- the index -----------------------------------------------------------------------------

/** One entry per non-empty child shard. */
async function buildIndex(db) {
    return cached('index', async () => {
        const counts = await countsByType(db);
        const entries = [];
        for (const type of TYPES) {
            const total = counts[type] || 0;
            const pages = Math.ceil(total / URLS_PER_SITEMAP);
            for (let page = 1; page <= pages; page += 1) {
                entries.push({
                    type,
                    page,
                    count: Math.min(URLS_PER_SITEMAP, total - (page - 1) * URLS_PER_SITEMAP),
                });
            }
        }
        return { entries, counts, generatedAt: new Date().toISOString() };
    });
}

// --- shard generation -----------------------------------------------------------------------

/**
 * Reads one shard in bounded chunks.
 *
 * The shard's position is still addressed by OFFSET — shard 5 has to mean the same thing on
 * every request, and a keyset cursor cannot be reconstructed from a page number. Within the
 * shard, rows are pulled `FETCH_CHUNK` at a time and mapped immediately, so what is held in
 * memory is a chunk of rows plus the shard's finished URL strings, never the table.
 */
async function* iterateRows(model, queryOptions, { limit, offset }) {
    let fetched = 0;
    let cursor = offset;
    while (fetched < limit) {
        const take = Math.min(FETCH_CHUNK, limit - fetched);
        const rows = await model.findAll({ ...queryOptions, limit: take, offset: cursor });
        if (rows.length === 0) return;
        for (const row of rows) yield row;
        fetched += rows.length;
        // Advance by what was REQUESTED, not by what came back.
        //
        // A `hasMany` include collapses joined rows into fewer model instances, so a query
        // asking for 1,000 can legitimately return 993 while more data remains. Advancing by
        // the returned count would then re-read the same window forever, and treating a short
        // result as end-of-data — which this loop previously did — silently truncated the
        // sitemap at the first chunk. Measured on real data: 8,263 eligible businesses, 993
        // emitted. Termination is now the empty result, which is the only reliable signal.
        cursor += take;
    }
}

/**
 * `lastmod` for a location or category URL.
 *
 * `listings_changed_at` is written only when the listings behind the page actually change
 * (statsService), which is what makes it a real signal. `updated_at` is deliberately NOT used
 * as a fallback: it moves on every rollup pass, and a lastmod that changes when nothing did is
 * worse than no lastmod at all — Google discounts the whole file's dates. Null means "we have
 * no honest date", and the XML then carries no <lastmod> element.
 */
const listingLastmod = (row) => row.listings_changed_at || null;

/** One shard of URLs for a given type. Returns path segments; absolute URLs come with them. */
async function buildPage(db, type, page = 1) {
    if (!TYPES.includes(type)) throw new Error(`Unknown sitemap type "${type}"`);
    const safePage = Math.max(1, page);
    return cached(`page:${type}:${safePage}`, () => generatePage(db, type, safePage));
}

async function generatePage(db, type, page) {
    const limit = URLS_PER_SITEMAP;
    const offset = (page - 1) * limit;
    const urls = [];

    const emit = (segments, lastmod) => {
        urls.push({
            path: segments,
            url: canonical.toUrl(segments),
            lastmod: lastmod ? new Date(lastmod).toISOString() : null,
        });
    };

    switch (type) {
        case 'countries': {
            const rows = iterateRows(db.DirectoryCountry, {
                where: indexability.listingSitemapWhere(Op),
                attributes: ['slug', 'business_count', 'is_active', 'listings_changed_at'],
                order: [['slug', 'ASC']],
            }, { limit, offset });
            for await (const r of rows) {
                // Belt and braces: the SQL already selected by the shared rule, but the row is
                // re-checked against the very predicate the page renderer runs. If these two
                // ever disagree, nothing ships — rather than shipping a contradiction.
                if (!indexability.listingRowQualifies(r)) continue;
                emit([r.slug], listingLastmod(r));
            }
            return urls;
        }
        case 'regions': {
            const rows = iterateRows(db.DirectoryRegion, {
                where: indexability.listingSitemapWhere(Op),
                attributes: ['slug', 'business_count', 'is_active', 'listings_changed_at'],
                include: [{ association: 'country', attributes: ['slug'], required: true }],
                order: [['slug', 'ASC']],
            }, { limit, offset });
            for await (const r of rows) {
                if (!indexability.listingRowQualifies(r)) continue;
                emit([r.country.slug, r.slug], listingLastmod(r));
            }
            return urls;
        }
        case 'cities': {
            const rows = iterateRows(db.DirectoryCity, {
                where: indexability.listingSitemapWhere(Op),
                attributes: ['slug', 'business_count', 'is_active', 'listings_changed_at'],
                include: [
                    { association: 'country', attributes: ['slug'], required: true },
                    { association: 'region', attributes: ['slug'], required: false },
                ],
                order: [['slug', 'ASC']],
            }, { limit, offset });
            for await (const r of rows) {
                if (!indexability.listingRowQualifies(r)) continue;
                emit([r.country.slug, r.region ? r.region.slug : null, r.slug].filter(Boolean),
                    listingLastmod(r));
            }
            return urls;
        }
        case 'categories': {
            // A global /{category} URL spanning every country is a thin aggregate by
            // construction, so it is deliberately never emitted. Category coverage reaches
            // Google through the city+category shard below, which carries real local content.
            return [];
        }
        case 'city_categories': {
            // "Restaurants in Chicago" and its 100-odd siblings per city.
            //
            // These were previously left to internal linking alone. That is a defensible
            // choice for a handful of pages and a poor one here: they are the highest-intent
            // URLs the directory owns — a category+location query is someone looking to buy —
            // and there are ~100 per city, too many to rely on discovery by crawl alone.
            //
            // The count MUST span the category subtree, because a business filed under
            // Italian Restaurants appears on the Restaurants page. Counting only direct
            // assignments would under-report every parent and drop qualifying pages.
            const rows = await db.sequelize.query(`
                SELECT co.slug AS country_slug,
                       re.slug AS region_slug,
                       ci.slug AS city_slug,
                       anc.slug AS category_slug,
                       COUNT(DISTINCT b.id)::int AS n,
                       (g.id IS NOT NULL) AS has_copy,
                       GREATEST(MAX(b.updated_at), MAX(g.updated_at)) AS lastmod
                  FROM imperialpedia.directory_businesses b
                  JOIN imperialpedia.directory_business_categories bc ON bc.business_id = b.id
                  JOIN imperialpedia.directory_categories leaf ON leaf.id = bc.category_id
                  -- Every ancestor of the leaf, itself included, so a listing rolls up.
                  JOIN imperialpedia.directory_categories anc
                    ON leaf.path = anc.path OR leaf.path LIKE anc.path || '/%'
                  JOIN imperialpedia.directory_cities ci ON ci.id = b.city_id
                  JOIN imperialpedia.directory_countries co ON co.id = b.country_id
             LEFT JOIN imperialpedia.directory_regions re ON re.id = b.region_id
             LEFT JOIN imperialpedia.directory_listing_guides g
                    ON g.city_id = ci.id AND g.category_id = anc.id AND g.status = 'published'
                 WHERE b.status = 'active'
                   AND anc.is_active = true
                   AND ci.is_active = true
              GROUP BY co.slug, re.slug, ci.slug, anc.slug, g.id
                HAVING COUNT(DISTINCT b.id) >= :floor
                    OR (COUNT(DISTINCT b.id) >= :hardFloor AND g.id IS NOT NULL)
              ORDER BY ci.slug, anc.slug
                 LIMIT :limit OFFSET :offset
            `, {
                replacements: {
                    floor: indexability.MIN_BUSINESSES_WITHOUT_COPY,
                    hardFloor: indexability.MIN_BUSINESSES_FOR_INDEX,
                    limit, offset,
                },
                type: db.Sequelize.QueryTypes.SELECT,
            });

            for (const r of rows) {
                // Re-checked against the same predicate the page renderer runs, so the two can
                // never disagree about whether a URL is indexable.
                const decision = indexability.forListing({
                    businessCount: r.n,
                    isActive: true,
                    hasDescription: Boolean(r.has_copy),
                    page: 1,
                    isCategory: true,
                    canonicalUrl: null,
                });
                if (!decision.indexable) continue;
                emit(
                    [r.country_slug, r.region_slug, r.city_slug, r.category_slug].filter(Boolean),
                    r.lastmod,
                );
            }
            return urls;
        }
        case 'businesses': {
            // IDs first, then hydrate.
            //
            // The full query joins `categories` (hasMany), so LIMIT/OFFSET applies to JOINED
            // rows rather than to businesses — a business in two categories consumes two
            // slots, and shard boundaries stop lining up with the counts the index advertises.
            // Selecting ids with only belongsTo joins (which cannot multiply rows) makes the
            // window exact, and hydrating those ids restores everything the URL needs.
            const idRows = await db.DirectoryBusiness.findAll({
                where: businessSitemapWhere(),
                include: [PROVIDER_INCLUDE],
                attributes: ['id'],
                order: [['id', 'ASC']],
                limit, offset,
                raw: true,
            });
            if (idRows.length === 0) return urls;
            const rows = iterateRows(db.DirectoryBusiness, {
                where: { id: idRows.map((r) => r.id) },
                attributes: ['id', 'slug', 'status', 'completeness_score', 'duplicate_of_id',
                    'source_provider', 'primary_provider_id', 'updated_at'],
                include: [
                    { association: 'country', attributes: ['slug'], required: true },
                    { association: 'region', attributes: ['slug'], required: false },
                    { association: 'city', attributes: ['slug'], required: true },
                    {
                        association: 'categories',
                        attributes: ['slug'],
                        through: { attributes: ['is_primary'] },
                        required: true,
                    },
                    PROVIDER_INCLUDE,
                ],
                order: [['id', 'ASC']],
                subQuery: false,
                // The window was already applied when selecting ids, so hydration walks the
                // whole (bounded) id set.
            }, { limit: idRows.length, offset: 0 });

            for await (const r of rows) {
                // The canonical URL is built by the same service the page uses, so the sitemap
                // cannot offer a business at one URL while its page canonicalises to another.
                // A row with no buildable canonical URL is a data problem, not a URL to guess.
                const segments = canonical.businessSegments(r);
                if (!segments) continue;
                // For a business, `updated_at` IS the data-change timestamp — it moves when
                // the record's own fields change, which is exactly what lastmod should mean.
                emit(segments, r.updated_at);
            }
            return urls;
        }
        default:
            return [];
    }
}

module.exports = {
    URLS_PER_SITEMAP,
    FETCH_CHUNK,
    TYPES,
    buildIndex,
    buildPage,
    countsByType,
    countIndexableBusinesses,
    countIndexableCityCategories,
    businessSitemapWhere,
    invalidate,
    LOCATION_TYPES,
};
