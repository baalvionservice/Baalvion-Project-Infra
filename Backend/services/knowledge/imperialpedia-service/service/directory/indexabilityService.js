'use strict';

const config = require('../../config/directoryConfig');
const canonical = require('./canonicalService');

// The single place that decides whether a directory URL may be indexed.
//
// It exists because the failure mode of a large directory is not "too few pages", it is
// mass-generated thin pages dragging down search quality — and on a property that also earns
// through AdSense, that risk is monetary, not cosmetic.
//
// Every consumer reads this one decision:
//
//                       indexabilityService
//                                |
//              +-----------------+-----------------+
//              |                 |                 |
//        HTML meta robots     sitemap          API / frontend
//
// The page renderer, the sitemap generator and the frontend all receive the SAME object, so
// a URL can never be noindex on the page and present in the sitemap — the contradictory
// signal that gets directories demoted. There is no second, frontend-only indexing rule
// anywhere in the system, and adding one would be a bug.
//
// Pages start non-indexable and must earn indexability. Final indexability depends on ALL of:
// provider licence, public-serving permission, business status, duplicate state, data
// completeness, category presence, query-string shape and directory volume thresholds.

// --- reason vocabulary -----------------------------------------------------------------
// Machine-readable codes, not prose. Callers log, aggregate and test against these, and an
// operator asking "why is this page not indexed?" gets an answer that groups.
const REASONS = {
    QUALIFIED_BUSINESS: 'QUALIFIED_BUSINESS',
    QUALIFIED_LOCATION: 'QUALIFIED_LOCATION',
    QUALIFIED_CATEGORY: 'QUALIFIED_CATEGORY',
    QUALIFIED_HUB: 'QUALIFIED_HUB',
    THIN_CONTENT: 'THIN_CONTENT',
    NO_BUSINESSES: 'NO_BUSINESSES',
    DUPLICATE: 'DUPLICATE',
    DUPLICATE_UNDER_REVIEW: 'DUPLICATE_UNDER_REVIEW',
    UNLICENSED: 'UNLICENSED',
    NOT_PUBLICLY_SERVABLE: 'NOT_PUBLICLY_SERVABLE',
    INACTIVE: 'INACTIVE',
    NOINDEX: 'NOINDEX',
    PAGINATED: 'PAGINATED',
    NON_CANONICAL_QUERY: 'NON_CANONICAL_QUERY',
    SEARCH_RESULTS: 'SEARCH_RESULTS',
    NO_CANONICAL_URL: 'NO_CANONICAL_URL',
    MISSING: 'MISSING',
    OTHER: 'OTHER',
};

// --- thresholds ------------------------------------------------------------------------
// Configurable because "enough to be worth a page" is an editorial judgement, not a constant.
// Deliberately small: a town with a handful of real businesses still has a useful page, and
// demanding some large round number would suppress genuine content.

/** A listing page needs at least this many businesses to be worth a click at all. */
const MIN_BUSINESSES_FOR_INDEX = config.minBusinessesForIndex;
/**
 * Above the floor but below this, the page must carry its own editorial copy to qualify.
 * A short list plus a unique description is a real page; a short list and nothing else is a
 * stub, and stubs are what multiply into millions across a location x category grid.
 */
const MIN_BUSINESSES_WITHOUT_COPY = config.minBusinessesWithoutCopy;
/** A profile with only a name carries no unique information worth indexing. */
const MIN_BUSINESS_COMPLETENESS = config.minBusinessCompleteness;

// `follow` even when noindex: link equity should still reach the businesses that DO qualify.
// A noindex,nofollow would strand them.
const ROBOTS_INDEX = 'index, follow';
const ROBOTS_NOINDEX = 'noindex, follow';

/**
 * Builds the decision every consumer receives.
 *
 * `canonicalUrl` travels WITH the decision rather than being computed separately, because a
 * page that is noindex still needs a correct canonical, and two code paths computing it
 * independently is how they drift apart.
 */
function decision(indexable, reason, canonicalUrl = null) {
    return {
        indexable: Boolean(indexable),
        reason,
        robots: indexable ? ROBOTS_INDEX : ROBOTS_NOINDEX,
        canonicalUrl,
    };
}

// --- listing pages ----------------------------------------------------------------------

