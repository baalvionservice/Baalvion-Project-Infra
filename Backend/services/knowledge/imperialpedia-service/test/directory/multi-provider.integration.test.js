'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { db, isDatabaseAvailable } = require('./helpers/testDb');
const importService = require('../../service/directory/importService');
const providerRegistry = require('../../service/directory/providerRegistryService');
const conflictResolution = require('../../service/directory/conflictResolutionService');
const indexability = require('../../service/directory/indexabilityService');
const sitemapService = require('../../service/directory/sitemapService');
const businessService = require('../../service/directory/businessService');
const { CsvSourceAdapter } = require('../../service/directory/adapters/csvSourceAdapter');
const { NdjsonSourceAdapter } = require('../../service/directory/adapters/ndjsonSourceAdapter');
const { ApiSourceAdapter } = require('../../service/directory/adapters/apiSourceAdapter');

// FINAL ACCEPTANCE TEST (§28).
//
// Three mocked providers with three different formats and three different column vocabularies
// go through ONE canonical pipeline. Nothing below constructs provider-specific import code:
// each provider is a registry ROW, and the only per-provider artefact is its adapter class.
//
// These are MOCK providers with synthetic records. No real licensed data is used anywhere.

const KEYS = { a: 'test_provider_a', b: 'test_provider_b', c: 'test_provider_c' };
const QUIET = { debug() {}, info() {}, warn() {}, error() {} };

let available = false;
let austin = null;
let restaurants = null;
let workDir = null;
const providers = {};

async function fullCleanup() {
    const rows = await db.DirectoryProvider.findAll({
        where: { provider_key: Object.values(KEYS) }, attributes: ['id'], raw: true,
    });
    const providerIds = rows.map((r) => r.id);
    if (providerIds.length) {
        const sources = await db.DirectoryBusinessSource.findAll({
            where: { provider_id: providerIds }, attributes: ['business_id'], raw: true,
        });
        const businessIds = [...new Set(sources.map((s) => s.business_id))];
        await db.DirectoryBusinessSource.destroy({ where: { provider_id: providerIds } });
        if (businessIds.length) {
            await db.DirectoryDuplicateCandidate.destroy({ where: { business_id: businessIds } });
            await db.DirectoryBusinessCategory.destroy({ where: { business_id: businessIds } });
            await db.DirectoryBusinessSlugHistory.destroy({ where: { business_id: businessIds } });
            await db.DirectoryBusiness.destroy({ where: { id: businessIds } });
        }
    }
    const batches = await db.DirectoryImportBatch.findAll({
        where: { source_provider: Object.values(KEYS) }, attributes: ['id'], raw: true,
    });
    const batchIds = batches.map((b) => b.id);
    if (batchIds.length) {
        await db.DirectoryLocationReview.destroy({ where: { import_batch_id: batchIds } });
        await db.DirectoryImportRecord.destroy({ where: { batch_id: batchIds } });
        await db.DirectoryImportBatch.destroy({ where: { id: batchIds } });
    }
    await db.DirectoryCategoryMapping.destroy({ where: { source_provider: Object.values(KEYS) } });
    await db.DirectoryProvider.destroy({ where: { provider_key: Object.values(KEYS) } });
    providerRegistry.invalidate();
}

/**
 * Counts businesses belonging to THIS suite's providers.
 *
 * `node --test` runs test files in parallel, so counting every business in Austin would also
 * see rows the other integration suites are creating at the same moment. Scoping by provider
 * makes the assertion about this suite's behaviour rather than the shared city.
 */
async function ourBusinessCount() {
    const ids = Object.values(providers).map((p) => p.id);
    if (!ids.length) return 0;
    const rows = await db.DirectoryBusinessSource.findAll({
        where: { provider_id: ids }, attributes: ['business_id'], group: ['business_id'], raw: true,
    });
    return rows.length;
}

