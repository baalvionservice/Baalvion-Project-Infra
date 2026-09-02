'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

const { db, isDatabaseAvailable } = require('./helpers/testDb');
const indexability = require('../../service/directory/indexabilityService');
const canonical = require('../../service/directory/canonicalService');
const sitemapService = require('../../service/directory/sitemapService');
const statsService = require('../../service/directory/statsService');
const businessService = require('../../service/directory/businessService');
const providerRegistry = require('../../service/directory/providerRegistryService');

// End-to-end acceptance for the directory's SEO and crawl architecture.
//
// Everything below runs against a SYNTHETIC dataset created and destroyed by this suite. No
// real business data is imported, scraped or invented anywhere in it — the fixture exists to
// prove the rules behave, not to seed a directory.
//
// The suite asserts one property above all others: the page, the sitemap and the API payload
// all read the SAME indexability decision. Most of these assertions would still pass if the
// three drifted apart, so the cross-checks that compare them directly are the important ones.

const PREFIX = 'acc-seo';
const PROVIDERS = {
    licensed: `${PREFIX}-licensed`,     // full licence: display, public serve, index
    notServable: `${PREFIX}-noserve`,   // may be stored, may NOT be served publicly
    noIndex: `${PREFIX}-noindex`,       // may be served publicly, may NOT be indexed
};

let available = false;
let fixture = {};
let server = null;
let baseUrl = '';

/** Minimal app: the real routes, the real controller, the real error handler. */
function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/directory', require('../../routes/directoryRoutes'));
    app.use(require('../../middleware/errorMiddleware').notFoundHandler);
    app.use(require('../../middleware/errorMiddleware').errorHandler);
    return app;
}

async function get(path) {
    const response = await fetch(`${baseUrl}${path}`);
    const body = await response.json().catch(() => null);
    return { status: response.status, body: body && body.data, raw: body };
}

/** A complete, plausible synthetic listing. Rich enough to clear the completeness bar. */
function businessInput(name, { cityId, regionId, countryId, categoryId, provider, index }) {
    return {
        name,
        description: `${name} is a synthetic fixture record used to exercise the directory's indexability rules.`,
        short_description: `Synthetic fixture ${index}.`,
        address_line_1: `${index} Fixture Street`,
        postal_code: '00000',
        phone: `+1 555 000 ${String(1000 + index).slice(-4)}`,
        website: `https://fixture-${index}.example.com`,
        email: `contact@fixture-${index}.example.com`,
        latitude: 10 + index / 1000,
        longitude: 20 + index / 1000,
        country_id: countryId,
        region_id: regionId,
        city_id: cityId,
        category_ids: [categoryId],
        source_provider: provider,
        source_reference: `${PREFIX}-${index}`,
    };
}

async function destroyFixture() {
    const businesses = await db.DirectoryBusiness.findAll({
        where: { source_reference: { [require('sequelize').Op.like]: `${PREFIX}-%` } },
        attributes: ['id'], raw: true,
    });
    const ids = businesses.map((b) => b.id);
    if (ids.length) {
        await db.DirectoryDuplicateCandidate.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessCategory.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessSlugHistory.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessSource.destroy({ where: { business_id: ids } });
        await db.DirectoryBusiness.destroy({ where: { id: ids } });
    }
    await db.DirectoryCategory.destroy({ where: { slug: [`${PREFIX}-category-a`, `${PREFIX}-category-b`] } });
    const country = await db.DirectoryCountry.findOne({ where: { slug: `${PREFIX}-country-a` } });
    if (country) {
        await db.DirectoryCity.destroy({ where: { country_id: country.id } });
        await db.DirectoryRegion.destroy({ where: { country_id: country.id } });
        await db.DirectoryCountry.destroy({ where: { id: country.id } });
    }
    for (const key of Object.values(PROVIDERS)) {
        const row = await db.DirectoryProvider.findOne({ where: { provider_key: key } });
        if (row) {
            await db.DirectoryBusinessSource.destroy({ where: { provider_id: row.id } });
            await db.DirectoryProvider.destroy({ where: { id: row.id } });
        }
        providerRegistry.invalidate(key);
    }
    sitemapService.invalidate();
}

