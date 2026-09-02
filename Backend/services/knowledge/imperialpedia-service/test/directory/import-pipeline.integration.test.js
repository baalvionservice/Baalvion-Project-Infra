'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { db, isDatabaseAvailable, cleanupProvider, ensureTestProvider } = require('./helpers/testDb');
const importService = require('../../service/directory/importService');
const categoryMapping = require('../../service/directory/categoryMappingService');

// End-to-end pipeline tests against the real Postgres schema. They exercise the actual
// transactions, constraints and counters — the parts a mocked database would not prove.
//
// Skips (rather than fails) when no local database is reachable, so the pure unit suites
// stay runnable anywhere.

const PROVIDER = 'test-suite-provider';
const QUIET = { debug() {}, info() {}, warn() {}, error() {} };

let available = false;
let austin = null;
let sanFrancisco = null;

test('setup: database reachable and reference data present', async (t) => {
    available = await isDatabaseAvailable();
    if (!available) return t.skip('no local Postgres — integration suite skipped');

    austin = await db.DirectoryCity.findOne({ where: { slug: 'austin' } });
    sanFrancisco = await db.DirectoryCity.findOne({ where: { slug: 'san-francisco' } });
    assert.ok(austin, 'seeded city "austin" is required');
    assert.ok(sanFrancisco, 'seeded city "san-francisco" is required');
    await cleanupProvider(PROVIDER);
    // The pipeline is provider-gated: a suite must declare the provider it imports as.
    await ensureTestProvider(PROVIDER);
});

async function makeBatch(overrides = {}) {
    return db.DirectoryImportBatch.create({
        source_type: 'csv',
        source_provider: PROVIDER,
        source_name: 'in-memory',
        idempotency_key: `test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        status: 'pending',
        source_config: { format: 'csv', path: 'in-memory' },
        ...overrides,
    });
}

const rows = (n = 3) => Array.from({ length: n }, (_, i) => ({
    external_id: `ext-${i + 1}`,
    name: `Integration Test Business ${i + 1}`,
    country: 'United States',
    state: 'Texas',
    city: 'Austin',
    address: `${i + 1} Test Street`,
    postal_code: '78701',
    phone: `+1 512 555 01${String(i).padStart(2, '0')}`,
    website: `https://itb-${i + 1}.example.com`,
    description: 'A record created by the automated integration test suite.',
}));

test('runBatch imports records and updates counters', async (t) => {
    if (!available) return t.skip('no database');
    const batch = await makeBatch();
    await importService.runBatch(db, batch.id, {
        adapter: new importService.ArraySource(rows(3)),
        logger: QUIET,
    });

    await batch.reload();
    assert.equal(batch.status, 'completed');
    assert.equal(batch.processed_records, 3);
    assert.equal(batch.created_records, 3);
    assert.equal(batch.successful_records, 3);
    assert.equal(batch.failed_records, 0);

    const businesses = await db.DirectoryBusiness.findAll({ where: { source_provider: PROVIDER } });
    assert.equal(businesses.length, 3);
    // Imports must never self-publish: everything lands as draft.
    assert.ok(businesses.every((b) => b.status === 'draft'), 'imported rows must start as draft');
    assert.ok(businesses.every((b) => b.city_id === austin.id));
    assert.ok(businesses.every((b) => b.slug && b.name_normalized && b.phone_normalized));
});

test('re-importing the identical dataset updates rather than duplicating', async (t) => {
    if (!available) return t.skip('no database');
    const before = await db.DirectoryBusiness.count({ where: { source_provider: PROVIDER } });

    const batch = await makeBatch();
    await importService.runBatch(db, batch.id, {
        adapter: new importService.ArraySource(rows(3)),
        logger: QUIET,
    });
    await batch.reload();

    const after = await db.DirectoryBusiness.count({ where: { source_provider: PROVIDER } });
    assert.equal(after, before, 'row count must not grow on a repeat import');
    assert.equal(batch.created_records, 0);
    // Identical rows are recognised by content hash and skipped rather than rewritten — on a
    // 100k-row refresh this is the difference between a cheap pass and rewriting the table.
    assert.equal(batch.unchanged_records, 3);
    assert.equal(batch.updated_records, 0);
});

test('a completed batch is a no-op if re-run', async (t) => {
    if (!available) return t.skip('no database');
    const batch = await makeBatch();
    await importService.runBatch(db, batch.id, { adapter: new importService.ArraySource(rows(2)), logger: QUIET });
    await batch.reload();
    const processed = batch.processed_records;

    // Simulates a duplicate queue delivery or an over-eager retry.
    await importService.runBatch(db, batch.id, { adapter: new importService.ArraySource(rows(2)), logger: QUIET });
    await batch.reload();
    assert.equal(batch.processed_records, processed, 'a finished batch must not reprocess');
});