/**
 * Country / region / city / locality pages and their category combinations.
 *
 * `hasDescription` is the page's own unique editorial copy — for a category listing that is
 * the category description; plain geography rows carry none today, which is why they are
 * held to the higher volume bar instead. Both bars are configurable.
 */
function forListing({
    businessCount = 0,
    isActive = true,
    hasDescription = false,
    page = 1,
    canonicalUrl = null,
    isCategory = false,
    query = null,
} = {}) {
    if (!isActive) return decision(false, REASONS.INACTIVE, canonicalUrl);

    // Filter/sort/tracking views are a different presentation of a page, not a new page.
    // Checked before the quality rules so a filtered view of a great page is still noindex.
    if (query && !query.canonical) return decision(false, REASONS.NON_CANONICAL_QUERY, canonicalUrl);

    // Pages past the first are crawlable but not index-worthy on their own: they carry no
    // unique content beyond the first page's, and each self-canonicalises so Google sees a
    // coherent series rather than a canonical chain pointing everything at page 1.
    if (page > 1) return decision(false, REASONS.PAGINATED, canonicalUrl);

    if (businessCount <= 0) return decision(false, REASONS.NO_BUSINESSES, canonicalUrl);
    if (businessCount < MIN_BUSINESSES_FOR_INDEX) return decision(false, REASONS.THIN_CONTENT, canonicalUrl);
    if (businessCount < MIN_BUSINESSES_WITHOUT_COPY && !hasDescription) {
        // Borderline: few listings AND no editorial copy = nothing unique on the page.
        return decision(false, REASONS.THIN_CONTENT, canonicalUrl);
    }
    return decision(true, isCategory ? REASONS.QUALIFIED_CATEGORY : REASONS.QUALIFIED_LOCATION, canonicalUrl);
}

/**
 * The same listing rule, expressed as a predicate over a stored row.
 *
 * The sitemap generator cannot afford to build a full decision per row, but it absolutely
 * must not apply its own threshold — that is how a page ends up noindex while its URL sits
 * in the sitemap. Both call this, so there is one rule with two shapes.
 */
function listingRowQualifies({ business_count: count = 0, is_active: isActive = true, description = null } = {}) {
    return forListing({
        businessCount: Number(count) || 0,
        isActive: isActive !== false,
        hasDescription: Boolean(description),
    }).indexable;
}

/**
 * The minimum `business_count` a row needs before it is even worth evaluating — used to
 * push the cheap part of the rule down into SQL. Rows passing this still go through
 * `listingRowQualifies`; nothing is indexed on the SQL bound alone.
 */
function sitemapCountFloor({ hasDescription = false } = {}) {
    return hasDescription ? MIN_BUSINESSES_FOR_INDEX : MIN_BUSINESSES_WITHOUT_COPY;
}

/**
 * The listing rule expressed as a Sequelize `where`, so the sitemap's SQL selects EXACTLY the
 * rows `listingRowQualifies` would approve.
 *
 * This is the third shape of one rule, and the reason it lives here rather than in the sitemap
 * generator: a shard query with its own hand-written threshold is how a URL ends up in the
 * sitemap while its page renders noindex. `Op` is injected so this module stays free of a
 * sequelize import and remains loadable by pure unit tests.
 *
 * Tables without a `description` column simply cannot satisfy the with-copy branch, so they
 * are held to the volume bar alone.
 */
function listingSitemapWhere(Op, { hasDescriptionColumn = false } = {}) {
    if (!hasDescriptionColumn) {
        return { is_active: true, business_count: { [Op.gte]: MIN_BUSINESSES_WITHOUT_COPY } };
    }
    return {
        is_active: true,
        [Op.or]: [
            { business_count: { [Op.gte]: MIN_BUSINESSES_WITHOUT_COPY } },
            {
                business_count: { [Op.gte]: MIN_BUSINESSES_FOR_INDEX },
                description: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] },
            },
        ],
    };
}

// --- business pages ---------------------------------------------------------------------

