'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');
const { db, isDatabaseAvailable } = require('./helpers/testDb');

const profileService = require('../../service/directory/profileService');
const businessService = require('../../service/directory/businessService');
const cacheInvalidation = require('../../service/directory/cacheInvalidationService');
const statsService = require('../../service/directory/statsService');
const sitemapService = require('../../service/directory/sitemapService');
const imageService = require('../../service/directory/imageService');

// Does rendering one business profile cost a BOUNDED number of queries, independent of how
// much data surrounds it?
//
// This is the question that decides whether the directory survives real volume. A profile
// that issues one query per image, or that loads the city's other businesses, looks fine on a
// synthetic fixture and collapses at a million rows. So the test builds a business with a lot
// of detail AND a lot of siblings, then asserts the query count does not move.

const PREFIX = 'acc-perf';
// Enough of each to make an N+1 obvious: a per-row query would add 30+ statements.
const DETAIL_ROWS = 12;
const SIBLING_BUSINESSES = 25;

let available = false;
const fx = {};

/**
 * Counts the SQL statements a block issues.
 * Sequelize's `logging` hook fires once per statement, which makes it an exact counter rather
 * than an estimate.
 */
async function countQueries(fn) {
    const queries = [];
    const previous = db.sequelize.options.logging;
    db.sequelize.options.logging = (sql) => queries.push(sql);
    try {
        const result = await fn();
        return { result, queries, count: queries.length };
    } finally {
        db.sequelize.options.logging = previous;
    }
}

async function destroyFixture() {
    const businesses = await db.DirectoryBusiness.findAll({
        where: { source_reference: { [Op.like]: `${PREFIX}-%` } }, attributes: ['id'], raw: true,
    });
    const ids = businesses.map((b) => b.id);
    if (ids.length) {
        for (const model of ['DirectoryBusinessHours', 'DirectoryBusinessImage', 'DirectoryBusinessService',
            'DirectoryBusinessAttribute', 'DirectoryBusinessContact', 'DirectoryBusinessCategory',
            'DirectoryBusinessSlugHistory', 'DirectoryBusinessSource', 'DirectoryDuplicateCandidate']) {
            await db[model].destroy({ where: { business_id: ids } });
        }
        await db.DirectoryBusiness.destroy({ where: { id: ids } });
    }
    await db.DirectoryAttributeDefinition.destroy({ where: { key: { [Op.like]: `${PREFIX}_%` } } });
    await db.DirectoryCategory.destroy({ where: { slug: `${PREFIX}-category` } });
    const country = await db.DirectoryCountry.findOne({ where: { slug: `${PREFIX}-country` } });
    if (country) {
        await db.DirectoryCity.destroy({ where: { country_id: country.id } });
        await db.DirectoryRegion.destroy({ where: { country_id: country.id } });
        await db.DirectoryCountry.destroy({ where: { id: country.id } });
    }
    sitemapService.invalidate();
}

test('setup: one heavily-populated business among many siblings', async (t) => {
    available = await isDatabaseAvailable();
    if (!available) return t.skip('no local Postgres');
    await destroyFixture();

    fx.country = await db.DirectoryCountry.create({
        name: 'Perf Country', slug: `${PREFIX}-country`, iso2: 'QP', iso3: 'QPP', is_active: true,
    });
    fx.region = await db.DirectoryRegion.create({
        country_id: fx.country.id, name: 'Perf Region', slug: `${PREFIX}-region`, is_active: true,
    });
    fx.city = await db.DirectoryCity.create({
        country_id: fx.country.id, region_id: fx.region.id, name: 'Perf City',
        slug: `${PREFIX}-city`, timezone: 'Europe/London', is_active: true,
    });
    fx.category = await db.DirectoryCategory.create({
        name: 'Perf Category', slug: `${PREFIX}-category`, description: 'Synthetic.',
        path: `${PREFIX}-category`, depth: 0, is_active: true,
    });

    const base = {
        country_id: fx.country.id, region_id: fx.region.id, city_id: fx.city.id,
        category_ids: [fx.category.id], description: 'Synthetic performance fixture.',
        address_line_1: '1 Perf Way', postal_code: '00002', phone: '+44 20 0000 0000',
    };

    fx.business = await businessService.createBusiness(db, {
        ...base, name: 'Perf Subject', website: 'https://perf-subject.example.com',
        source_reference: `${PREFIX}-subject`,
    }, { runDuplicateCheck: false });
    await businessService.setStatus(db, fx.business, 'active');

    // Siblings, so "does the profile accidentally load the city" is actually detectable.
    for (let i = 0; i < SIBLING_BUSINESSES; i += 1) {
        const sibling = await businessService.createBusiness(db, {
            ...base, name: `Perf Sibling ${i}`, source_reference: `${PREFIX}-sib-${i}`,
        }, { runDuplicateCheck: false });
        await businessService.setStatus(db, sibling, 'active');
    }

    // A full week of hours, plus a gallery, services, attributes and contacts.
    for (let day = 1; day <= 7; day += 1) {
        await db.DirectoryBusinessHours.create({
            business_id: fx.business.id, day_of_week: day,
            opens_at: '09:00:00', closes_at: '17:00:00', source_layer: 'admin',
        });
    }
    for (let i = 0; i < DETAIL_ROWS; i += 1) {
        await db.DirectoryBusinessImage.create({
            business_id: fx.business.id,
            url: imageService.validateUrl(`https://api.baalvion.com/uploads/${PREFIX}-${i}.jpg`),
            alt_text: `Synthetic image ${i}`, position: i, is_primary: i === 0,
            status: 'active', width: 1200, height: 800, source_layer: 'admin',
        });
        await db.DirectoryBusinessService.create({
            business_id: fx.business.id, name: `Service ${i}`, slug: `service-${i}`,
            position: i, source_layer: 'admin',
        });
        await db.DirectoryBusinessContact.create({
            business_id: fx.business.id, contact_type: 'phone',
            value: `+44 20 0000 ${String(1000 + i).slice(-4)}`, is_public: true, source_layer: 'admin',
        });
    }
    for (let i = 0; i < 6; i += 1) {
        const definition = await db.DirectoryAttributeDefinition.create({
            key: `${PREFIX}_attr_${i}`, label: `Attribute ${i}`, data_type: 'boolean',
            group_name: 'Facilities', is_active: true,
        });
        await db.DirectoryBusinessAttribute.create({
            business_id: fx.business.id, definition_id: definition.id,
            value_boolean: i % 2 === 0, source_layer: 'admin',
        });
    }

    // A private contact, to prove the query excludes it rather than the serialiser doing so.
    await db.DirectoryBusinessContact.create({
        business_id: fx.business.id, contact_type: 'email',
        value: 'internal-only@example.com', label: 'Internal', is_public: false, source_layer: 'admin',
    });

    await statsService.recomputeAll(db);
});

