'use strict';

const config = require('../../config/directoryConfig');

// The single authority for directory URLs.
//
// Canonicalisation is a SERVER decision. The frontend must never derive a canonical from the
// URL the visitor happened to request, because the request URL is exactly what cannot be
// trusted: the same business is reachable under every category it belongs to, under any
// combination of tracking and filter parameters, and with or without a trailing slash. Each
// of those is a duplicate of one real page, and only the server knows which one is real.
//
// Everything here is pure: it takes already-loaded rows and returns strings. That keeps the
// same code usable from the page renderer, the sitemap generator and the tests without any
// of them needing a request object.

const { siteUrl, basePath } = config;

// Query parameters that may appear on a canonical URL. `page` is the only one: it identifies
// a genuinely different set of results. Everything else — sorting, filtering, distance,
// "open now", session and campaign parameters — produces the same information in a different
// order or subset, which is a duplicate, not a page.
const CANONICAL_QUERY_PARAMS = new Set(['page']);

// Parameters that are pure crawl waste: they never change what is on the page at all. Listed
// explicitly so the reason a URL was rejected can be reported accurately rather than lumped
// in with real filters.
const TRACKING_PARAMS = new Set([
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
    'gclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid', 'ttclid', 'twclid',
    'ref', 'referrer', 'source', 'mc_cid', 'mc_eid', '_ga', 'igshid', 'yclid',
]);

/** Normalises one URL segment. Slugs are generated lowercase; this defends the read path. */
function normalizeSegment(value) {
    return String(value == null ? '' : value).trim().toLowerCase();
}

/**
 * Joins segments into a directory path.
 *
 * No trailing slash, ever: `/directory/us` and `/directory/us/` would otherwise be two URLs
 * for one page. The root is the single exception — it is `basePath` itself, or `/` when the
 * directory is deployed at an origin root.
 */
function toPath(segments = []) {
    const path = segments
        .filter((s) => s !== null && s !== undefined && s !== '')
        .map(normalizeSegment)
        .join('/');
    if (!path) return basePath || '/';
    return `${basePath}/${path}`;
}

/** Absolute canonical URL. Always https-capable — the origin carries its own scheme. */
function toUrl(segments = []) {
    const path = toPath(segments);
    return path === '/' ? siteUrl : `${siteUrl}${path}`;
}

/**
 * The category segment a business's canonical URL uses.
 *
 * A business may sit in several categories, but it has exactly ONE page. The primary
 * category wins; failing that, the first association, deterministically ordered by slug so
 * two requests can never disagree about which URL is canonical.
 */
function primaryCategoryOf(business) {
    const categories = (business && business.categories) || [];
    if (categories.length === 0) return null;
    const flagged = categories.find((c) => {
        const through = c.directory_business_categories || c.DirectoryBusinessCategory;
        return through && through.is_primary;
    });
    if (flagged) return flagged;
    return [...categories].sort((a, b) => String(a.slug).localeCompare(String(b.slug)))[0];
}

/** Canonical segments for a location or location+category listing. */
function listingSegments({ country = null, region = null, city = null, category = null } = {}) {
    return [country && country.slug, region && region.slug, city && city.slug, category && category.slug]
        .filter(Boolean);
}

/**
 * Canonical segments for a business profile, or null when it has no canonical URL at all.
 *
 * Returning null is meaningful: a business with no city or no category cannot be addressed
 * under this URL grammar, so it must not be linked, rendered at a guessed URL, or emitted to
 * a sitemap. That is a data problem to fix, not a URL to invent.
 */
function businessSegments(business) {
    if (!business) return null;
    const category = primaryCategoryOf(business);
    if (!business.country || !business.city || !category || !business.slug) return null;
    return [
        business.country.slug,
        business.region ? business.region.slug : null,
        business.city.slug,
        category.slug,
        business.slug,
    ].filter(Boolean);
}

/** Convenience wrappers used by controllers and the sitemap. */
const listingPath = (parts) => toPath(listingSegments(parts));
const listingUrl = (parts) => toUrl(listingSegments(parts));
function businessPath(business) {
    const segments = businessSegments(business);
    return segments ? toPath(segments) : null;
}
function businessUrl(business) {
    const segments = businessSegments(business);
    return segments ? toUrl(segments) : null;
}

/**
 * Does the requested path already match the canonical one?
 *
 * Compared segment by segment rather than as strings so a case difference or an empty
 * segment is treated as the same page needing a redirect, not as a different page.
 */
function matchesCanonical(requestedSegments = [], canonicalSegments = []) {
    if (!canonicalSegments) return false;
    const a = requestedSegments.filter(Boolean).map(normalizeSegment);
    const b = canonicalSegments.filter(Boolean).map(normalizeSegment);
    return a.length === b.length && a.every((seg, i) => seg === b[i]);
}

/**
 * Classifies a request's query string against the canonical-parameter policy.
 *
 * This is what stops a directory's URL space exploding: with six optional filters, one city
 * page becomes tens of thousands of crawlable URLs that all say roughly the same thing. Any
 * parameter outside CANONICAL_QUERY_PARAMS makes the URL a *view* of a page rather than a
 * page, so it is noindex and canonicalises back to the clean URL.
 */
function classifyQuery(query = {}) {
    const keys = Object.keys(query || {});
    const tracking = keys.filter((k) => TRACKING_PARAMS.has(k.toLowerCase()));
    const filters = keys.filter((k) => !CANONICAL_QUERY_PARAMS.has(k) && !TRACKING_PARAMS.has(k.toLowerCase()));
    const page = Number.parseInt(query.page, 10);
    return {
        // `page` is canonical, so a plain ?page=2 stays a real (if non-indexed) page.
        canonical: tracking.length === 0 && filters.length === 0,
        trackingParams: tracking,
        filterParams: filters,
        page: Number.isFinite(page) && page > 1 ? page : 1,
    };
}

/**
 * Canonical query suffix. Only `page` survives, and only past page 1 — page 1 must be the
 * bare URL or the landing page and its own first page become two URLs for one thing.
 */
function canonicalQuery(page = 1) {
    return page > 1 ? `?page=${page}` : '';
}

module.exports = {
    siteUrl,
    basePath,
    CANONICAL_QUERY_PARAMS,
    TRACKING_PARAMS,
    normalizeSegment,
    toPath,
    toUrl,
    primaryCategoryOf,
    listingSegments,
    businessSegments,
    listingPath,
    listingUrl,
    businessPath,
    businessUrl,
    matchesCanonical,
    classifyQuery,
    canonicalQuery,
};
