'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { db, isDatabaseAvailable, cleanupProvider, ensureTestProvider } = require('./helpers/testDb');
const indexability = require('../../service/directory/indexabilityService');
const sitemapService = require('../../service/directory/sitemapService');
const importService = require('../../service/directory/importService');
const businessService = require('../../service/directory/businessService');

// Verifies the rule that protects the whole property: a page that is noindex must never
// appear in the sitemap. Both sides call the SAME indexability service, and this suite
// proves they agree against real imported data rather than fixtures.

const PROVIDER = 'test-sitemap-provider';
const QUIET = { debug() {}, info() {}, warn() {}, error() {} };

let available = false;
let austin = null;

test('setup', async (t) => {
    available = await isDatabaseAvailable();
    if (!available) return t.skip('no local Postgres');
    austin = await db.DirectoryCity.findOne({ where: { slug: 'austin' } });
    assert.ok(austin);
    await cleanupProvider(PROVIDER);
    await ensureTestProvider(PROVIDER);

    // A business URL needs a category segment, so the provider's category value is mapped up
    // front — exactly the operational step a real import requires before anything can rank.
    const restaurants = await db.DirectoryCategory.findOne({ where: { slug: 'restaurants' } });
    await db.DirectoryCategoryMapping.create({
        source_provider: PROVIDER, source_value: 'Restaurants',
        source_value_normalized: 'restaurants', category_id: restaurants.id,
        status: 'mapped', occurrences: 0,
    });
});

test('imported businesses start non-indexable because they are drafts', async (t) => {
    if (!available) return t.skip('no database');

    const batch = await db.DirectoryImportBatch.create({
        source_type: 'csv', source_provider: PROVIDER, source_name: 'mem',
        idempotency_key: `sitemap-test-${Date.now()}`, status: 'pending',
        source_config: { format: 'csv', path: 'mem' },
    });

    await importService.runBatch(db, batch.id, {
        logger: QUIET,
        adapter: new importService.ArraySource([
            // Rich record: will clear the completeness bar once activated.
            {
                external_id: 'idx-full-1', category: 'Restaurants', name: 'Sitemap Complete One', country: 'United States',
                state: 'Texas', city: 'Austin', address: '1 Complete Way', postal_code: '78701',
                phone: '+1 512 555 0401', website: 'https://complete-one.example.com',
                description: 'A fully described record used to verify indexability rules.',
                short_description: 'Fully described record.', latitude: 30.2672, longitude: -97.7431,
            },
            {
                external_id: 'idx-full-2', category: 'Restaurants', name: 'Sitemap Complete Two', country: 'United States',
                state: 'Texas', city: 'Austin', address: '2 Complete Way', postal_code: '78701',
                phone: '+1 512 555 0402', website: 'https://complete-two.example.com',
                description: 'Another fully described record.', short_description: 'Also described.',
                latitude: 30.2673, longitude: -97.7432,
            },
            {
                external_id: 'idx-full-3', category: 'Restaurants', name: 'Sitemap Complete Three', country: 'United States',
                state: 'Texas', city: 'Austin', address: '3 Complete Way', postal_code: '78701',
                phone: '+1 512 555 0403', website: 'https://complete-three.example.com',
                description: 'A third fully described record.', short_description: 'Described too.',
                latitude: 30.2674, longitude: -97.7433,
            },
            // Thin record: name + city only. Must stay non-indexable even when active.
            { external_id: 'idx-thin-1', category: 'Restaurants', name: 'Sitemap Thin One', country: 'United States', state: 'Texas', city: 'Austin' },
        ]),
    });

    const businesses = await db.DirectoryBusiness.findAll({ where: { source_provider: PROVIDER } });
    assert.equal(businesses.length, 4);
    // The import must not make anything indexable on its own.
    assert.ok(businesses.every((b) => !indexability.forBusiness(b).indexable),
        'a freshly imported draft must never be indexable');
});

test('completeness decides indexability once a listing is activated', async (t) => {
    if (!available) return t.skip('no database');
    const businesses = await db.DirectoryBusiness.findAll({ where: { source_provider: PROVIDER } });
    for (const b of businesses) await businessService.setStatus(db, b, 'active');

    const complete = await db.DirectoryBusiness.findOne({ where: { source_provider: PROVIDER, source_reference: 'idx-full-1' } });
    const thin = await db.DirectoryBusiness.findOne({ where: { source_provider: PROVIDER, source_reference: 'idx-thin-1' } });

    assert.ok(complete.completeness_score >= indexability.MIN_BUSINESS_COMPLETENESS);
    assert.equal(indexability.forBusiness(complete).indexable, true);

    assert.ok(thin.completeness_score < indexability.MIN_BUSINESS_COMPLETENESS);
    assert.equal(indexability.forBusiness(thin).indexable, false,
        'a name-only listing must never be offered to Google');
});

test('listing pages need enough businesses; page 2 and search never index', async (t) => {
    if (!available) return t.skip('no database');
    assert.equal(indexability.forListing({ businessCount: 2 }).indexable, false);
    assert.equal(indexability.forListing({ businessCount: 4, hasDescription: true }).indexable, true);
    assert.equal(indexability.forListing({ businessCount: 400, hasDescription: true, page: 2 }).indexable, false);
    // Search result pages are marked noindex by the controller, using the same vocabulary.
    assert.equal(indexability.forListing({ businessCount: 0 }).indexable, false);
    // An empty city+category combination is not rendered at all.
    assert.equal(indexability.shouldRenderCombination({ businessCount: 0 }), false);
});