/**
 * Business profile pages.
 *
 * Order matters and is not cosmetic. Licence is checked FIRST and unconditionally: no amount
 * of data quality can make a page indexable that we have no right to serve or index, and
 * `canIndex` must never be able to override `canPublicServe`.
 *
 * `provider` is the business's primary provider row (or an already-computed permissions
 * object). Passing `undefined` means "the caller did not load provider information" and skips
 * the licence check; passing `null` means "there is no provider", which grants nothing —
 * because "we do not know the licence" must never read as "anything goes".
 *
 * `pendingDuplicate` marks a record sitting in the duplicate review queue. A pair we are not
 * yet sure about must not quietly publish two competing pages for one real business while a
 * human decides; it stays served but out of the index until the identity question is settled.
 */
function forBusiness(business, provider = undefined, { pendingDuplicate = false, query = null } = {}) {
    if (!business) return decision(false, REASONS.MISSING, null);

    const canonicalUrl = canonical.businessUrl(business);

    if (provider !== undefined) {
        const perms = (provider && typeof provider.canIndex === 'boolean')
            ? provider
            : require('./providerRegistryService').permissions(provider);
        // Not displayable at all: there is no page, so there is nothing to canonicalise to.
        if (!perms.canDisplay) return decision(false, REASONS.UNLICENSED, null);
        if (!perms.canPublicServe) return decision(false, REASONS.NOT_PUBLICLY_SERVABLE, null);
        // Publicly servable but not indexable: a real page, deliberately kept out of search.
        if (!perms.canIndex) return decision(false, REASONS.NOINDEX, canonicalUrl);
    }

    if (business.status !== 'active') return decision(false, REASONS.INACTIVE, canonicalUrl);

    // A confirmed duplicate has no page of its own; it points at the record it duplicates.
    if (business.duplicate_of_id) return decision(false, REASONS.DUPLICATE, canonicalUrl);
    if (pendingDuplicate) return decision(false, REASONS.DUPLICATE_UNDER_REVIEW, canonicalUrl);

    if (query && !query.canonical) return decision(false, REASONS.NON_CANONICAL_QUERY, canonicalUrl);

    const score = Number(business.completeness_score || 0);
    if (score < MIN_BUSINESS_COMPLETENESS) return decision(false, REASONS.THIN_CONTENT, canonicalUrl);

    // A business URL is /{country}/{region}/{city}/{category}/{business}. Without a category
    // (or a city) there is no canonical URL to index, so the record is a data problem rather
    // than a page. Only judged when the caller actually loaded the associations — an unloaded
    // `categories` is "unknown", not "none".
    if (Array.isArray(business.categories) && business.categories.length === 0) {
        return decision(false, REASONS.NO_CANONICAL_URL, null);
    }
    if (business.country && business.city && !canonicalUrl) {
        return decision(false, REASONS.NO_CANONICAL_URL, null);
    }

    return decision(true, REASONS.QUALIFIED_BUSINESS, canonicalUrl);
}

// --- other page types ---------------------------------------------------------------------

/** The directory's own hub page. Indexable by definition — it explains what the thing is. */
function forHub(canonicalUrl = canonical.toUrl([])) {
    return decision(true, REASONS.QUALIFIED_HUB, canonicalUrl);
}

/**
 * Search results are never indexable. The result space is unbounded and every page of it
 * duplicates listing pages that already exist, so it canonicalises to the directory hub.
 */
function forSearch() {
    return decision(false, REASONS.SEARCH_RESULTS, canonical.toUrl([]));
}

/**
 * A combination page (location + category) is only *generated* when it actually resolves to
 * businesses. Callers use this to decide 404-vs-render, which is what stops the directory
 * from inventing a page for every location x category pair that happens to exist as two rows.
 */
function shouldRenderCombination({ businessCount = 0 } = {}) {
    return businessCount > 0;
}

/**
 * Only indexable URLs belong in a sitemap. Submitting noindex URLs wastes crawl budget and
 * sends Google a signal that contradicts the page itself.
 */
function belongsInSitemap(decisionResult) {
    return Boolean(decisionResult && decisionResult.indexable);
}

module.exports = {
    REASONS,
    MIN_BUSINESSES_FOR_INDEX,
    MIN_BUSINESSES_WITHOUT_COPY,
    MIN_BUSINESS_COMPLETENESS,
    forListing,
    forBusiness,
    forHub,
    forSearch,
    listingRowQualifies,
    listingSitemapWhere,
    sitemapCountFloor,
    shouldRenderCombination,
    belongsInSitemap,
};