async function makeBatch(providerKey, overrides = {}) {
    return db.DirectoryImportBatch.create({
        source_type: 'csv',
        source_provider: providerKey,
        source_name: 'mock',
        idempotency_key: `mp-${providerKey}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        status: 'pending',
        source_config: { format: 'csv', path: 'mock' },
        ...overrides,
    });
}

// Provider C's mock API. Subclasses the real abstraction, so it exercises the same paging,
// retry and normalisation path a live provider would.
class MockApiAdapter extends ApiSourceAdapter {
    constructor(pages, options = {}) {
        super({ ...options, sleep: async () => {} });
        this.pages = pages;
        this.authCalls = 0;
    }

    async authenticate() { this.authCalls += 1; this.authenticated = true; }

    async fetchPage(cursor) {
        const index = cursor === null || cursor === undefined ? 0 : Number(cursor);
        const records = this.pages[index] || [];
        const nextCursor = index + 1 < this.pages.length ? String(index + 1) : null;
        return { records, nextCursor };
    }
}

test('setup: register three mock providers with different formats and vocabularies', async (t) => {
    available = await isDatabaseAvailable();
    if (!available) return t.skip('no local Postgres');

    austin = await db.DirectoryCity.findOne({ where: { slug: 'austin' } });
    restaurants = await db.DirectoryCategory.findOne({ where: { slug: 'restaurants' } });
    assert.ok(austin && restaurants);
    await fullCleanup();

    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'multiprovider-'));

    // Each provider speaks a different column vocabulary. The ONLY place that difference is
    // expressed is field_mapping on the row below.
    providers.a = await db.DirectoryProvider.create({
        provider_key: KEYS.a, name: 'Mock Provider A (CSV)', source_type: 'csv', adapter: 'csv',
        enabled: true, priority: 100, identity_field: 'external_id', update_strategy: 'incremental',
        field_mapping: { name: 'business_name', regionName: 'state', cityName: 'city', phone: 'phone', sourceReference: 'external_id' },
        can_import: true, can_store: true, can_display: true, can_public_serve: true, can_index: true,
        license_name: 'Mock Licence A', license_verified_at: new Date(),
    });
    providers.b = await db.DirectoryProvider.create({
        provider_key: KEYS.b, name: 'Mock Provider B (NDJSON)', source_type: 'ndjson', adapter: 'ndjson',
        enabled: true, priority: 80, identity_field: 'record_id', update_strategy: 'snapshot',
        field_mapping: { name: 'name', regionName: 'province', cityName: 'locality', phone: 'telephone', sourceReference: 'record_id' },
        can_import: true, can_store: true, can_display: true, can_public_serve: true, can_index: true,
        license_name: 'Mock Licence B', license_verified_at: new Date(),
    });
    providers.c = await db.DirectoryProvider.create({
        provider_key: KEYS.c, name: 'Mock Provider C (API)', source_type: 'api', adapter: 'api',
        enabled: true, priority: 50, identity_field: 'company_id', update_strategy: 'incremental',
        field_mapping: { name: 'company', regionName: 'region', cityName: 'town', phone: 'contact_number', sourceReference: 'company_id' },
        // Deliberately storable and displayable but NOT indexable — proves licence gating.
        can_import: true, can_store: true, can_display: true, can_public_serve: true, can_index: false,
        license_name: 'Mock Licence C (no indexing)', license_verified_at: new Date(),
    });
    providerRegistry.invalidate();

    for (const key of Object.values(KEYS)) {
        await db.DirectoryCategoryMapping.create({
            source_provider: key, source_value: 'Restaurants',
            source_value_normalized: 'restaurants', category_id: restaurants.id,
            status: 'mapped', occurrences: 0,
        });
    }
});

test('Provider A (CSV) creates a business through the canonical pipeline', async (t) => {
    if (!available) return t.skip('no database');

    const file = path.join(workDir, 'provider-a.csv');
    fs.writeFileSync(file,
        'external_id,business_name,country,state,city,address,postal_code,phone,website,category,description\n' +
        'A-1,Acceptance Diner,United States,Texas,Austin,10 Pipeline Road,78701,+1 512 555 0500,https://acceptance-diner.example.com,Restaurants,A synthetic record used by the acceptance test.\n' +
        'A-2,Acceptance Bakery,United States,Texas,Austin,20 Pipeline Road,78701,+1 512 555 0501,https://acceptance-bakery.example.com,Restaurants,Another synthetic acceptance record.\n',
        'utf8');

    const batch = await makeBatch(KEYS.a);
    await importService.runBatch(db, batch.id, {
        adapter: new CsvSourceAdapter({ filePath: file, columnMapping: providers.a.field_mapping }),
        logger: QUIET,
    });
    await batch.reload();

    assert.equal(batch.created_records, 2);
    assert.equal(batch.status, 'completed');

    const diner = await db.DirectoryBusiness.findOne({
        where: { name: 'Acceptance Diner' }, include: [{ association: 'sources' }],
    });
    assert.ok(diner);
    assert.equal(diner.sources.length, 1);
    assert.equal(diner.sources[0].external_id, 'A-1');
    assert.equal(diner.primary_provider_id, providers.a.id);
    assert.equal(diner.status, 'draft', 'an import must never publish itself');
});

test('Provider B (NDJSON) matches the SAME business and links rather than duplicating', async (t) => {
    if (!available) return t.skip('no database');
    const before = await ourBusinessCount();

    // Same phone and website as A-1, different vocabulary and a different external id.
    const file = path.join(workDir, 'provider-b.ndjson');
    fs.writeFileSync(file,
        JSON.stringify({
            record_id: 'B-777', name: 'Acceptance Diner LLC', country: 'United States',
            province: 'Texas', locality: 'Austin', telephone: '+15125550500',
            website: 'https://www.acceptance-diner.example.com/contact',
            address: '10 Pipeline Rd', postal_code: '78701', category: 'Restaurants',
        }) + '\n', 'utf8');

    const batch = await makeBatch(KEYS.b, { source_type: 'json' });
    await importService.runBatch(db, batch.id, {
        adapter: new NdjsonSourceAdapter({ filePath: file, columnMapping: providers.b.field_mapping }),
        logger: QUIET,
    });
    await batch.reload();

    const after = await ourBusinessCount();
    assert.equal(after, before, 'the same real business must not become a second public listing');

    const diner = await db.DirectoryBusiness.findOne({
        where: { name: 'Acceptance Diner' },
        include: [{ association: 'sources', include: [{ association: 'provider' }] }],
    });
    assert.equal(diner.sources.length, 2, 'both providers must be recorded as sources');
    const keys = diner.sources.map((s) => s.provider.provider_key).sort();
    assert.deepEqual(keys, [KEYS.a, KEYS.b]);

    // Provider A outranks B, so the canonical name stays A's — deterministically.
    assert.equal(diner.name, 'Acceptance Diner');
    assert.equal(diner.primary_provider_id, providers.a.id);
    // B's original values are preserved on its own source row, not overwritten.
    const bSource = diner.sources.find((s) => s.provider.provider_key === KEYS.b);
    assert.equal(bSource.field_values.name, 'Acceptance Diner LLC');
    assert.equal(bSource.external_id, 'B-777');
});

test('the same external ID from two providers is two different identities', async (t) => {
    if (!available) return t.skip('no database');

    // Both providers use the literal id "SHARED-1" for entirely different businesses.
    const csvFile = path.join(workDir, 'collide-a.csv');
    fs.writeFileSync(csvFile,
        'external_id,business_name,country,state,city,phone\n' +
        'SHARED-1,Collision Alpha,United States,Texas,Austin,+1 512 555 0600\n', 'utf8');
    const ndjsonFile = path.join(workDir, 'collide-b.ndjson');
    fs.writeFileSync(ndjsonFile,
        JSON.stringify({ record_id: 'SHARED-1', name: 'Collision Beta', country: 'United States', province: 'Texas', locality: 'Austin', telephone: '+1 512 555 0601' }) + '\n', 'utf8');

    const batchA = await makeBatch(KEYS.a);
    await importService.runBatch(db, batchA.id, {
        adapter: new CsvSourceAdapter({ filePath: csvFile, columnMapping: providers.a.field_mapping }), logger: QUIET,
    });
    const batchB = await makeBatch(KEYS.b, { source_type: 'json' });
    await importService.runBatch(db, batchB.id, {
        adapter: new NdjsonSourceAdapter({ filePath: ndjsonFile, columnMapping: providers.b.field_mapping }), logger: QUIET,
    });

    const alpha = await db.DirectoryBusiness.findOne({ where: { name: 'Collision Alpha' } });
    const beta = await db.DirectoryBusiness.findOne({ where: { name: 'Collision Beta' } });
    assert.ok(alpha && beta, 'both must exist');
    assert.notEqual(alpha.id, beta.id, 'identity is (provider, externalId) — not externalId alone');

    const shared = await db.DirectoryBusinessSource.findAll({ where: { external_id: 'SHARED-1' } });
    assert.equal(shared.length, 2);
    assert.notEqual(shared[0].provider_id, shared[1].provider_id);
});

test('Provider C (API mock) creates its own business through the same pipeline', async (t) => {
    if (!available) return t.skip('no database');

    const adapter = new MockApiAdapter(
        [
            [{ company_id: 'C-1', company: 'Acceptance API Cafe', country: 'United States', region: 'Texas', town: 'Austin', contact_number: '+1 512 555 0700', address: '30 Pipeline Road', postal_code: '78701', category: 'Restaurants', description: 'A synthetic API-sourced record.' }],
            [{ company_id: 'C-2', company: 'Acceptance API Grill', country: 'United States', region: 'Texas', town: 'Austin', contact_number: '+1 512 555 0701', address: '40 Pipeline Road', postal_code: '78701', category: 'Restaurants', description: 'A second synthetic API-sourced record.' }],
        ],
        { columnMapping: providers.c.field_mapping },
    );

    const batch = await makeBatch(KEYS.c, { source_type: 'api', source_config: { format: 'api' } });
    await importService.runBatch(db, batch.id, { adapter, logger: QUIET });
    await batch.reload();

    assert.equal(adapter.authCalls, 1, 'the adapter must authenticate before paging');
    assert.equal(batch.created_records, 2, 'both API pages must be consumed');

    const cafe = await db.DirectoryBusiness.findOne({
        where: { name: 'Acceptance API Cafe' }, include: [{ association: 'sources' }],
    });
    assert.ok(cafe);
    assert.equal(cafe.sources[0].external_id, 'C-1');
});

test('re-importing an unchanged dataset is detected and skipped', async (t) => {
    if (!available) return t.skip('no database');
    const file = path.join(workDir, 'provider-a.csv');

    const batch = await makeBatch(KEYS.a);
    await importService.runBatch(db, batch.id, {
        adapter: new CsvSourceAdapter({ filePath: file, columnMapping: providers.a.field_mapping }), logger: QUIET,
    });
    await batch.reload();

    assert.equal(batch.unchanged_records, 2, 'identical rows must be recognised as unchanged');
    assert.equal(batch.created_records, 0);
});

test('a changed source record updates the canonical business', async (t) => {
    if (!available) return t.skip('no database');
    const file = path.join(workDir, 'provider-a-changed.csv');
    fs.writeFileSync(file,
        'external_id,business_name,country,state,city,address,postal_code,phone,website,category,description\n' +
        'A-2,Acceptance Bakery,United States,Texas,Austin,20 Pipeline Road,78701,+1 512 555 9999,https://acceptance-bakery.example.com,Restaurants,Updated synthetic description.\n',
        'utf8');

    const batch = await makeBatch(KEYS.a);
    await importService.runBatch(db, batch.id, {
        adapter: new CsvSourceAdapter({ filePath: file, columnMapping: providers.a.field_mapping }), logger: QUIET,
    });
    await batch.reload();
    assert.equal(batch.unchanged_records, 0);

    const bakery = await db.DirectoryBusiness.findOne({ where: { name: 'Acceptance Bakery' } });
    assert.equal(bakery.phone, '+1 512 555 9999');
});

test('changing provider priority re-projects canonical values without re-importing', async (t) => {
    if (!available) return t.skip('no database');
    const diner = await db.DirectoryBusiness.findOne({ where: { name: 'Acceptance Diner' } });
    assert.equal(diner.name, 'Acceptance Diner');

    // Promote B above A. Priority is configuration, so this must take effect on its own.
    await providers.b.update({ priority: 200 });
    providerRegistry.invalidate();
    await conflictResolution.reprojectBusiness(db, diner.id);

    await diner.reload();
    assert.equal(diner.name, 'Acceptance Diner LLC', "B's value must now win the contest");
    assert.equal(diner.primary_provider_id, providers.b.id);

    // Restore, and confirm the projection is reversible — no data was destroyed.
    await providers.b.update({ priority: 80 });
    providerRegistry.invalidate();
    await conflictResolution.reprojectBusiness(db, diner.id);
    await diner.reload();
    assert.equal(diner.name, 'Acceptance Diner');
});

test('a disabled provider is rejected for new imports but keeps its data', async (t) => {
    if (!available) return t.skip('no database');
    const sourcesBefore = await db.DirectoryBusinessSource.count({ where: { provider_id: providers.c.id } });

    await providers.c.update({ enabled: false });
    providerRegistry.invalidate();

    const batch = await makeBatch(KEYS.c, { source_type: 'api', source_config: { format: 'api' } });
    await assert.rejects(
        () => importService.runBatch(db, batch.id, { adapter: new MockApiAdapter([[]]), logger: QUIET }),
        /disabled/,
    );
    await batch.reload();
    assert.equal(batch.status, 'failed');

    // Existing records must survive: disabling stops ingestion, it does not delete anything.
    assert.equal(await db.DirectoryBusinessSource.count({ where: { provider_id: providers.c.id } }), sourcesBefore);
    await providers.c.update({ enabled: true });
    providerRegistry.invalidate();
});

test('an unknown provider is rejected with a clear error', async (t) => {
    if (!available) return t.skip('no database');
    const batch = await makeBatch('provider_that_does_not_exist');
    await assert.rejects(
        () => importService.runBatch(db, batch.id, { adapter: new MockApiAdapter([[]]), logger: QUIET }),
        /Unknown provider/,
    );
});

test('licence canIndex=false keeps a complete business out of the index and sitemap', async (t) => {
    if (!available) return t.skip('no database');

    // Activate everything so only the licence separates the two cases.
    const all = await db.DirectoryBusiness.findAll({
        include: [{ association: 'sources', where: { provider_id: [providers.a.id, providers.b.id, providers.c.id] }, required: true }],
    });
    for (const b of all) await businessService.setStatus(db, b, 'active');

    const fromA = await db.DirectoryBusiness.findOne({
        where: { name: 'Acceptance Diner' }, include: [{ association: 'primaryProvider' }, { association: 'categories' }],
    });
    const fromC = await db.DirectoryBusiness.findOne({
        where: { name: 'Acceptance API Cafe' }, include: [{ association: 'primaryProvider' }, { association: 'categories' }],
    });

    const decisionA = indexability.forBusiness(fromA, fromA.primaryProvider);
    const decisionC = indexability.forBusiness(fromC, fromC.primaryProvider);

    assert.equal(decisionA.indexable, true, 'A grants indexing');
    assert.equal(decisionC.indexable, false, 'C forbids indexing');
    // The reason is a machine-readable code, not prose: callers log and aggregate on it.
    assert.equal(decisionC.reason, indexability.REASONS.NOINDEX,
        'publicly servable but not indexable is its own state, distinct from unlicensed');

    // And the sitemap must reach the same conclusion — one service, two callers.
    const urls = await sitemapService.buildPage(db, 'businesses', 1);
    const slugs = urls.map((u) => u.path.at(-1));
    assert.ok(!slugs.includes(fromC.slug), 'an unindexable provider must never reach the sitemap');
});

test('provenance is queryable end to end', async (t) => {
    if (!available) return t.skip('no database');
    const diner = await db.DirectoryBusiness.findOne({
        where: { name: 'Acceptance Diner' },
        include: [{ association: 'sources', include: [{ association: 'provider', attributes: ['provider_key'] }] }],
    });

    for (const source of diner.sources) {
        assert.ok(source.provider.provider_key, 'who supplied it');
        assert.ok(source.external_id, 'source external id');
        assert.ok(source.first_import_batch_id, 'source batch');
        assert.ok(source.last_seen_at, 'when it was imported');
        assert.ok(source.content_hash, 'change detection');
    }
});

test('snapshot semantics flag missing records without deleting them', async (t) => {
    if (!available) return t.skip('no database');

    // Provider B is a snapshot provider. A snapshot that omits B-777 marks it missing.
    const file = path.join(workDir, 'provider-b-snapshot.ndjson');
    fs.writeFileSync(file,
        JSON.stringify({ record_id: 'B-999', name: 'Snapshot Newcomer', country: 'United States', province: 'Texas', locality: 'Austin', telephone: '+1 512 555 0800' }) + '\n',
        'utf8');

    const batch = await makeBatch(KEYS.b, { source_type: 'json', is_snapshot: true });
    await importService.runBatch(db, batch.id, {
        adapter: new NdjsonSourceAdapter({ filePath: file, columnMapping: providers.b.field_mapping }), logger: QUIET,
    });

    const missing = await db.DirectoryBusinessSource.findOne({
        where: { provider_id: providers.b.id, external_id: 'B-777' },
    });
    assert.ok(missing, 'the source row must still exist — absence is not deletion');
    assert.equal(missing.status, 'missing_in_latest');

    // The business it contributed to is still live, because another provider still describes it.
    const diner = await db.DirectoryBusiness.findOne({ where: { name: 'Acceptance Diner' } });
    assert.ok(diner);
    assert.equal(diner.status, 'active');
});

test('teardown', async (t) => {
    if (!available) return t.skip('no database');
    await fullCleanup();
    if (workDir) fs.rmSync(workDir, { recursive: true, force: true });
    await db.sequelize.close();
});