test('a full profile loads in a fixed, small number of queries', async (t) => {
    if (!available) return t.skip('no database');
    const { result: business, count, queries } = await countQueries(
        () => profileService.loadForProfile(db, fx.business.id));

    assert.ok(business, 'the profile loaded');
    // One query for the business and its to-one joins, plus one per detail collection
    // (`separate: true`) and one for the attribute definitions. The bound is what matters:
    // this must not scale with the number of images, services or contacts.
    assert.ok(count <= 8, `expected <= 8 queries for a full profile, got ${count}:\n${queries.join('\n')}`);

    // And the data really is all there — a low query count from silently loading nothing
    // would be worthless.
    assert.equal(business.hours.length, 7);
    assert.equal(business.images.length, DETAIL_ROWS);
    assert.equal(business.services.length, DETAIL_ROWS);
    assert.equal(business.attributes.length, 6);
});

test('the query count does NOT grow with the amount of detail', async (t) => {
    if (!available) return t.skip('no database');
    const before = (await countQueries(() => profileService.loadForProfile(db, fx.business.id))).count;

    // Double the gallery and the service list.
    for (let i = DETAIL_ROWS; i < DETAIL_ROWS * 2; i += 1) {
        await db.DirectoryBusinessImage.create({
            business_id: fx.business.id,
            url: `https://api.baalvion.com/uploads/${PREFIX}-extra-${i}.jpg`,
            position: i, status: 'active', source_layer: 'admin',
        });
        await db.DirectoryBusinessService.create({
            business_id: fx.business.id, name: `Extra ${i}`, slug: `extra-${i}`, source_layer: 'admin',
        });
    }

    const after = (await countQueries(() => profileService.loadForProfile(db, fx.business.id))).count;
    // The signature of an N+1 is exactly this number moving. It must not.
    assert.equal(after, before, `query count changed from ${before} to ${after} when rows were added`);
});

test('the profile never loads the city, the category or every provider source', async (t) => {
    if (!available) return t.skip('no database');
    const { queries } = await countQueries(() => profileService.loadForProfile(db, fx.business.id));
    const sql = queries.join('\n').toLowerCase();

    // A join that pulls the city's other businesses is the difference between a page and an
    // outage at scale.
    assert.ok(!/from "imperialpedia"\."directory_business_sources"/.test(sql),
        'provider source rows must never be loaded for a public profile');
    // The subject business is fetched by primary key, not by scanning its city.
    assert.ok(!sql.includes('directory_businesses" as "business"'),
        'no secondary business collection should be loaded');
});

test('the gallery is capped rather than unbounded', async (t) => {
    if (!available) return t.skip('no database');
    const business = await profileService.loadForProfile(db, fx.business.id);
    // 24 images now exist; the profile takes only as many as a gallery can use.
    assert.equal(business.images.length, profileService.MAX_GALLERY_IMAGES);
    assert.ok(await db.DirectoryBusinessImage.count({ where: { business_id: fx.business.id } })
        > profileService.MAX_GALLERY_IMAGES, 'more rows exist than were loaded');
});

test('private contacts are excluded by the query, not by the serialiser', async (t) => {
    if (!available) return t.skip('no database');
    const business = await profileService.loadForProfile(db, fx.business.id);
    // A private address must never be in the payload at all — relying on a serialiser to strip
    // it means one forgetful refactor away from leaking it.
    assert.ok(!business.contacts.some((c) => c.value === 'internal-only@example.com'));
    const serialized = JSON.stringify(profileService.serializeProfile(business, {}));
    assert.ok(!serialized.includes('internal-only@example.com'));
});

