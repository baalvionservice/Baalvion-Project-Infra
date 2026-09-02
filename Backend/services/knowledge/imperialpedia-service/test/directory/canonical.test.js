'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const canonical = require('../../service/directory/canonicalService');
const idx = require('../../service/directory/indexabilityService');

// Canonical URLs and the query-parameter policy are the two rules that decide how large the
// directory's crawlable URL space is allowed to get. Both are asserted here rather than left
// to a reviewer's memory, because both fail silently: a broken canonical does not throw, it
// just quietly publishes the same page at five URLs.

// --- canonical URL construction -----------------------------------------------------------

test('a location canonical is the slug chain, with no trailing slash', () => {
    const url = canonical.listingUrl({
        country: { slug: 'united-states' },
        region: { slug: 'california' },
        city: { slug: 'san-francisco' },
    });
    assert.equal(url, 'https://directory.imperialpedia.com/directory/united-states/california/san-francisco');
    assert.ok(!url.endsWith('/'), 'a trailing slash would make /x and /x/ two URLs for one page');
});

test('missing levels collapse rather than leaving empty segments', () => {
    // A city-state has no region. The URL must not contain "//".
    const url = canonical.listingUrl({ country: { slug: 'singapore' }, city: { slug: 'singapore' } });
    assert.equal(url, 'https://directory.imperialpedia.com/directory/singapore/singapore');
    assert.ok(!url.includes('//directory//'));
});

test('the canonical business URL uses the PRIMARY category, not whichever was requested', () => {
    const business = {
        slug: 'example-business',
        country: { slug: 'united-states' },
        region: { slug: 'california' },
        city: { slug: 'san-francisco' },
        categories: [
            { slug: 'cafes' },
            { slug: 'restaurants', directory_business_categories: { is_primary: true } },
        ],
    };
    assert.equal(
        canonical.businessUrl(business),
        'https://directory.imperialpedia.com/directory/united-states/california/san-francisco/restaurants/example-business',
    );
});

test('with no primary flag the choice is deterministic, never order-dependent', () => {
    const base = { slug: 'b', country: { slug: 'c' }, city: { slug: 'ci' } };
    const one = canonical.businessUrl({ ...base, categories: [{ slug: 'zoos' }, { slug: 'bakeries' }] });
    const two = canonical.businessUrl({ ...base, categories: [{ slug: 'bakeries' }, { slug: 'zoos' }] });
    assert.equal(one, two, 'two requests must never disagree about which URL is canonical');
    assert.ok(one.endsWith('/bakeries/b'));
});

test('a business with no category or no city has NO canonical URL', () => {
    // Returning null is the point: there is no URL to guess, so it must not be linked,
    // rendered at an invented path, or emitted to a sitemap.
    assert.equal(canonical.businessUrl({ slug: 'b', country: { slug: 'c' }, city: { slug: 'ci' }, categories: [] }), null);
    assert.equal(canonical.businessUrl({ slug: 'b', country: { slug: 'c' }, categories: [{ slug: 'x' }] }), null);
    assert.equal(canonical.businessUrl(null), null);
});

test('a request under a non-primary category is not canonical', () => {
    const canonicalSegments = ['us', 'ca', 'sf', 'restaurants', 'joes'];
    assert.equal(canonical.matchesCanonical(['us', 'ca', 'sf', 'restaurants', 'joes'], canonicalSegments), true);
    // Same business, reached through another of its categories: a duplicate that must 301.
    assert.equal(canonical.matchesCanonical(['us', 'ca', 'sf', 'cafes', 'joes'], canonicalSegments), false);
    // Case variants are the same page, not a different one.
    assert.equal(canonical.matchesCanonical(['US', 'CA', 'sf', 'restaurants', 'joes'], canonicalSegments), true);
});

// --- query-parameter policy -----------------------------------------------------------------

test('page is the only canonical query parameter', () => {
    assert.equal(canonical.classifyQuery({}).canonical, true);
    assert.equal(canonical.classifyQuery({ page: '2' }).canonical, true);
    assert.equal(canonical.classifyQuery({ page: '2' }).page, 2);
});

test('filter and sort combinations never become indexable URLs', () => {
    for (const query of [
        { sort: 'rating' }, { sort: 'price' }, { distance: '10' }, { open_now: 'true' },
        { category: 'x' }, { filter: 'y' }, { sort: 'rating', distance: '10', open_now: 'true' },
    ]) {
        const policy = canonical.classifyQuery(query);
        assert.equal(policy.canonical, false, `${JSON.stringify(query)} must not be canonical`);
        const decision = idx.forListing({ businessCount: 5000, hasDescription: true, query: policy });
        assert.equal(decision.indexable, false);
        assert.equal(decision.reason, idx.REASONS.NON_CANONICAL_QUERY);
        assert.equal(decision.robots, 'noindex, follow');
    }
});

test('tracking parameters are reported separately from real filters', () => {
    const policy = canonical.classifyQuery({ utm_source: 'newsletter', gclid: 'abc', sort: 'rating' });
    assert.deepEqual(policy.trackingParams.sort(), ['gclid', 'utm_source']);
    assert.deepEqual(policy.filterParams, ['sort']);
    assert.equal(policy.canonical, false);
});

test('a filtered view of a great page is still noindex', () => {
    // The quality of the underlying page is irrelevant — the filtered URL is a view of it.
    const policy = canonical.classifyQuery({ sort: 'rating' });
    assert.equal(idx.forListing({ businessCount: 100000, hasDescription: true, query: policy }).indexable, false);
});

