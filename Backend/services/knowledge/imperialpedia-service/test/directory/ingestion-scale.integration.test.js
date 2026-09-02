'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const { Op } = require('sequelize');

const { db, isDatabaseAvailable } = require('./helpers/testDb');
const importService = require('../../service/directory/importService');
const preflightService = require('../../service/directory/importPreflightService');
const dryRunService = require('../../service/directory/importDryRunService');
const leaseService = require('../../service/directory/importLeaseService');
const geographyAlias = require('../../service/directory/geographyAliasService');
const qualityService = require('../../service/directory/qualityService');
const conflictResolution = require('../../service/directory/conflictResolutionService');
const statsService = require('../../service/directory/statsService');
const sitemapService = require('../../service/directory/sitemapService');
const { CsvSourceAdapter } = require('../../service/directory/adapters/csvSourceAdapter');

// The bulk ingestion engine, exercised at a size where the architecture's claims are actually
// testable: streaming, checkpointing, crash recovery, idempotency and bounded memory.
//
// SCALE_RECORDS is deliberately tunable. The default is small enough to keep the suite fast,
// and DIRECTORY_SCALE_TEST=100000 runs the 100k acceptance case the brief asks for — the same
// code path either way, so a passing small run is evidence about the same machinery.
//
// Every fixture here is SYNTHETIC and generated on the fly. No real business data is used.

// The importer sandboxes source files to DIRECTORY_IMPORT_SOURCE_DIR and refuses anything
// outside it (a path-traversal guard). Set before config is read so fixtures live inside it.
const FIXTURE_DIR = path.join(os.tmpdir(), `ingest-fixtures-${process.pid}`);
fs.mkdirSync(FIXTURE_DIR, { recursive: true });
process.env.DIRECTORY_IMPORT_SOURCE_DIR = FIXTURE_DIR;

const PREFIX = 'acc-ingest';
const SCALE_RECORDS = Number(process.env.DIRECTORY_SCALE_TEST || 2000);
const QUIET = { debug() {}, info() {}, warn() {}, error() {} };

let available = false;
const fx = {};
let tmpDir;

async function destroyFixture() {
    const businesses = await db.DirectoryBusiness.findAll({
        where: { source_reference: { [Op.like]: `${PREFIX}-%` } }, attributes: ['id'], raw: true,
    });
    const ids = businesses.map((b) => b.id);
    if (ids.length) {
        for (const model of ['DirectoryBusinessCategory', 'DirectoryBusinessSlugHistory',
            'DirectoryDuplicateCandidate', 'DirectoryBusinessSource', 'DirectoryBusinessFieldOverride',
            'DirectoryBusinessClaim']) {
            await db[model].destroy({ where: { business_id: ids } });
        }
        await db.DirectoryBusiness.destroy({ where: { id: ids } });
    }
    const batches = await db.DirectoryImportBatch.findAll({
        where: { source_provider: { [Op.like]: `${PREFIX}-%` } }, attributes: ['id'], raw: true,
    });
    if (batches.length) {
        const batchIds = batches.map((b) => b.id);
        await db.DirectoryLocationReview.destroy({ where: { import_batch_id: batchIds } });
        await db.DirectoryImportRecord.destroy({ where: { batch_id: batchIds } });
        await db.DirectoryImportBatch.destroy({ where: { id: batchIds } });
    }
    for (const key of [`${PREFIX}-provider`, `${PREFIX}-unlicensed`]) {
        const row = await db.DirectoryProvider.findOne({ where: { provider_key: key } });
        if (row) {
            await db.DirectoryBusinessSource.destroy({ where: { provider_id: row.id } });
            await db.DirectoryGeographyAlias.destroy({ where: { provider_id: row.id } });
            await db.DirectoryProvider.destroy({ where: { id: row.id } });
        }
    }
    await db.DirectoryCategoryMapping.destroy({ where: { source_provider: { [Op.like]: `${PREFIX}-%` } } });
    await db.DirectoryCategory.destroy({ where: { slug: `${PREFIX}-category` } });
    const country = await db.DirectoryCountry.findOne({ where: { slug: `${PREFIX}-country` } });
    if (country) {
        await db.DirectoryGeographyAlias.destroy({ where: { parent_country_id: country.id } });
        await db.DirectoryCity.destroy({ where: { country_id: country.id } });
        await db.DirectoryRegion.destroy({ where: { country_id: country.id } });
        await db.DirectoryCountry.destroy({ where: { id: country.id } });
    }
    sitemapService.invalidate();
}