test('a changed source record updates the existing business', async (t) => {
    if (!available) return t.skip('no database');
    const changed = rows(1);
    changed[0].name = 'Integration Test Business 1 (Renamed)';
    changed[0].phone = '+1 512 555 0999';

    const batch = await makeBatch();
    await importService.runBatch(db, batch.id, { adapter: new importService.ArraySource(changed), logger: QUIET });

    const business = await db.DirectoryBusiness.findOne({
        where: { source_provider: PROVIDER, source_reference: 'ext-1' },
    });
    assert.equal(business.name, 'Integration Test Business 1 (Renamed)');
    assert.equal(business.phone_normalized, '+15125550999');
    // The published slug must NOT silently change on a rename.
    assert.equal(business.slug, 'integration-test-business-1');
});

test('a malformed row fails alone without killing the batch', async (t) => {
    if (!available) return t.skip('no database');
    const mixed = [
        { external_id: 'good-1', name: 'Good Row One', country: 'United States', city: 'Austin' },
        { external_id: 'bad-1', name: '', country: 'United States', city: 'Austin' },
        { external_id: 'bad-2', name: 'No Geography At All' },
        { external_id: 'good-2', name: 'Good Row Two', country: 'United States', city: 'Austin' },
    ];
    const batch = await makeBatch();
    await importService.runBatch(db, batch.id, { adapter: new importService.ArraySource(mixed), logger: QUIET });
    await batch.reload();

    assert.equal(batch.processed_records, 4);
    assert.equal(batch.failed_records, 2);
    assert.equal(batch.created_records, 2, 'good rows still import');
    assert.equal(batch.status, 'completed_with_errors');

    const failures = await db.DirectoryImportRecord.findAll({ where: { batch_id: batch.id, status: 'failed' } });
    assert.equal(failures.length, 2);
    assert.ok(failures.every((f) => f.failure_code && f.error_message), 'failures must carry a reason');
});

test('an ambiguous location creates a review row instead of guessing', async (t) => {
    if (!available) return t.skip('no database');
    const batch = await makeBatch();
    await importService.runBatch(db, batch.id, {
        adapter: new importService.ArraySource([
            { external_id: 'amb-1', name: 'Ambiguous Location Business', country: 'United States', city: 'Nowhere City XYZ' },
        ]),
        logger: QUIET,
    });
    await batch.reload();

    assert.equal(batch.review_records, 1);
    const review = await db.DirectoryLocationReview.findOne({ where: { import_batch_id: batch.id } });
    assert.ok(review, 'a review row must exist');
    assert.equal(review.status, 'pending');
    assert.equal(review.source_city, 'Nowhere City XYZ');

    const record = await db.DirectoryImportRecord.findOne({ where: { batch_id: batch.id, row_number: 1 } });
    assert.equal(record.status, 'needs_review');
    // Crucially: nothing was written to the directory.
    const business = await db.DirectoryBusiness.findOne({ where: { source_provider: PROVIDER, source_reference: 'amb-1' } });
    assert.equal(business, null, 'an unresolved location must NOT create a business');
});

test('one-city safety mode skips out-of-scope records', async (t) => {
    if (!available) return t.skip('no database');
    const batch = await makeBatch({ scope_country_id: austin.country_id, scope_city_id: austin.id });
    await importService.runBatch(db, batch.id, {
        adapter: new importService.ArraySource([
            { external_id: 'scope-in', name: 'In Scope Business', country: 'United States', city: 'Austin' },
            { external_id: 'scope-out', name: 'Out Of Scope Business', country: 'United States', city: 'San Francisco' },
        ]),
        logger: QUIET,
    });
    await batch.reload();

    assert.equal(batch.created_records, 1);
    assert.equal(batch.skipped_records, 1);
    const outOfScope = await db.DirectoryBusiness.findOne({
        where: { source_provider: PROVIDER, source_reference: 'scope-out' },
    });
    assert.equal(outOfScope, null, 'a city outside the scope must never be imported');
});