test('the canonical query suffix keeps page 1 as the bare URL', () => {
    assert.equal(canonical.canonicalQuery(1), '');
    assert.equal(canonical.canonicalQuery(2), '?page=2');
});

// --- decision shape -----------------------------------------------------------------------

test('every decision carries a machine-readable reason and a canonical URL', () => {
    const business = {
        status: 'active', completeness_score: 90, slug: 'joes',
        country: { slug: 'us' }, region: { slug: 'ca' }, city: { slug: 'sf' },
        categories: [{ slug: 'restaurants', directory_business_categories: { is_primary: true } }],
    };
    const decision = idx.forBusiness(business);
    assert.equal(decision.indexable, true);
    assert.equal(decision.reason, idx.REASONS.QUALIFIED_BUSINESS);
    assert.equal(decision.canonicalUrl, 'https://directory.imperialpedia.com/directory/us/ca/sf/restaurants/joes');
    assert.equal(decision.robots, 'index, follow');
});

test('a noindex page still gets a correct canonical URL', () => {
    // Non-indexable is not "no page": the page still needs to point at the right URL.
    const business = {
        status: 'active', completeness_score: 5, slug: 'joes',
        country: { slug: 'us' }, region: { slug: 'ca' }, city: { slug: 'sf' },
        categories: [{ slug: 'restaurants', directory_business_categories: { is_primary: true } }],
    };
    const decision = idx.forBusiness(business);
    assert.equal(decision.indexable, false);
    assert.equal(decision.reason, idx.REASONS.THIN_CONTENT);
    assert.ok(decision.canonicalUrl.endsWith('/restaurants/joes'));
});

test('licence states are distinguishable from each other and from quality', () => {
    const business = {
        status: 'active', completeness_score: 90, slug: 'joes',
        country: { slug: 'us' }, city: { slug: 'sf' },
        categories: [{ slug: 'restaurants' }],
    };
    const unlicensed = idx.forBusiness(business, { canDisplay: false, canPublicServe: false, canIndex: false });
    assert.equal(unlicensed.reason, idx.REASONS.UNLICENSED);
    // No page exists at all, so there is nothing to canonicalise to.
    assert.equal(unlicensed.canonicalUrl, null);

    const notServable = idx.forBusiness(business, { canDisplay: true, canPublicServe: false, canIndex: false });
    assert.equal(notServable.reason, idx.REASONS.NOT_PUBLICLY_SERVABLE);

    // canIndex must never be able to override canPublicServe: a page nobody may serve is
    // not made indexable by an indexing permission.
    const contradictory = idx.forBusiness(business, { canDisplay: true, canPublicServe: false, canIndex: true });
    assert.equal(contradictory.indexable, false);
    assert.equal(contradictory.reason, idx.REASONS.NOT_PUBLICLY_SERVABLE);

    const servableNotIndexable = idx.forBusiness(business, { canDisplay: true, canPublicServe: true, canIndex: false });
    assert.equal(servableNotIndexable.reason, idx.REASONS.NOINDEX);
    // A real, publicly served page — so it keeps its canonical URL, it is just not indexed.
    assert.ok(servableNotIndexable.canonicalUrl.endsWith('/restaurants/joes'));
});

test('a duplicate under review is not independently indexable', () => {
    const business = {
        status: 'active', completeness_score: 90, slug: 'joes',
        country: { slug: 'us' }, city: { slug: 'sf' }, categories: [{ slug: 'restaurants' }],
    };
    const decision = idx.forBusiness(business, undefined, { pendingDuplicate: true });
    assert.equal(decision.indexable, false);
    assert.equal(decision.reason, idx.REASONS.DUPLICATE_UNDER_REVIEW);
});

test('the SQL rule and the JavaScript rule select the same rows', () => {
    // These two must never drift: one drives the sitemap query, the other re-checks the rows
    // it returns. A disagreement is how a noindex page ends up in the sitemap.
    const Op = require('sequelize').Op;
    const where = idx.listingSitemapWhere(Op, { hasDescriptionColumn: true });
    assert.equal(where.is_active, true);
    const branches = where[Op.or];
    assert.equal(branches[0].business_count[Op.gte], idx.MIN_BUSINESSES_WITHOUT_COPY);
    assert.equal(branches[1].business_count[Op.gte], idx.MIN_BUSINESSES_FOR_INDEX);

    // Same thresholds, applied to rows.
    assert.equal(idx.listingRowQualifies({ business_count: idx.MIN_BUSINESSES_WITHOUT_COPY }), true);
    assert.equal(idx.listingRowQualifies({ business_count: idx.MIN_BUSINESSES_WITHOUT_COPY - 1 }), false);
    assert.equal(idx.listingRowQualifies({ business_count: idx.MIN_BUSINESSES_FOR_INDEX, description: 'Real copy.' }), true);
    assert.equal(idx.listingRowQualifies({ business_count: idx.MIN_BUSINESSES_FOR_INDEX - 1, description: 'Real copy.' }), false);
    assert.equal(idx.listingRowQualifies({ business_count: 999, is_active: false }), false);
});

test('search results are never indexable and canonicalise to the hub', () => {
    const decision = idx.forSearch();
    assert.equal(decision.indexable, false);
    assert.equal(decision.reason, idx.REASONS.SEARCH_RESULTS);
    assert.equal(decision.canonicalUrl, 'https://directory.imperialpedia.com/directory');
});