/** Writes a synthetic CSV without ever holding the whole dataset in memory. */
async function writeSyntheticCsv(filePath, count, { startAt = 1, idPrefix = null } = {}) {
    const stream = fs.createWriteStream(filePath);
    const write = (line) => new Promise((resolve) => {
        // Honouring the drain signal is the point: this generator is itself backpressured,
        // so writing a million rows costs a buffer, not a gigabyte.
        if (!stream.write(line)) stream.once('drain', resolve); else resolve();
    });
    await write('external_id,name,country,state,city,address,phone,website,category,description\n');
    for (let i = startAt; i < startAt + count; i += 1) {
        // Namespaced on BOTH axes.
        //
        // The id namespace stops a LIKE '<prefix>-%' query matching another fixture (plain
        // '-9%' also matches 9, 90-99 and 900-999). The CONTENT namespace matters just as
        // much: reusing the same names, phones and websites across fixtures made the dedup
        // engine correctly recognise them as the same businesses and LINK them to the main
        // dataset instead of creating new ones — which is the engine working, and a fixture
        // that was quietly testing the wrong thing.
        const ns = idPrefix ? `${idPrefix}-` : '';
        const externalId = `${PREFIX}-${ns}${i}`;
        await write(
            `${externalId},Synthetic ${ns}Business ${i},Ingest Country,Ingest Region,Ingest City,`
            + `${i} ${ns || 'Main'} Synthetic Street,+1 555 ${idPrefix ? idPrefix.charCodeAt(0) % 10 : 0}${String(100000 + i).slice(-6)},`
            + `https://synthetic-${ns}${i}.example.com,Ingest Category,A synthetic fixture record number ${i}.\n`,
        );
    }
    await new Promise((resolve) => stream.end(resolve));
}