test('unmapped source categories are recorded, never auto-created', async (t) => {
    if (!available) return t.skip('no database');

    const batch = await makeBatch();
    await importService.runBatch(db, batch.id, {
        adapter: new importService.ArraySource([
            { external_id: 'cat-1', name: 'Category Test Business', country: 'United States', city: 'Austin', category: 'Artisanal Widget Emporium' },
        ]),
        logger: QUIET,
    });

    // Asserted against THIS value rather than a global category count: several integration
    // suites share the development database and legitimately create their own categories, and
    // a global before/after count turns any of them running concurrently into a spurious
    // failure here. Naming the value the importer saw is both immune to that and a sharper
    // statement of the rule.
    const created = await db.DirectoryCategory.findOne({
        where: {
            [require('sequelize').Op.or]: [
                { name: 'Artisanal Widget Emporium' },
                { slug: 'artisanal-widget-emporium' },
            ],
        },
    });
    assert.equal(created, null,
        'the importer must never create a directory category from source data');

    const mapping = await db.DirectoryCategoryMapping.findOne({
        where: { source_provider: PROVIDER, source_value_normalized: 'artisanal widget emporium' },
    });
    assert.ok(mapping, 'the unmapped value must be recorded for review');
    assert.equal(mapping.status, 'pending');
    assert.ok(mapping.occurrences >= 1);
});

test('mapping a category applies it retroactively to already-imported businesses', async (t) => {
    if (!available) return t.skip('no database');
    const restaurants = await db.DirectoryCategory.findOne({ where: { slug: 'restaurants' } });
    const mapping = await db.DirectoryCategoryMapping.findOne({
        where: { source_provider: PROVIDER, source_value_normalized: 'artisanal widget emporium' },
    });

    // Mapping must reach data imported BEFORE the mapping existed. A re-import cannot be
    // relied on: the identical file is detected as unchanged and short-circuits.
    const mapped = await categoryMapping.mapCategory(db, mapping.id, restaurants.id, 'test-admin');
    assert.ok(mapped.backfill.updated >= 1, 'the backfill must have touched at least one business');

    const business = await db.DirectoryBusiness.findOne({
        where: { source_provider: PROVIDER, source_reference: 'cat-1' },
        include: [{ association: 'categories' }],
    });
    assert.equal(business.categories.length, 1);
    assert.equal(business.categories[0].slug, 'restaurants');
});

test('cancellation stops the run cooperatively at a chunk boundary', async (t) => {
    if (!available) return t.skip('no database');
    const batch = await makeBatch();
    const many = Array.from({ length: 25 }, (_, i) => ({
        external_id: `cancel-${i}`, name: `Cancel Test ${i}`, country: 'United States', city: 'Austin',
    }));

    await importService.runBatch(db, batch.id, {
        adapter: new importService.ArraySource(many),
        logger: QUIET,
        chunkSize: 5,
        // Request cancellation after the first chunk commits.
        onProgress: async ({ batch: b }) => {
            if (b.processed_records >= 5 && !b.cancel_requested) {
                await db.DirectoryImportBatch.update({ cancel_requested: true }, { where: { id: b.id } });
            }
        },
    });

    await batch.reload();
    assert.equal(batch.status, 'cancelled');
    assert.ok(batch.cancelled_at, 'cancelled_at must be stamped');
    assert.ok(batch.processed_records >= 5, 'the in-flight chunk finishes cleanly');
    assert.ok(batch.processed_records < many.length, 'remaining rows must not be processed');
    // Work already committed stays committed — cancellation is not a rollback.
    const created = await db.DirectoryBusiness.count({ where: { source_provider: PROVIDER, source_reference: { [db.Sequelize.Op.like]: 'cancel-%' } } });
    assert.equal(created, batch.processed_records);
});

test('resume continues from the last processed offset', async (t) => {
    if (!available) return t.skip('no database');
    const batch = await db.DirectoryImportBatch.findOne({
        where: { source_provider: PROVIDER, status: 'cancelled' }, order: [['created_at', 'DESC']],
    });
    const offsetBefore = batch.last_processed_offset;
    const many = Array.from({ length: 25 }, (_, i) => ({
        external_id: `cancel-${i}`, name: `Cancel Test ${i}`, country: 'United States', city: 'Austin',
    }));

    // Clear the cancel flag and re-run: rows at or below the offset must be skipped.
    await batch.update({ status: 'queued', cancel_requested: false });
    await importService.runBatch(db, batch.id, {
        adapter: new importService.ArraySource(many), logger: QUIET, chunkSize: 5,
    });
    await batch.reload();

    assert.ok(batch.last_processed_offset > offsetBefore, 'offset must advance');
    assert.equal(batch.last_processed_offset, 25);
    assert.ok(['completed', 'completed_with_errors'].includes(batch.status));
});

test('teardown', async (t) => {
    if (!available) return t.skip('no database');
    await cleanupProvider(PROVIDER);
    await db.sequelize.close();
});
