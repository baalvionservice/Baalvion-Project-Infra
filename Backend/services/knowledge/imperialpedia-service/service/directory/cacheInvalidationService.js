'use strict';

const canonical = require('./canonicalService');
const sitemapService = require('./sitemapService');
const config = require('../../config/directoryConfig');

// Targeted cache invalidation for the directory.
//
// The rule that shapes this module: ONE BUSINESS CHANGING MUST NOT FLUSH THE DIRECTORY.
// With millions of cached pages, a blanket purge on every edit means the cache is empty
// whenever it matters — every listing edit would send full traffic to the database.
//
// So a change is translated into the SPECIFIC surfaces that can actually display it:
//
//   business edited  ->  its own profile
//                        the city+category page listing it
//                        its city, region and country pages
//                        the sitemap shards, only when indexability could have changed
//
// A sibling business in another city shares none of those paths and is left alone.

/**
 * The public paths that can display this business.
 *
 * Derived from the SAME canonical service the page and the sitemap use, so an invalidation
 * can never miss a page because it reconstructed the URL differently.
 *
 * The category ancestors matter: a business in "Indian Restaurants" also appears on the
 * "Restaurants" page, because listing queries include the whole subtree. Invalidating only
 * the exact category would leave the parent page stale.
 */
function affectedPaths(business, { categoryAncestors = [] } = {}) {
    const paths = new Set();
    if (!business || !business.country) return [];

    const country = business.country.slug;
    const region = business.region ? business.region.slug : null;
    const city = business.city ? business.city.slug : null;

    // The profile itself.
    const businessSegments = canonical.businessSegments(business);
    if (businessSegments) paths.add(canonical.toPath(businessSegments));

    // Location pages, each level up the tree.
    paths.add(canonical.toPath([country]));
    if (region) paths.add(canonical.toPath([country, region]));
    if (city) paths.add(canonical.toPath([country, region, city].filter(Boolean)));

    // Location + category pages, for every category the business is in AND every ancestor of
    // those categories, since a subtree query surfaces it on the parent's page too.
    const categorySlugs = new Set([
        ...(business.categories || []).map((c) => c.slug),
        ...categoryAncestors.map((c) => c.slug),
    ]);
    for (const categorySlug of categorySlugs) {
        if (city) paths.add(canonical.toPath([country, region, city, categorySlug].filter(Boolean)));
    }

    return [...paths];
}

/** Category ancestors, read from the maintained `path` column — no recursive query. */
async function ancestorsForCategories(db, categories = []) {
    const slugs = new Set();
    for (const category of categories) {
        for (const segment of String(category.path || '').split('/').filter(Boolean)) {
            if (segment !== category.slug) slugs.add(segment);
        }
    }
    if (slugs.size === 0) return [];
    return db.DirectoryCategory.findAll({
        where: { slug: [...slugs] },
        attributes: ['id', 'slug', 'name'],
    });
}

/**
 * Notifies the frontend to revalidate specific paths.
 *
 * Reuses the EXISTING /api/revalidate webhook the article platform already uses, rather than
 * inventing a second invalidation channel — one authenticated endpoint, one secret, one thing
 * to get right. Best-effort by design: a cache that stays warm a little too long is a stale
 * page, but a failed purge that breaks a business edit is a broken product.
 */
async function notifyFrontend(paths, { fetchImpl = globalThis.fetch, logger = console } = {}) {
    const endpoint = process.env.DIRECTORY_REVALIDATE_URL;
    const secret = process.env.REVALIDATE_SECRET;
    if (!endpoint || !secret) {
        // Not configured is a normal state in development and in tests; it is not an error.
        return { sent: false, reason: 'not_configured', paths };
    }
    try {
        const response = await fetchImpl(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-revalidate-secret': secret },
            body: JSON.stringify({
                paths,
                // Absolute URLs let the frontend optionally ping IndexNow for the same set.
                urls: paths.map((p) => `${config.siteUrl}${p}`),
                scope: 'directory',
            }),
        });
        return { sent: response.ok, status: response.status, paths };
    } catch (err) {
        logger.warn?.(`[directory] cache invalidation failed: ${err.message}`);
        return { sent: false, reason: err.message, paths };
    }
}

/**
 * Invalidates every surface affected by one business.
 *
 * `indexabilityChanged` gates the sitemap purge deliberately. Editing a description changes a
 * page but not whether it belongs in the sitemap; dropping the sitemap cache for that would
 * force a full regeneration for nothing. Status, licence, duplicate and completeness changes
 * DO move that line, and the caller says so.
 */
async function invalidateBusiness(db, businessOrId, {
    indexabilityChanged = false, notify = true, fetchImpl = globalThis.fetch, logger = console,
} = {}) {
    const business = typeof businessOrId === 'string'
        ? await db.DirectoryBusiness.findByPk(businessOrId, {
            include: [
                { association: 'country', attributes: ['slug'] },
                { association: 'region', attributes: ['slug'] },
                { association: 'city', attributes: ['slug'] },
                {
                    association: 'categories', attributes: ['id', 'slug', 'path'],
                    through: { attributes: ['is_primary'] },
                },
            ],
        })
        : businessOrId;

    if (!business) return { paths: [], sitemapInvalidated: false };

    const ancestors = await ancestorsForCategories(db, business.categories || []);
    const paths = affectedPaths(business, { categoryAncestors: ancestors });

    let sitemapInvalidated = false;
    if (indexabilityChanged) {
        // Shard-level, not URL-level: sitemaps are generated in shards, so the unit of
        // invalidation is the cached shard set, not one entry.
        sitemapService.invalidate();
        sitemapInvalidated = true;
        paths.push(`${config.basePath}/sitemap.xml`);
    }

    const result = notify ? await notifyFrontend(paths, { fetchImpl, logger }) : { sent: false, reason: 'notify_disabled' };
    return { paths, sitemapInvalidated, notification: result };
}

module.exports = { affectedPaths, ancestorsForCategories, notifyFrontend, invalidateBusiness };