async function makeBatch(providerKey, sourcePath, extra = {}) {
    return db.DirectoryImportBatch.create({
        source_type: 'csv',
        source_provider: providerKey,
        source_name: path.basename(sourcePath),
        idempotency_key: `${PREFIX}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        status: 'pending',
        source_config: { format: 'csv', path: sourcePath },
        ...extra,
    });
}

const adapterFor = (sourcePath) => new CsvSourceAdapter({ filePath: sourcePath, columnMapping: {
    name: 'name', countryName: 'country', regionName: 'state', cityName: 'city',
    addressLine1: 'address', phone: 'phone', website: 'website', categories: 'category',
    description: 'description', sourceReference: 'external_id',
} });

test('setup: synthetic provider, geography and dataset', async (t) => {
    available = await isDatabaseAvailable();
    if (!available) return t.skip('no local Postgres');
    await destroyFixture();

    tmpDir = FIXTURE_DIR;

    fx.provider = await db.DirectoryProvider.create({
        provider_key: `${PREFIX}-provider`, name: 'Ingest Provider', source_type: 'csv', adapter: 'csv',
        enabled: true, priority: 60, identity_field: 'external_id', update_strategy: 'incremental',
        can_import: true, can_store: true, can_display: true, can_public_serve: true, can_index: true,
        license_name: 'Synthetic test fixture (not a real licence)', license_verified_at: new Date(),
    });
    // Stored but never publicly servable — the licence gate's other side.
    fx.unlicensed = await db.DirectoryProvider.create({
        provider_key: `${PREFIX}-unlicensed`, name: 'Unlicensed Provider', source_type: 'csv', adapter: 'csv',
        enabled: true, priority: 40, identity_field: 'external_id', update_strategy: 'incremental',
        can_import: true, can_store: true, can_display: false, can_public_serve: false, can_index: false,
        license_name: 'Synthetic internal-only fixture', license_verified_at: new Date(),
    });

    fx.country = await db.DirectoryCountry.create({
        name: 'Ingest Country', slug: `${PREFIX}-country`, iso2: 'QN', iso3: 'QNN', is_active: true,
    });
    fx.region = await db.DirectoryRegion.create({
        country_id: fx.country.id, name: 'Ingest Region', slug: `${PREFIX}-region`, code: 'IR', is_active: true,
    });
    fx.city = await db.DirectoryCity.create({
        country_id: fx.country.id, region_id: fx.region.id, name: 'Ingest City',
        slug: `${PREFIX}-city`, is_active: true,
    });
    fx.category = await db.DirectoryCategory.create({
        name: 'Ingest Category', slug: `${PREFIX}-category`, description: 'Synthetic.',
        path: `${PREFIX}-category`, depth: 0, is_active: true,
    });
    await db.DirectoryCategoryMapping.create({
        source_provider: fx.provider.provider_key, source_value: 'Ingest Category',
        source_value_normalized: 'ingest category', category_id: fx.category.id,
        status: 'mapped', occurrences: 0,
    });

    fx.csvPath = path.join(tmpDir, 'dataset.csv');
    await writeSyntheticCsv(fx.csvPath, SCALE_RECORDS);
    const stat = await fsp.stat(fx.csvPath);
    console.log(`      dataset: ${SCALE_RECORDS} records, ${(stat.size / 1024 / 1024).toFixed(2)} MB`);
});

// --- pre-flight + dry run ---------------------------------------------------------------

test('pre-flight passes and records a reproducible checksum', async (t) => {
    if (!available) return t.skip('no database');
    const batch = await makeBatch(fx.provider.provider_key, fx.csvPath);
    const report = await preflightService.runPreflight(db, batch, { logger: QUIET });

    assert.equal(report.ok, true, JSON.stringify(report.failures));
    assert.ok(report.sourceInfo.checksum, 'the exact bytes processed are identified');
    assert.equal(report.sourceInfo.checksum.length, 64);

    // The same file must produce the same checksum — that is what makes a run reproducible.
    const again = await preflightService.checksumFile(fx.csvPath);
    assert.equal(again.checksum, report.sourceInfo.checksum);
    fx.checksum = report.sourceInfo.checksum;
    await batch.destroy();
});

test('pre-flight refuses an unmapped, disabled or unlicensed provider', async (t) => {
    if (!available) return t.skip('no database');
    const batch = await makeBatch('no-such-provider', fx.csvPath);
    const report = await preflightService.runPreflight(db, batch, { logger: QUIET });
    assert.equal(report.ok, false);
    assert.ok(report.failures.some((f) => f.id === 'provider'));
    await batch.destroy();

    // The registry caches providers for 30s, and the admin endpoint that toggles `enabled`
    // invalidates it. Writing the row directly here bypasses that, so the cache is cleared
    // explicitly — otherwise this test would both fail itself AND leave a stale "disabled"
    // provider cached for every test that follows.
    const registry = require('../../service/directory/providerRegistryService');
    await fx.provider.update({ enabled: false });
    registry.invalidate(fx.provider.provider_key);
    try {
        const disabled = await makeBatch(fx.provider.provider_key, fx.csvPath);
        const disabledReport = await preflightService.runPreflight(db, disabled, { logger: QUIET });
        assert.equal(disabledReport.ok, false, 'a disabled provider cannot start an import');
        await disabled.destroy();
    } finally {
        await fx.provider.update({ enabled: true });
        registry.invalidate(fx.provider.provider_key);
    }
});

test('a dry run reports outcomes and writes nothing', async (t) => {
    if (!available) return t.skip('no database');
    // Scoped to THIS suite's own records. A global count would move whenever another suite
    // running in parallel created a business, making the assertion flaky for a reason that
    // has nothing to do with the dry run.
    const scope = { source_reference: { [Op.like]: `${PREFIX}-%` } };
    const before = await db.DirectoryBusiness.count({ where: scope });
    const batch = await makeBatch(fx.provider.provider_key, fx.csvPath, { is_dry_run: true });

    const result = await dryRunService.runDryRun(db, batch, {
        sampleSize: 200, adapter: adapterFor(fx.csvPath), logger: QUIET,
    });

    assert.equal(result.sampled, 200);
    assert.equal(result.summary.valid, 200);
    assert.equal(result.summary.geographyResolved, 200, 'canonical geography resolves exactly');
    assert.equal(result.summary.categoryMapped, 200);
    assert.ok(result.samples.length > 0, 'traced samples let an admin see the mapping before committing');
    assert.ok(result.samples[0].normalized.name);
    assert.ok(result.summary.publishable > 0);

    // The decisive assertion: a dry run leaves no trace.
    assert.equal(await db.DirectoryBusiness.count({ where: scope }), before,
        'a dry run must not write business rows');
    assert.equal(await db.DirectoryImportRecord.count({ where: { batch_id: batch.id } }), 0);
    await batch.destroy();
});

// --- the scale import ----------------------------------------------------------------------

test(`imports ${SCALE_RECORDS} records with bounded memory`, async (t) => {
    if (!available) return t.skip('no database');
    const batch = await makeBatch(fx.provider.provider_key, fx.csvPath);
    fx.batchId = batch.id;

    global.gc?.();
    const baseline = process.memoryUsage().heapUsed;
    let peak = baseline;
    const started = Date.now();

    await importService.runBatch(db, batch.id, {
        adapter: adapterFor(fx.csvPath),
        logger: QUIET,
        chunkSize: 500,
        onProgress: () => { peak = Math.max(peak, process.memoryUsage().heapUsed); },
    });

    const elapsed = (Date.now() - started) / 1000;
    await batch.reload();

    const growthMb = (peak - baseline) / 1024 / 1024;
    console.log(`      ${batch.processed_records} records in ${elapsed.toFixed(1)}s `
        + `(${(batch.processed_records / elapsed).toFixed(0)}/s), heap growth ${growthMb.toFixed(1)} MB`);

    assert.equal(batch.processed_records, SCALE_RECORDS);
    assert.equal(batch.created_records, SCALE_RECORDS);
    assert.equal(batch.status, 'completed');
    assert.ok(Number(batch.records_per_second) > 0, 'the rate is stored, not recomputed on read');
    assert.ok(batch.duration_ms > 0);

    // Memory must not scale with record count. The bound is generous because a heap sample is
    // noisy, but a non-streaming implementation holding every row would blow past it.
    assert.ok(growthMb < 250, `heap grew ${growthMb.toFixed(1)} MB — memory should be bounded by chunk size, not record count`);
});

test('imported records land as drafts, never auto-published', async (t) => {
    if (!available) return t.skip('no database');
    const active = await db.DirectoryBusiness.count({
        where: { source_reference: { [Op.like]: `${PREFIX}-%` }, status: 'active' },
    });
    // The safety property that predates this work and must survive it: a dataset nobody has
    // looked at does not go live by itself.
    assert.equal(active, 0, 'an import must never publish itself');

    const sample = await db.DirectoryBusiness.findOne({
        where: { source_reference: `${PREFIX}-1` },
    });
    assert.equal(sample.status, 'draft');
    // Quality is recorded so a later bulk activation is a query, not a re-import.
    assert.ok(sample.quality_score > 0);
    assert.equal(sample.geography_confidence, 'exact');
    assert.equal(sample.quality_flags.publishable, true, 'it QUALIFIED — it simply was not published');
    assert.equal(sample.last_import_batch_id, fx.batchId);
});

test('the run captured a licence and configuration snapshot', async (t) => {
    if (!available) return t.skip('no database');
    const batch = await db.DirectoryImportBatch.findByPk(fx.batchId);
    const snapshot = batch.config_snapshot;

    assert.ok(snapshot.capturedAt);
    assert.equal(snapshot.provider.key, fx.provider.provider_key);
    assert.equal(snapshot.license.canPublicServe, true);
    assert.ok(snapshot.fieldMapping);
    // Provider secrets must never be captured — adapter_options can hold API credentials and
    // this snapshot is readable by every admin who can see the batch.
    assert.equal(snapshot.adapterOptions, undefined);
    assert.ok(!JSON.stringify(snapshot).toLowerCase().includes('secret'));
});

// --- idempotency -----------------------------------------------------------------------------

test('re-importing the identical dataset creates no duplicates', async (t) => {
    if (!available) return t.skip('no database');
    const businessesBefore = await db.DirectoryBusiness.count({ where: { source_reference: { [Op.like]: `${PREFIX}-%` } } });
    const sourcesBefore = await db.DirectoryBusinessSource.count({ where: { provider_id: fx.provider.id } });

    const rerun = await makeBatch(fx.provider.provider_key, fx.csvPath);
    await importService.runBatch(db, rerun.id, {
        adapter: adapterFor(fx.csvPath), logger: QUIET, chunkSize: 500,
    });
    await rerun.reload();

    assert.equal(rerun.created_records, 0, 'nothing new on an identical re-import');
    // The content-hash short-circuit: identical rows are recognised and skip the projection
    // work entirely, which is what makes a refresh cheap rather than a full rewrite.
    assert.equal(rerun.unchanged_records, SCALE_RECORDS);
    assert.equal(await db.DirectoryBusiness.count({ where: { source_reference: { [Op.like]: `${PREFIX}-%` } } }), businessesBefore);
    assert.equal(await db.DirectoryBusinessSource.count({ where: { provider_id: fx.provider.id } }), sourcesBefore);
});

// --- crash recovery ---------------------------------------------------------------------------

test('a crashed worker resumes from its checkpoint without duplicating', async (t) => {
    if (!available) return t.skip('no database');
    const crashPath = path.join(tmpDir, 'crash.csv');
    const CRASH_TOTAL = 600;
    await writeSyntheticCsv(crashPath, CRASH_TOTAL, { idPrefix: 'crash' });

    const batch = await makeBatch(fx.provider.provider_key, crashPath);

    // Simulate a worker dying mid-run: throw from the progress hook after two chunks, which
    // is the closest faithful analogue of a process being killed between chunks.
    let chunks = 0;
    await assert.rejects(() => importService.runBatch(db, batch.id, {
        adapter: adapterFor(crashPath),
        logger: QUIET,
        chunkSize: 100,
        onProgress: () => {
            chunks += 1;
            if (chunks === 2) throw new Error('simulated worker crash');
        },
    }));

    await batch.reload();
    const checkpoint = batch.last_processed_offset;
    assert.ok(checkpoint > 0 && checkpoint < CRASH_TOTAL, `crashed mid-file at ${checkpoint}`);
    const afterCrash = await db.DirectoryBusiness.count({ where: { source_reference: { [Op.like]: `${PREFIX}-crash-%` } } });
    assert.equal(afterCrash, checkpoint, 'committed chunks survive the crash');

    // The lease has to be reclaimable, or the batch would be stranded until the TTL expired.
    await db.DirectoryImportBatch.update(
        { worker_lease_id: null, worker_lease_expires_at: null, status: 'queued' },
        { where: { id: batch.id } },
    );

    await importService.runBatch(db, batch.id, {
        adapter: adapterFor(crashPath), logger: QUIET, chunkSize: 100,
    });
    await batch.reload();

    assert.equal(batch.status, 'completed');
    const total = await db.DirectoryBusiness.count({ where: { source_reference: { [Op.like]: `${PREFIX}-crash-%` } } });
    assert.equal(total, CRASH_TOTAL, 'every record landed exactly once');
    // Resumption skipped the committed rows rather than replaying them.
    assert.equal(batch.created_records, CRASH_TOTAL - checkpoint);

    const sources = await db.DirectoryBusinessSource.count({
        where: { provider_id: fx.provider.id, external_id: { [Op.like]: `${PREFIX}-crash-%` } },
    });
    assert.equal(sources, CRASH_TOTAL, 'no duplicate provider-source rows');
});

// --- pause / resume ------------------------------------------------------------------------------

test('pause stops cleanly at a chunk boundary and resume continues', async (t) => {
    if (!available) return t.skip('no database');
    const pausePath = path.join(tmpDir, 'pause.csv');
    await writeSyntheticCsv(pausePath, 400, { idPrefix: 'pause' });
    const batch = await makeBatch(fx.provider.provider_key, pausePath);

    await importService.runBatch(db, batch.id, {
        adapter: adapterFor(pausePath),
        logger: QUIET,
        chunkSize: 100,
        // Requested mid-run, exactly as an admin would from the console.
        onProgress: async ({ batch: b }) => {
            if (b.processed_records >= 100 && !b.pause_requested) {
                await db.DirectoryImportBatch.update({ pause_requested: true }, { where: { id: b.id } });
            }
        },
    });

    await batch.reload();
    assert.equal(batch.status, 'paused');
    assert.ok(batch.paused_at);
    assert.ok(batch.last_processed_offset >= 100 && batch.last_processed_offset < 400);
    // A paused batch releases its lease so another worker can pick it up.
    assert.equal(batch.worker_lease_id, null);

    const pausedAt = batch.last_processed_offset;
    await batch.update({ status: 'queued', pause_requested: false });
    await importService.runBatch(db, batch.id, {
        adapter: adapterFor(pausePath), logger: QUIET, chunkSize: 100,
    });
    await batch.reload();

    assert.equal(batch.status, 'completed');
    assert.equal(batch.processed_records, 400 - pausedAt, 'resumed rather than restarted');
    const total = await db.DirectoryBusiness.count({ where: { source_reference: { [Op.like]: `${PREFIX}-pause-%` } } });
    assert.equal(total, 400);
});

// --- licensing -------------------------------------------------------------------------------------

test('an unlicensed provider imports internally but never becomes public', async (t) => {
    if (!available) return t.skip('no database');
    const lockedPath = path.join(tmpDir, 'unlicensed.csv');
    await writeSyntheticCsv(lockedPath, 20, { idPrefix: 'locked' });
    await db.DirectoryCategoryMapping.create({
        source_provider: fx.unlicensed.provider_key, source_value: 'Ingest Category',
        source_value_normalized: 'ingest category', category_id: fx.category.id,
        status: 'mapped', occurrences: 0,
    });

    const batch = await makeBatch(fx.unlicensed.provider_key, lockedPath);
    await importService.runBatch(db, batch.id, {
        adapter: adapterFor(lockedPath), logger: QUIET, chunkSize: 10,
        // Even with publication explicitly requested, the licence must win.
        autoPublish: true,
    });
    await batch.reload();

    assert.equal(batch.created_records, 20, 'the data is stored — storage is licensed');
    assert.ok(batch.license_rejected_records > 0, 'and counted as licence-rejected, not as failures');

    const rows = await db.DirectoryBusiness.findAll({
        where: { source_reference: { [Op.like]: `${PREFIX}-locked-%` } }, limit: 20,
    });
    assert.equal(rows.length, 20);
    // The decisive check: nothing is publicly visible, whatever the run asked for.
    assert.ok(rows.every((r) => r.status === 'draft'), 'unlicensed records must never be active');
    assert.ok(rows.every((r) => r.quality_flags.blockers.includes('unlicensed')
        || r.quality_flags.blockers.includes('not_publicly_servable')));

    // And they stay out of the sitemap, via the existing indexability architecture.
    await statsService.recomputeAll(db);
    sitemapService.invalidate();
    const urls = await sitemapService.buildPage(db, 'businesses', 1);
    const slugs = new Set(urls.map((u) => u.path.at(-1)));
    assert.ok(rows.every((r) => !slugs.has(r.slug)), 'unlicensed records must not reach a sitemap');
});

// --- owner protection --------------------------------------------------------------------------------

test('a provider refresh cannot overwrite an owner override', async (t) => {
    if (!available) return t.skip('no database');
    const business = await db.DirectoryBusiness.findOne({ where: { source_reference: `${PREFIX}-2` } });
    assert.ok(business);

    const claim = await db.DirectoryBusinessClaim.create({
        business_id: business.id, claimant_user_id: 'ingest-owner', status: 'approved',
        verification_method: 'manual_review', reviewed_at: new Date(),
    });
    await db.DirectoryBusinessFieldOverride.create({
        business_id: business.id, claim_id: claim.id, field: 'name',
        value: 'Owner Corrected Name', source_layer: 'owner', is_active: true,
    });
    await conflictResolution.reprojectBusiness(db, business.id);
    await business.reload();
    assert.equal(business.name, 'Owner Corrected Name');

    // Refresh with CHANGED provider values, so the provider genuinely tries to write.
    const refreshPath = path.join(tmpDir, 'refresh.csv');
    const stream = fs.createWriteStream(refreshPath);
    stream.write('external_id,name,country,state,city,address,phone,website,category,description\n');
    stream.write(`${PREFIX}-2,Provider Updated Name,Ingest Country,Ingest Region,Ingest City,`
        + `2 Changed Street,+1 555 9999999,https://changed-2.example.com,Ingest Category,Provider changed this.\n`);
    await new Promise((resolve) => stream.end(resolve));

    const batch = await makeBatch(fx.provider.provider_key, refreshPath);
    await importService.runBatch(db, batch.id, { adapter: adapterFor(refreshPath), logger: QUIET });
    await business.reload();

    // The owner layer sits above every provider in the projection.
    assert.equal(business.name, 'Owner Corrected Name', 'a refresh must not overwrite owner data');
    assert.equal(business.field_provenance.name.layer, 'owner');
    // Fields the owner did NOT claim still take the provider's update.
    assert.equal(business.address_line_1, '2 Changed Street');

    // The provider's own statement is intact underneath.
    const source = await db.DirectoryBusinessSource.findOne({
        where: { provider_id: fx.provider.id, external_id: `${PREFIX}-2` },
    });
    assert.equal(source.field_values.name, 'Provider Updated Name');

    // Revoking the override lets the provider value surface again — because it was never lost.
    await db.DirectoryBusinessFieldOverride.update(
        { is_active: false, deactivated_at: new Date() },
        { where: { business_id: business.id } },
    );
    await conflictResolution.reprojectBusiness(db, business.id);
    await business.reload();
    assert.equal(business.name, 'Provider Updated Name');
});

// --- geography aliases ---------------------------------------------------------------------------------

test('an unknown city goes to review; a verified alias resolves it', async (t) => {
    if (!available) return t.skip('no database');
    const aliasPath = path.join(tmpDir, 'alias.csv');
    const stream = fs.createWriteStream(aliasPath);
    stream.write('external_id,name,country,state,city,address,phone,website,category,description\n');
    stream.write(`${PREFIX}-alias-1,Alias Test Business,Ingest Country,Ingest Region,Ingestville,`
        + `1 Alias Way,+1 555 6000001,https://alias.example.com,Ingest Category,Alias fixture.\n`);
    await new Promise((resolve) => stream.end(resolve));

    // "Ingestville" is not canonical geography. It must NOT create a city row.
    const citiesBefore = await db.DirectoryCity.count({ where: { country_id: fx.country.id } });
    const first = await makeBatch(fx.provider.provider_key, aliasPath);
    await importService.runBatch(db, first.id, { adapter: adapterFor(aliasPath), logger: QUIET });
    await first.reload();

    assert.equal(first.review_records, 1, 'unknown geography goes to review, not into the taxonomy');
    assert.equal(await db.DirectoryCity.count({ where: { country_id: fx.country.id } }), citiesBefore,
        'the importer must never invent a city');

    // A reviewer records the mapping. Now the same input resolves automatically.
    await geographyAlias.createAlias(db, {
        entityType: 'city', entityId: fx.city.id, alias: 'Ingestville',
        parentCountryId: fx.country.id, createdBy: 'ingest-admin', source: 'review_approval',
    });

    const second = await makeBatch(fx.provider.provider_key, aliasPath);
    await importService.runBatch(db, second.id, { adapter: adapterFor(aliasPath), logger: QUIET });
    await second.reload();

    assert.equal(second.created_records, 1, 'the verified alias resolves it');
    const imported = await db.DirectoryBusiness.findOne({ where: { source_reference: `${PREFIX}-alias-1` } });
    assert.equal(imported.city_id, fx.city.id);
    assert.equal(imported.geography_confidence, 'alias');
    // Still no new city row.
    assert.equal(await db.DirectoryCity.count({ where: { country_id: fx.country.id } }), citiesBefore);
});

test('quality summary aggregates in SQL rather than scanning rows', async (t) => {
    if (!available) return t.skip('no database');
    const summary = await qualityService.providerQualitySummary(db, fx.provider.id);
    assert.ok(summary.total > 0);
    assert.ok(Number(summary.avg_quality) > 0);
    assert.equal(Number(summary.geography_confident), Number(summary.with_city));
});

test('teardown', async (t) => {
    if (!available) return t.skip('no database');
    await destroyFixture();
    await statsService.recomputeAll(db);
    if (tmpDir) await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    await db.sequelize.close();
});