// --- cache invalidation ------------------------------------------------------------------------

test('one business invalidates only the surfaces that can display it', async (t) => {
    if (!available) return t.skip('no database');
    const result = await cacheInvalidation.invalidateBusiness(db, fx.business.id, { notify: false });

    const expected = [
        `/directory/${fx.country.slug}/${fx.region.slug}/${fx.city.slug}/${fx.category.slug}/${fx.business.slug}`,
        `/directory/${fx.country.slug}`,
        `/directory/${fx.country.slug}/${fx.region.slug}`,
        `/directory/${fx.country.slug}/${fx.region.slug}/${fx.city.slug}`,
        `/directory/${fx.country.slug}/${fx.region.slug}/${fx.city.slug}/${fx.category.slug}`,
    ];
    for (const path of expected) {
        assert.ok(result.paths.includes(path), `expected ${path} to be invalidated`);
    }
    // Bounded: the whole directory is not flushed for one edit.
    assert.ok(result.paths.length <= 8, `too many paths invalidated: ${result.paths.length}`);
});

test('an unrelated business does NOT invalidate this one\'s page', async (t) => {
    if (!available) return t.skip('no database');
    // A business in a different city shares no path with the subject.
    const otherCity = await db.DirectoryCity.create({
        country_id: fx.country.id, region_id: fx.region.id,
        name: 'Perf Other City', slug: `${PREFIX}-other-city`, is_active: true,
    });
    const other = await businessService.createBusiness(db, {
        name: 'Perf Elsewhere', country_id: fx.country.id, region_id: fx.region.id,
        city_id: otherCity.id, category_ids: [fx.category.id], source_reference: `${PREFIX}-elsewhere`,
    }, { runDuplicateCheck: false });
    await businessService.setStatus(db, other, 'active');

    const result = await cacheInvalidation.invalidateBusiness(db, other.id, { notify: false });
    const subjectPath = `/directory/${fx.country.slug}/${fx.region.slug}/${fx.city.slug}/${fx.category.slug}/${fx.business.slug}`;
    assert.ok(!result.paths.includes(subjectPath),
        'editing one listing must not purge another listing\'s page');
});

test('the sitemap cache is dropped only when indexability could have changed', async (t) => {
    if (!available) return t.skip('no database');
    // A description edit changes the page but not whether it belongs in the sitemap.
    const contentOnly = await cacheInvalidation.invalidateBusiness(db, fx.business.id, {
        notify: false, indexabilityChanged: false,
    });
    assert.equal(contentOnly.sitemapInvalidated, false);

    // A status or licence change does move that line.
    const structural = await cacheInvalidation.invalidateBusiness(db, fx.business.id, {
        notify: false, indexabilityChanged: true,
    });
    assert.equal(structural.sitemapInvalidated, true);
    assert.ok(structural.paths.some((p) => p.endsWith('/sitemap.xml')));
});

test('a failing revalidation webhook does not break the edit', async (t) => {
    if (!available) return t.skip('no database');
    process.env.DIRECTORY_REVALIDATE_URL = 'https://frontend.invalid/api/revalidate';
    process.env.REVALIDATE_SECRET = 'test-secret';
    try {
        const result = await cacheInvalidation.invalidateBusiness(db, fx.business.id, {
            // A cache that stays warm too long is a stale page; a failed purge that throws is
            // a broken product.
            fetchImpl: async () => { throw new Error('network unreachable'); },
            logger: { warn() {} },
        });
        assert.equal(result.notification.sent, false);
        assert.ok(result.paths.length > 0, 'the paths were still computed');
    } finally {
        delete process.env.DIRECTORY_REVALIDATE_URL;
        delete process.env.REVALIDATE_SECRET;
    }
});

test('the webhook posts the affected paths when it is configured', async (t) => {
    if (!available) return t.skip('no database');
    process.env.DIRECTORY_REVALIDATE_URL = 'https://frontend.example/api/revalidate';
    process.env.REVALIDATE_SECRET = 'test-secret';
    let received = null;
    try {
        await cacheInvalidation.invalidateBusiness(db, fx.business.id, {
            fetchImpl: async (url, options) => {
                received = { url, headers: options.headers, body: JSON.parse(options.body) };
                return { ok: true, status: 200 };
            },
        });
        // Reuses the existing article-platform webhook contract — one endpoint, one secret.
        assert.equal(received.headers['x-revalidate-secret'], 'test-secret');
        assert.ok(received.body.paths.length > 0);
        assert.ok(received.body.urls.every((u) => u.startsWith('https://')));
        assert.equal(received.body.scope, 'directory');
    } finally {
        delete process.env.DIRECTORY_REVALIDATE_URL;
        delete process.env.REVALIDATE_SECRET;
    }
});

test('teardown', async (t) => {
    if (!available) return t.skip('no database');
    await destroyFixture();
    await statsService.recomputeAll(db);
    await db.sequelize.close();
});