test('the sitemap contains only URLs the indexability service approves', async (t) => {
    if (!available) return t.skip('no database');

    // Refresh the rollups the sitemap reads.
    await db.sequelize.query(`
        UPDATE imperialpedia.directory_cities c SET business_count = COALESCE(s.n, 0)
          FROM (SELECT city_id, COUNT(*) n FROM imperialpedia.directory_businesses
                 WHERE status = 'active' AND city_id IS NOT NULL GROUP BY city_id) s
         WHERE s.city_id = c.id
    `);

    const urls = await sitemapService.buildPage(db, 'businesses', 1);
    const slugs = urls.map((u) => u.path[u.path.length - 1]);

    assert.ok(slugs.includes('sitemap-complete-one'), 'a qualifying business must be in the sitemap');
    assert.ok(!slugs.includes('sitemap-thin-one'), 'a thin business must NOT be in the sitemap');

    // The decisive cross-check: every emitted business URL must independently pass the same
    // indexability rule the page renderer applies.
    for (const slug of slugs) {
        const business = await db.DirectoryBusiness.findOne({ where: { slug } });
        if (!business) continue;
        assert.equal(indexability.forBusiness(business).indexable, true,
            `sitemap contains ${slug} but the page would be noindex`);
    }
});

test('a draft or duplicate business is dropped from the sitemap again', async (t) => {
    if (!available) return t.skip('no database');
    const business = await db.DirectoryBusiness.findOne({
        where: { source_provider: PROVIDER, source_reference: 'idx-full-2' },
    });
    await businessService.setStatus(db, business, 'draft');

    const urls = await sitemapService.buildPage(db, 'businesses', 1);
    assert.ok(!urls.map((u) => u.path.at(-1)).includes(business.slug),
        'de-activating a listing must remove it from the sitemap');

    await businessService.setStatus(db, business, 'active');
    await business.update({ duplicate_of_id: business.id });
    // Written straight to the row rather than through a service, so nothing invalidated the
    // cached shards — the test does explicitly what a publish path does for itself.
    sitemapService.invalidate();
    const afterDuplicate = await sitemapService.buildPage(db, 'businesses', 1);
    assert.ok(!afterDuplicate.map((u) => u.path.at(-1)).includes(business.slug),
        'a flagged duplicate must not appear in the sitemap');
    await business.update({ duplicate_of_id: null });
});

test('the sitemap index paginates rather than emitting one giant file', async (t) => {
    if (!available) return t.skip('no database');
    const { entries } = await sitemapService.buildIndex(db);
    assert.ok(Array.isArray(entries));
    assert.ok(sitemapService.URLS_PER_SITEMAP <= 50000, 'must stay within the sitemap protocol limit');
    assert.ok(entries.every((e) => e.count <= sitemapService.URLS_PER_SITEMAP));
    // Global category pages are deliberately not emitted — they would be thin aggregates.
    assert.deepEqual(await sitemapService.buildPage(db, 'categories', 1), []);
});

test('the index advertises exactly what the shards can emit', async (t) => {
    if (!available) return t.skip('no database');
    // Regression for a bug that only appeared at real scale, on 40,000 imported records.
    //
    // Two faults compounded. The chunked reader treated "fewer rows than requested" as
    // end-of-data, but a hasMany include collapses joined rows into fewer model instances —
    // so a request for 1,000 legitimately returned 993 and the sitemap stopped there. And the
    // index counted businesses the shards could not actually emit (no category, therefore no
    // canonical URL). Measured before the fix: 8,263 advertised, 993 emitted.
    //
    // A few dozen synthetic fixtures never crossed either boundary, which is precisely why
    // this is asserted against whatever volume the database happens to hold.
    sitemapService.invalidate();
    const advertised = await sitemapService.countIndexableBusinesses(db);
    const emitted = await sitemapService.buildPage(db, 'businesses', 1);

    if (advertised > sitemapService.URLS_PER_SITEMAP) {
        assert.equal(emitted.length, sitemapService.URLS_PER_SITEMAP, 'a full shard must be full');
    } else {
        assert.equal(emitted.length, advertised,
            'the count the index publishes must equal what the shard actually contains');
    }
    // And every emitted URL must be complete — a truncated path would 404.
    for (const entry of emitted.slice(0, 50)) {
        assert.ok(entry.path.length >= 4, `incomplete URL: ${entry.path.join('/')}`);
        assert.ok(entry.url.startsWith('http'));
    }
});

test('teardown', async (t) => {
    if (!available) return t.skip('no database');
    await cleanupProvider(PROVIDER);
    await db.sequelize.query(`
        UPDATE imperialpedia.directory_cities SET business_count = 0
         WHERE id NOT IN (SELECT DISTINCT city_id FROM imperialpedia.directory_businesses WHERE city_id IS NOT NULL)
    `);
    await db.sequelize.close();
});