test('setup: build the synthetic acceptance dataset', async (t) => {
    available = await isDatabaseAvailable();
    if (!available) return t.skip('no local Postgres');
    await destroyFixture();

    // Licences are set explicitly, exactly as an admin would have to. Nothing defaults on.
    const licenceSets = {
        [PROVIDERS.licensed]: { can_display: true, can_public_serve: true, can_index: true },
        [PROVIDERS.notServable]: { can_display: true, can_public_serve: false, can_index: false },
        [PROVIDERS.noIndex]: { can_display: true, can_public_serve: true, can_index: false },
    };
    fixture.providers = {};
    for (const [key, licence] of Object.entries(licenceSets)) {
        fixture.providers[key] = await db.DirectoryProvider.create({
            provider_key: key, name: `Acceptance ${key}`, source_type: 'csv', adapter: 'csv',
            enabled: true, priority: 50, identity_field: 'external_id', update_strategy: 'incremental',
            can_import: true, can_store: true,
            license_name: 'Synthetic test fixture (not a real licence)', license_verified_at: new Date(),
            ...licence,
        });
        providerRegistry.invalidate(key);
    }

    fixture.country = await db.DirectoryCountry.create({
        name: 'Acceptance Country A', slug: `${PREFIX}-country-a`,
        iso2: 'QA', iso3: 'QAA', is_active: true,
    });
    fixture.region = await db.DirectoryRegion.create({
        country_id: fixture.country.id, name: 'Acceptance Region A',
        slug: `${PREFIX}-region-a`, is_active: true,
    });
    fixture.cityA = await db.DirectoryCity.create({
        country_id: fixture.country.id, region_id: fixture.region.id,
        name: 'Acceptance City A', slug: `${PREFIX}-city-a`, is_active: true,
    });
    // City B: exists, zero businesses. Must never be indexed or offered to Google.
    fixture.cityB = await db.DirectoryCity.create({
        country_id: fixture.country.id, region_id: fixture.region.id,
        name: 'Acceptance City B', slug: `${PREFIX}-city-b`, is_active: true,
    });
    fixture.categoryA = await db.DirectoryCategory.create({
        name: 'Acceptance Category A', slug: `${PREFIX}-category-a`,
        description: 'Synthetic category used to exercise the directory indexability rules.',
        path: `${PREFIX}-category-a`, depth: 0, is_active: true,
    });
    // Category B: exists, zero businesses.
    fixture.categoryB = await db.DirectoryCategory.create({
        name: 'Acceptance Category B', slug: `${PREFIX}-category-b`,
        description: 'Synthetic empty category.', path: `${PREFIX}-category-b`, depth: 0, is_active: true,
    });

    const place = {
        countryId: fixture.country.id, regionId: fixture.region.id,
        cityId: fixture.cityA.id, categoryId: fixture.categoryA.id,
    };

    // Business A plus enough siblings that City A clears the volume bar for a location page.
    // A city carries no editorial copy of its own, so it is held to the higher threshold.
    fixture.businesses = [];
    for (let i = 1; i <= indexability.MIN_BUSINESSES_WITHOUT_COPY; i += 1) {
        const business = await businessService.createBusiness(db, businessInput(
            i === 1 ? 'Acceptance Business A' : `Acceptance Filler ${i}`,
            { ...place, provider: PROVIDERS.licensed, index: i },
        ), { runDuplicateCheck: false });
        await business.update({ primary_provider_id: fixture.providers[PROVIDERS.licensed].id });
        await businessService.setStatus(db, business, 'active');
        fixture.businesses.push(business);
    }
    fixture.businessA = fixture.businesses[0];

    // Business B — its provider does not permit public serving at all.
    fixture.businessB = await businessService.createBusiness(db, businessInput('Acceptance Business B',
        { ...place, provider: PROVIDERS.notServable, index: 101 }), { runDuplicateCheck: false });
    await fixture.businessB.update({ primary_provider_id: fixture.providers[PROVIDERS.notServable].id });
    await businessService.setStatus(db, fixture.businessB, 'active');

    // Business C — publicly servable, but the licence forbids indexing.
    fixture.businessC = await businessService.createBusiness(db, businessInput('Acceptance Business C',
        { ...place, provider: PROVIDERS.noIndex, index: 102 }), { runDuplicateCheck: false });
    await fixture.businessC.update({ primary_provider_id: fixture.providers[PROVIDERS.noIndex].id });
    await businessService.setStatus(db, fixture.businessC, 'active');

    // Business D — a medium-confidence duplicate candidate, still under review. Not merged,
    // not deleted, not silently resolved: just held back from the index.
    fixture.businessD = await businessService.createBusiness(db, businessInput('Acceptance Business D',
        { ...place, provider: PROVIDERS.licensed, index: 103 }), { runDuplicateCheck: false });
    await fixture.businessD.update({ primary_provider_id: fixture.providers[PROVIDERS.licensed].id });
    await businessService.setStatus(db, fixture.businessD, 'active');
    await db.DirectoryDuplicateCandidate.create({
        business_id: fixture.businessD.id, candidate_id: fixture.businessA.id,
        confidence: 0.72, status: 'pending', signals: { synthetic: true },
    });

    // Rollups drive every location-level decision, so they are refreshed exactly as the
    // scheduled pass would refresh them.
    await statsService.recomputeAll(db);
    sitemapService.invalidate();

    const app = buildApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

// --- 1-5: business indexability ------------------------------------------------------------

test('1. a qualified business is indexable, with the right reason and canonical URL', async (t) => {
    if (!available) return t.skip('no database');
    const business = await db.DirectoryBusiness.findByPk(fixture.businessA.id, {
        include: [{ association: 'country' }, { association: 'region' }, { association: 'city' },
            { association: 'categories' }, { association: 'primaryProvider' }],
    });
    const decision = indexability.forBusiness(business, business.primaryProvider);
    assert.equal(decision.indexable, true);
    assert.equal(decision.reason, indexability.REASONS.QUALIFIED_BUSINESS);
    assert.equal(decision.canonicalUrl, canonical.businessUrl(business));
});

test('2. an unlicensed business is not indexable and has no public page at all', async (t) => {
    if (!available) return t.skip('no database');
    const business = await db.DirectoryBusiness.findByPk(fixture.businessB.id, {
        include: [{ association: 'country' }, { association: 'region' }, { association: 'city' },
            { association: 'categories' }, { association: 'primaryProvider' }],
    });
    const decision = indexability.forBusiness(business, business.primaryProvider);
    assert.equal(decision.indexable, false);
    assert.equal(decision.reason, indexability.REASONS.NOT_PUBLICLY_SERVABLE);

    // Not a noindex page — no page. Serving it at all would breach the licence.
    const segments = canonical.businessSegments(business);
    const response = await get(canonical.toPath(segments).replace('/directory', '/directory'));
    assert.equal(response.status, 404, 'content we may not serve publicly must 404, not render');
});

test('3. public but canIndex=false renders a real page that is noindex', async (t) => {
    if (!available) return t.skip('no database');
    const business = await db.DirectoryBusiness.findByPk(fixture.businessC.id, {
        include: [{ association: 'country' }, { association: 'region' }, { association: 'city' },
            { association: 'categories' }, { association: 'primaryProvider' }],
    });
    const decision = indexability.forBusiness(business, business.primaryProvider);
    assert.equal(decision.indexable, false);
    assert.equal(decision.reason, indexability.REASONS.NOINDEX);
    assert.ok(decision.canonicalUrl, 'a served page still needs a canonical URL');

    const response = await get(canonical.toPath(canonical.businessSegments(business)));
    assert.equal(response.status, 200, 'publicly servable content must still be served');
    assert.equal(response.body.seo.indexable, false);
    assert.equal(response.body.seo.robots, 'noindex, follow');
});

test('4. canIndex can never override canPublicServe', async (t) => {
    if (!available) return t.skip('no database');
    // Asserted against the real permission resolver, not a hand-built object.
    const perms = providerRegistry.permissions({
        can_display: true, can_public_serve: false, can_index: true,
    });
    assert.equal(perms.canIndex, false, 'an indexable page nobody may serve is incoherent');
});

test('5. a duplicate under review is not independently indexable', async (t) => {
    if (!available) return t.skip('no database');
    const response = await get(canonical.toPath([
        fixture.country.slug, fixture.region.slug, fixture.cityA.slug,
        fixture.categoryA.slug, fixture.businessD.slug,
    ]));
    assert.equal(response.status, 200, 'an uncertain record stays served — nothing is destroyed');
    assert.equal(response.body.seo.indexable, false);
    assert.equal(response.body.seo.reason, indexability.REASONS.DUPLICATE_UNDER_REVIEW);

    // And it must not be offered to Google while the identity question is open.
    const urls = await sitemapService.buildPage(db, 'businesses', 1);
    assert.ok(!urls.some((u) => u.path.at(-1) === fixture.businessD.slug),
        'a pending duplicate must not reach the sitemap');
});

// --- 6-10: location and category indexability ------------------------------------------------

test('6. an empty city is noindex and absent from the sitemap', async (t) => {
    if (!available) return t.skip('no database');
    const response = await get(canonical.toPath([fixture.country.slug, fixture.region.slug, fixture.cityB.slug]));
    assert.equal(response.status, 200, 'the city exists, so the URL is real');
    assert.equal(response.body.seo.indexable, false);
    assert.equal(response.body.seo.reason, indexability.REASONS.NO_BUSINESSES);

    const urls = await sitemapService.buildPage(db, 'cities', 1);
    assert.ok(!urls.some((u) => u.path.includes(fixture.cityB.slug)));
});

test('7. a populated city is indexable and IS in the sitemap', async (t) => {
    if (!available) return t.skip('no database');
    const path = canonical.toPath([fixture.country.slug, fixture.region.slug, fixture.cityA.slug]);
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.equal(response.body.seo.indexable, true);
    assert.equal(response.body.seo.reason, indexability.REASONS.QUALIFIED_LOCATION);

    const urls = await sitemapService.buildPage(db, 'cities', 1);
    assert.ok(urls.some((u) => u.path.includes(fixture.cityA.slug)),
        'a qualifying city must be offered to Google');
});

test('8. an empty category combination 404s rather than becoming a thin page', async (t) => {
    if (!available) return t.skip('no database');
    // City A exists and Category B exists — but their combination has nothing in it. The
    // page is not generated at all, which is what stops location x category exploding.
    const response = await get(canonical.toPath([
        fixture.country.slug, fixture.region.slug, fixture.cityA.slug, fixture.categoryB.slug,
    ]));
    assert.equal(response.status, 404);
});

test('9. a populated city+category combination is indexable', async (t) => {
    if (!available) return t.skip('no database');
    const response = await get(canonical.toPath([
        fixture.country.slug, fixture.region.slug, fixture.cityA.slug, fixture.categoryA.slug,
    ]));
    assert.equal(response.status, 200);
    assert.equal(response.body.seo.indexable, true);
    assert.equal(response.body.seo.reason, indexability.REASONS.QUALIFIED_CATEGORY);
});

test('10. an empty city + empty category combination is never rendered', async (t) => {
    if (!available) return t.skip('no database');
    const response = await get(canonical.toPath([
        fixture.country.slug, fixture.region.slug, fixture.cityB.slug, fixture.categoryB.slug,
    ]));
    assert.equal(response.status, 404);
});

// --- 11-12: the page and the sitemap must agree ------------------------------------------------

test('11. every URL in the business sitemap would render an indexable page', async (t) => {
    if (!available) return t.skip('no database');
    const urls = await sitemapService.buildPage(db, 'businesses', 1);
    const ours = urls.filter((u) => u.path[0] === fixture.country.slug);
    assert.ok(ours.length > 0, 'the fixture must actually produce sitemap entries');

    for (const entry of ours) {
        const business = await db.DirectoryBusiness.findOne({
            where: { slug: entry.path.at(-1) },
            include: [{ association: 'country' }, { association: 'region' }, { association: 'city' },
                { association: 'categories' }, { association: 'primaryProvider' }],
        });
        const pending = (await db.DirectoryDuplicateCandidate.count({
            where: { business_id: business.id, status: 'pending' },
        })) > 0;
        const decision = indexability.forBusiness(business, business.primaryProvider, { pendingDuplicate: pending });
        assert.equal(decision.indexable, true,
            `sitemap offers ${entry.path.join('/')} but the page would be ${decision.reason}`);
        // The sitemap's URL must be the page's canonical URL, not a variant of it.
        assert.equal(entry.url, decision.canonicalUrl);
    }
});

test('12. non-indexable businesses are absent from the sitemap', async (t) => {
    if (!available) return t.skip('no database');
    const urls = await sitemapService.buildPage(db, 'businesses', 1);
    const slugs = new Set(urls.map((u) => u.path.at(-1)));
    assert.ok(slugs.has(fixture.businessA.slug), 'the qualified business must be present');
    assert.ok(!slugs.has(fixture.businessB.slug), 'unlicensed must be absent');
    assert.ok(!slugs.has(fixture.businessC.slug), 'public-but-noindex must be absent');
    assert.ok(!slugs.has(fixture.businessD.slug), 'duplicate-under-review must be absent');
});

test('12b. every location URL in the sitemap would also render indexable', async (t) => {
    if (!available) return t.skip('no database');
    for (const type of ['countries', 'regions', 'cities']) {
        const urls = await sitemapService.buildPage(db, type, 1);
        for (const entry of urls.filter((u) => u.path[0] === fixture.country.slug)) {
            const response = await get(canonical.toPath(entry.path));
            assert.equal(response.status, 200);
            assert.equal(response.body.seo.indexable, true,
                `${type} sitemap offers ${entry.path.join('/')} but the page is ${response.body.seo.reason}`);
        }
    }
});

// --- 13-16: routing, canonical, query parameters, pagination -----------------------------------

test('13. nonexistent entities return 404, never a soft-404 with HTTP 200', async (t) => {
    if (!available) return t.skip('no database');
    const cases = [
        [`${PREFIX}-no-such-country`],
        [fixture.country.slug, `${PREFIX}-no-such-region`],
        [fixture.country.slug, fixture.region.slug, `${PREFIX}-no-such-city`],
        [fixture.country.slug, fixture.region.slug, fixture.cityA.slug, `${PREFIX}-no-such-category`],
        [fixture.country.slug, fixture.region.slug, fixture.cityA.slug, fixture.categoryA.slug, `${PREFIX}-no-such-business`],
    ];
    for (const segments of cases) {
        const response = await get(canonical.toPath(segments));
        assert.equal(response.status, 404, `${segments.join('/')} must 404`);
    }
});

test('13b. a real city under the wrong parent 404s rather than rendering', async (t) => {
    if (!available) return t.skip('no database');
    // The city exists — just not under this country. Rendering it would publish the same
    // listings at a second, incoherent URL.
    const other = await db.DirectoryCountry.findOne({
        where: { slug: { [require('sequelize').Op.ne]: fixture.country.slug } },
    });
    if (!other) return t.skip('no second country in the reference data');
    const response = await get(canonical.toPath([other.slug, fixture.region.slug, fixture.cityA.slug]));
    assert.equal(response.status, 404);
});

test('14. a business reached through a non-primary category redirects to its canonical URL', async (t) => {
    if (!available) return t.skip('no database');
    // Give Business A a second category: the router will resolve it under either, which
    // without canonicalisation would publish one profile at two URLs.
    const second = fixture.categoryB;
    await db.DirectoryBusinessCategory.findOrCreate({
        where: { business_id: fixture.businessA.id, category_id: second.id },
        defaults: { business_id: fixture.businessA.id, category_id: second.id, is_primary: false },
    });

    const variant = canonical.toPath([
        fixture.country.slug, fixture.region.slug, fixture.cityA.slug, second.slug, fixture.businessA.slug,
    ]);
    const response = await get(variant);
    assert.equal(response.status, 200);
    assert.ok(response.raw.meta.redirect, 'the variant URL must be a redirect, not a second page');
    assert.equal(response.body.redirect_path, canonical.toPath([
        fixture.country.slug, fixture.region.slug, fixture.cityA.slug,
        fixture.categoryA.slug, fixture.businessA.slug,
    ]));

    // The canonical URL itself renders normally.
    const canonicalResponse = await get(response.body.redirect_path);
    assert.equal(canonicalResponse.status, 200);
    assert.ok(!canonicalResponse.raw.meta.redirect);
    assert.equal(canonicalResponse.body.seo.canonicalUrl, canonical.toUrl([
        fixture.country.slug, fixture.region.slug, fixture.cityA.slug,
        fixture.categoryA.slug, fixture.businessA.slug,
    ]));

    await db.DirectoryBusinessCategory.destroy({
        where: { business_id: fixture.businessA.id, category_id: second.id },
    });
});

test('15. query-parameter URLs never become indexable', async (t) => {
    if (!available) return t.skip('no database');
    const path = canonical.toPath([fixture.country.slug, fixture.region.slug, fixture.cityA.slug]);
    // Baseline: the clean URL is indexable.
    assert.equal((await get(path)).body.seo.indexable, true);

    for (const query of ['?sort=rating', '?sort=price', '?distance=10', '?open_now=true',
        '?filter=y', '?utm_source=newsletter', '?sort=rating&distance=10&open_now=true']) {
        const response = await get(`${path}${query}`);
        assert.equal(response.status, 200);
        assert.equal(response.body.seo.indexable, false, `${query} must not be indexable`);
        assert.equal(response.body.seo.reason, indexability.REASONS.NON_CANONICAL_QUERY);
        // It still canonicalises to the clean URL, so the crawl consolidates rather than splits.
        assert.equal(response.body.seo.canonicalUrl, canonical.toUrl(
            [fixture.country.slug, fixture.region.slug, fixture.cityA.slug]));
    }
});

test('15b. search result pages are never indexable', async (t) => {
    if (!available) return t.skip('no database');
    const response = await get('/directory/search?q=acceptance');
    assert.equal(response.status, 200);
    assert.equal(response.body.seo.indexable, false);
    assert.equal(response.body.seo.reason, indexability.REASONS.SEARCH_RESULTS);
});

test('16. pagination works, page 1 owns the canonical, page 2 is noindex', async (t) => {
    if (!available) return t.skip('no database');
    const path = canonical.toPath([fixture.country.slug, fixture.region.slug, fixture.cityA.slug]);

    const first = await get(`${path}?perPage=5&page=1`);
    // perPage is a non-canonical parameter, so the page is correctly noindex — but pagination
    // itself must still function.
    assert.equal(first.body.businesses.length, 5);
    assert.equal(first.body.meta.hasNext, true);
    assert.equal(first.body.meta.hasPrev, false);

    const second = await get(`${path}?page=2`);
    assert.equal(second.body.seo.indexable, false);
    assert.equal(second.body.seo.reason, indexability.REASONS.PAGINATED);
    // Page 2 canonicalises to ITSELF, not to page 1 — pointing it at page 1 would hide its
    // results from discovery entirely.
    assert.equal(second.body.seo.canonicalUrl, `${canonical.toUrl(
        [fixture.country.slug, fixture.region.slug, fixture.cityA.slug])}?page=2`);

    const firstClean = await get(path);
    assert.equal(firstClean.body.seo.canonicalUrl, canonical.toUrl(
        [fixture.country.slug, fixture.region.slug, fixture.cityA.slug]),
        'page 1 must be the bare URL, never ?page=1');
});

// --- 20: the server is the single authority ------------------------------------------------

test('20. every public payload carries the server decision the frontend must consume', async (t) => {
    if (!available) return t.skip('no database');
    const paths = [
        '/directory',
        canonical.toPath([fixture.country.slug]),
        canonical.toPath([fixture.country.slug, fixture.region.slug, fixture.cityA.slug]),
        canonical.toPath([fixture.country.slug, fixture.region.slug, fixture.cityA.slug, fixture.categoryA.slug]),
        canonical.toPath([fixture.country.slug, fixture.region.slug, fixture.cityA.slug,
            fixture.categoryA.slug, fixture.businessA.slug]),
    ];
    for (const path of paths) {
        const response = await get(path);
        assert.equal(response.status, 200, path);
        const seo = response.body.seo;
        assert.ok(seo, `${path} must carry an seo decision`);
        assert.equal(typeof seo.indexable, 'boolean');
        assert.ok(Object.values(indexability.REASONS).includes(seo.reason), `${path}: ${seo.reason}`);
        assert.match(seo.robots, /^(index|noindex), follow$/);
        // robots and indexable can never disagree — they come from one construction site.
        assert.equal(seo.robots.startsWith('noindex'), !seo.indexable);
    }
});

test('internal links only point at pages that would themselves be indexable', async (t) => {
    if (!available) return t.skip('no database');
    const response = await get(canonical.toPath([fixture.country.slug]));
    const links = response.body.links || {};
    assert.ok(Array.isArray(links.cities));
    const citySlugs = links.cities.map((c) => c.slug);
    assert.ok(citySlugs.includes(fixture.cityA.slug), 'the populated city must be linked');
    assert.ok(!citySlugs.includes(fixture.cityB.slug), 'an empty city must never be linked');
});

test('breadcrumbs give a complete upward trail from a business profile', async (t) => {
    if (!available) return t.skip('no database');
    const response = await get(canonical.toPath([
        fixture.country.slug, fixture.region.slug, fixture.cityA.slug,
        fixture.categoryA.slug, fixture.businessA.slug,
    ]));
    const names = response.body.breadcrumbs.map((c) => c.name);
    assert.deepEqual(names, [
        'Directory', 'Acceptance Country A', 'Acceptance Region A',
        'Acceptance City A', 'Acceptance Category A', 'Acceptance Business A',
    ]);
    assert.ok(response.body.links.country, 'a profile must link back up the tree');
    assert.ok(response.body.links.categoryInCity);
});

test('the sitemap index shards rather than emitting one giant file', async (t) => {
    if (!available) return t.skip('no database');
    const { entries, counts } = await sitemapService.buildIndex(db);
    assert.ok(sitemapService.URLS_PER_SITEMAP <= 50000, 'sitemap protocol limit');
    assert.ok(entries.every((e) => e.count <= sitemapService.URLS_PER_SITEMAP));
    assert.ok(counts.businesses > 0);
    // Global category pages are deliberately never emitted — they are thin aggregates.
    assert.equal(counts.categories, 0);
    assert.deepEqual(await sitemapService.buildPage(db, 'categories', 1), []);
});

test('sitemap lastmod is a real change timestamp, not a regeneration timestamp', async (t) => {
    if (!available) return t.skip('no database');
    // Bring the rollups to a known state first, then assert that repeating the pass changes
    // nothing. Asserted against the row itself rather than through the sitemap: this suite
    // shares a development database with the other integration suites, and reading the row
    // directly lets a concurrent writer be detected instead of silently failing the run.
    await statsService.recomputeAll(db);
    const before = await db.DirectoryCity.findByPk(fixture.cityA.id);
    assert.ok(before.listings_changed_at, 'a city whose listings changed must carry a lastmod');
    assert.ok(before.business_count >= indexability.MIN_BUSINESSES_WITHOUT_COPY);

    // A rollup pass that changes no count must not move any timestamp — that is the whole
    // reason lastmod is usable as a signal rather than noise.
    await statsService.recomputeAll(db);
    const after = await db.DirectoryCity.findByPk(fixture.cityA.id);

    if (after.business_count !== before.business_count) {
        return t.skip('another suite changed this city concurrently; the no-op property is untestable here');
    }
    assert.deepEqual(after.listings_changed_at, before.listings_changed_at,
        'a no-op regeneration must not claim the page changed');

    // And the value the sitemap emits is that column, not a regeneration timestamp.
    sitemapService.invalidate();
    const urls = await sitemapService.buildPage(db, 'cities', 1);
    const entry = urls.find((u) => u.path.includes(fixture.cityA.slug));
    assert.equal(entry.lastmod, new Date(after.listings_changed_at).toISOString());
});

test('teardown', async (t) => {
    if (!available) return t.skip('no database');
    await destroyFixture();
    await statsService.recomputeAll(db);
    if (server) await new Promise((resolve) => server.close(resolve));
    await db.sequelize.close();
});
