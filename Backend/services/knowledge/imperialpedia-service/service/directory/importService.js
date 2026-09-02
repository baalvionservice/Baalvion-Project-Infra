'use strict';

const crypto = require('crypto');
const businessService = require('./businessService');
const statsService = require('./statsService');
const sitemapService = require('./sitemapService');
const duplicateDetection = require('./duplicateDetectionService');
const categoryMapping = require('./categoryMappingService');
const conflictResolution = require('./conflictResolutionService');
const providerRegistry = require('./providerRegistryService');
const { GeographyCache, resolveLocation, STATUS_RESOLVED } = require('./locationResolverService');
const { AliasCache } = require('./geographyAliasService');
const quality = require('./qualityService');
const lease = require('./importLeaseService');
const preflight = require('./importPreflightService');
const { createAdapterForBatch } = require('./importSourceService');
const { SourceAdapter, mapRow } = require('./adapters/sourceAdapter');
const { deriveBusinessFields } = require('./normalizationService');

// THE canonical import pipeline. Every provider and every format enters here:
//
//   source -> adapter -> normalized record -> validation -> location -> categories
//          -> deduplication -> business + business_source -> canonical projection
//
// There is exactly one runBatch. There is no providerAImportService. Provider-specific
// behaviour lives in the provider ROW (field mapping, priority, licence) or, when genuinely
// different, in an adapter class — never in a branch here.
//
// Read from env rather than config/appConfig: that module boots the service's security
// guards, which would make this pure data pipeline impossible to unit-test.
const DEFAULT_CHUNK_SIZE = Number(process.env.DIRECTORY_IMPORT_CHUNK_SIZE || 500);
const MAX_ATTEMPTS = Number(process.env.DIRECTORY_IMPORT_MAX_ATTEMPTS || 3);

const FAILURE = {
    PARSE: 'parse_error',
    MISSING_NAME: 'missing_name',
    MISSING_EXTERNAL_ID: 'missing_external_id',
    LOCATION_UNRESOLVED: 'location_unresolved',
    LOCATION_AMBIGUOUS: 'location_ambiguous',
    OUT_OF_SCOPE: 'out_of_scope',
    VALIDATION: 'validation_error',
    WRITE_FAILED: 'write_failed',
};

// In-memory source for tests and small programmatic imports. Extends SourceAdapter so it
// satisfies exactly the contract the pipeline expects.
class ArraySource extends SourceAdapter {
    constructor(records, { columnMapping = {} } = {}) {
        super({ columnMapping });
        this.rows = records;
    }

    async *rawRows() {
        let i = 0;
        for (const raw of this.rows) {
            i += 1;
            yield { rowNumber: i, raw };
        }
    }
}

function makeIdempotencyKey(sourceType, sourceName, salt = '') {
    return crypto.createHash('sha256').update(`${sourceType}:${sourceName}:${salt}`).digest('hex').slice(0, 120);
}

function validateRecord(normalized, { requireExternalId = false } = {}) {
    if (!normalized || normalized.__parse_error) {
        return { code: FAILURE.PARSE, message: `Unparseable row: ${normalized?.__parse_error || 'unknown'}` };
    }
    if (!normalized.name || !String(normalized.name).trim()) {
        return { code: FAILURE.MISSING_NAME, message: 'Missing business name' };
    }
    // Without a stable id there is no identity, so a re-import would duplicate the record.
    if (requireExternalId && !normalized.sourceReference) {
        return { code: FAILURE.MISSING_EXTERNAL_ID, message: "Missing the provider's identity field" };
    }
    if (!normalized.countryName && !normalized.countryCode && !normalized.cityName) {
        return { code: FAILURE.VALIDATION, message: 'No resolvable geographic context (country or city required)' };
    }
    if (normalized.latitude !== null && (normalized.latitude < -90 || normalized.latitude > 90)) {
        return { code: FAILURE.VALIDATION, message: `Latitude out of range: ${normalized.latitude}` };
    }
    if (normalized.longitude !== null && (normalized.longitude < -180 || normalized.longitude > 180)) {
        return { code: FAILURE.VALIDATION, message: `Longitude out of range: ${normalized.longitude}` };
    }
    return null;
}

async function upsertRecordRow(db, batch, row, fields, transaction, { firstPass = false } = {}) {
    // On a first pass every row is new, so findOrCreate's SELECT can only ever miss — one
    // wasted query per record. A retry or a resume still uses findOrCreate, because there the
    // row genuinely may exist and the attempt counter must survive.
    if (firstPass) {
        try {
            return await db.DirectoryImportRecord.create({
                batch_id: batch.id,
                row_number: row.rowNumber,
                external_id: row.sourceReference || null,
                raw_payload: row.raw || {},
                attempts: 1,
                ...fields,
            }, { transaction });
        } catch (err) {
            // The (batch, row) unique constraint fired: this row HAS been seen, so fall
            // through to the upsert path rather than losing the record.
            if (err.name !== 'SequelizeUniqueConstraintError') throw err;
        }
    }
    const [record, created] = await db.DirectoryImportRecord.findOrCreate({
        where: { batch_id: batch.id, row_number: row.rowNumber },
        defaults: {
            batch_id: batch.id,
            row_number: row.rowNumber,
            external_id: row.sourceReference || null,
            raw_payload: row.raw || {},
            attempts: 1,
            ...fields,
        },
        transaction,
    });
    if (!created) await record.update({ ...fields, attempts: record.attempts + 1 }, { transaction });
    return record;
}

/** The provider's contribution to the canonical row, extracted from a normalized record. */
function toFieldValues(normalized) {
    return {
        name: normalized.name,
        legal_name: normalized.legalName,
        description: normalized.description,
        short_description: normalized.shortDescription,
        website: normalized.website,
        email: normalized.email,
        phone: normalized.phone,
        address_line_1: normalized.addressLine1,
        address_line_2: normalized.addressLine2,
        postal_code: normalized.postalCode,
        latitude: normalized.latitude,
        longitude: normalized.longitude,
    };
}

/**
 * Decides whether a new source describes a business we already hold.
 *
 * high   -> link this source onto the existing business (one public listing, many sources)
 * medium -> create a separate business AND a DuplicateCandidate for a human
 * low    -> create a separate business
 *
 * Linking is the multi-provider answer: three providers describing one restaurant must not
 * become three public listings, but an uncertain match must never be merged automatically.
 */
async function classifyAgainstExisting(db, probe, { transaction = null } = {}) {
    const candidates = await duplicateDetection.findCandidates(db, probe, { transaction });
    if (!candidates.length) return { action: 'create', match: null, scored: null };

    let best = null;
    for (const candidate of candidates) {
        const scored = duplicateDetection.scorePair(probe, candidate);
        if (!best || scored.confidence > best.scored.confidence) best = { candidate, scored };
    }
    if (!best) return { action: 'create', match: null, scored: null };

    if (best.scored.band === duplicateDetection.BAND_AUTO) {
        return { action: 'link', match: best.candidate, scored: best.scored };
    }
    if (best.scored.band === duplicateDetection.BAND_REVIEW) {
        return { action: 'create_with_candidate', match: best.candidate, scored: best.scored };
    }
    return { action: 'create', match: null, scored: null };
}

/**
 * Processes one normalized record end to end, in its own transaction.
 * Outcomes: created | updated | unchanged | linked | skipped | failed | needs_review
 */
/**
 * Opens a transaction, or a SAVEPOINT inside one the caller already holds.
 *
 * This is what lets a whole chunk share one transaction while a single bad record still rolls
 * back alone. Without it the choice would be one transaction per record — correct but paying
 * a BEGIN/COMMIT round-trip and a WAL flush on every row — or one transaction per chunk with
 * no isolation, where one malformed record discards 499 good ones.
 */
const inTransaction = (db, outer, fn) => (outer
    ? db.sequelize.transaction({ transaction: outer }, fn)
    : db.sequelize.transaction(fn));

async function processRecord(db, batch, row, ctx) {
    const {
        geoCache, aliasCache = null, provider, permissions = null, logger,
        overrideLocation = null, outerTransaction = null,
    } = ctx;
    const normalized = row.normalized;

    const invalid = validateRecord(normalized, { requireExternalId: true });
    if (invalid) {
        await inTransaction(db, outerTransaction, (t) => upsertRecordRow(db, batch, row, {
            status: 'failed', failure_code: invalid.code, error_message: invalid.message,
            normalized_payload: normalized || null,
        }, t));
        return 'failed';
    }

    // ---- location ---------------------------------------------------------------------
    // A reviewer-approved location bypasses the resolver: their decision IS the answer, and
    // re-resolving would only reproduce the ambiguity that sent it to review.
    const location = overrideLocation || await resolveLocation(geoCache, normalized, {
        // Verified aliases resolve before anything fuzzy is attempted.
        aliasCache,
        scopeCountryId: batch.scope_country_id || null,
        scopeCityId: batch.scope_city_id || null,
    });

    // Cached for createBusiness's fast path — the same country row on every record of a
    // geographically coherent batch.
    if (location.countryId && ctx.countryCache && !ctx.countryCache.has(location.countryId)) {
        ctx.countryCache.set(location.countryId, await db.DirectoryCountry.findByPk(location.countryId));
    }

    if (location.status !== STATUS_RESOLVED || !location.countryId) {
        const outOfScope = /outside the batch scope/i.test(location.reason || '');
        const code = outOfScope
            ? FAILURE.OUT_OF_SCOPE
            : (location.status === 'ambiguous' ? FAILURE.LOCATION_AMBIGUOUS : FAILURE.LOCATION_UNRESOLVED);

        await inTransaction(db, outerTransaction, async (t) => {
            const record = await upsertRecordRow(db, batch, row, {
                status: outOfScope ? 'skipped' : 'needs_review',
                failure_code: code,
                error_message: location.reason,
                normalized_payload: normalized,
            }, t);
            if (!outOfScope) {
                await db.DirectoryLocationReview.create({
                    import_batch_id: batch.id,
                    import_record_id: record.id,
                    source_country: normalized.countryName || normalized.countryCode || null,
                    source_region: normalized.regionName || null,
                    source_city: normalized.cityName || null,
                    source_locality: normalized.localityName || null,
                    candidate_country_id: location.countryId,
                    candidate_region_id: location.regionId,
                    candidate_city_id: location.cityId,
                    alternatives: location.alternatives || [],
                    confidence_score: location.confidence || 0,
                    reason: (location.reason || '').slice(0, 255),
                    status: 'pending',
                }, { transaction: t });
            }
        });
        return outOfScope ? 'skipped' : 'needs_review';
    }

    // ---- categories -------------------------------------------------------------------
    // Cached for the run. A provider's category vocabulary is small and repeats on nearly
    // every row, so resolving it per record was one query per record for an answer that had
    // not changed. Keyed on the raw values, so a genuinely new one still resolves.
    const categoryKey = JSON.stringify(normalized.categories || []);
    let categoryResult = ctx.categoryCache?.get(categoryKey);
    if (!categoryResult) {
        categoryResult = await categoryMapping.resolveCategories(db, provider.provider_key, normalized.categories);
        ctx.categoryCache?.set(categoryKey, categoryResult);
    }
    if (categoryResult.unmapped.length) {
        await categoryMapping.recordUnmapped(db, provider.provider_key, categoryResult.unmapped).catch((err) => {
            logger.warn?.(`[import ${batch.id}] could not record unmapped categories: ${err.message}`);
        });
    }

    const fieldValues = toFieldValues(normalized);
    const hash = conflictResolution.contentHash(fieldValues);
    const geographyMethod = location.method || (location.status === STATUS_RESOLVED ? 'exact' : 'unresolved');
    let outcome = 'created';
    let businessId = null;
    // True only when this record created a brand-new business holding exactly one source.
    let createdFresh = false;

    // Quality is evaluated BEFORE the write so the record lands in the right state first time,
    // rather than being published and then demoted. `permissions` is the provider's licence:
    // an unlicensed record can still be stored, but never in a publicly visible state.
    const scored = quality.score({
        fieldValues,
        geographyMethod,
        countryId: location.countryId,
        categoryIds: categoryResult.categoryIds,
        permissions,
        duplicateBand: null,
    });
    const publication = quality.publicationDecision(scored, {
        threshold: ctx.qualityThreshold ?? 50,
        // OPT-IN, and deliberately so. An import never publishes itself: a dataset that goes
        // live the moment it lands is one nobody has looked at, and the whole point of the
        // dry run and the quality score is that somebody decides first. `publishable` in the
        // quality flags records that the record WOULD qualify, so a later bulk activation is
        // a cheap query rather than a re-import.
        autoPublish: ctx.autoPublish === true,
    });

    await inTransaction(db, outerTransaction, async (t) => {
        // ---- identity: (provider, externalId), never externalId alone ------------------
        const existingSource = await db.DirectoryBusinessSource.findOne({
            where: { provider_id: provider.id, external_id: String(normalized.sourceReference) },
            transaction: t,
        });

        if (existingSource) {
            businessId = existingSource.business_id;
            // Unchanged since last time: touch freshness only. On a 100k-row refresh where
            // most rows are identical, this is the difference between a cheap pass and a full
            // rewrite of the table.
            if (existingSource.content_hash === hash) {
                await existingSource.update({
                    last_seen_at: new Date(), last_import_batch_id: batch.id, status: 'active',
                }, { transaction: t });
                await upsertRecordRow(db, batch, row, {
                    status: 'skipped', failure_code: null, error_message: null,
                    business_id: businessId, normalized_payload: normalized,
                }, t);
                outcome = 'unchanged';
                return;
            }

            await existingSource.update({
                field_values: fieldValues,
                raw_payload: row.raw || null,
                content_hash: hash,
                last_seen_at: new Date(),
                last_import_batch_id: batch.id,
                status: 'active',
            }, { transaction: t });

            const business = await db.DirectoryBusiness.findByPk(businessId, { transaction: t });
            // Location and categories still come from this provider's statement.
            await business.update({
                country_id: location.countryId,
                region_id: location.regionId,
                city_id: location.cityId,
                locality_id: location.localityId,
            }, { transaction: t });
            if (categoryResult.categoryIds.length) {
                await businessService.syncCategories(db, business, categoryResult.categoryIds, { transaction: t });
            }
            outcome = 'updated';
        } else {
            // ---- new source: does it describe a business we already hold? ---------------
            const derived = deriveBusinessFields({ ...fieldValues, city_id: location.cityId }, {});
            const probe = {
                ...fieldValues,
                ...derived,
                city_id: location.cityId,
                country_id: location.countryId,
            };
            const classification = await classifyAgainstExisting(db, probe, { transaction: t });

            let business;
            if (classification.action === 'link') {
                // Same real business, different provider: attach a source rather than
                // creating a second public listing.
                business = classification.match;
                outcome = 'linked';
                logger.info?.(`[import ${batch.id}] row ${row.rowNumber}: linked to existing business ${business.id} (confidence ${classification.scored.confidence})`);
            } else {
                createdFresh = true;
                business = await businessService.createBusiness(db, {
                    ...fieldValues,
                    country_id: location.countryId,
                    region_id: location.regionId,
                    city_id: location.cityId,
                    locality_id: location.localityId,
                    category_ids: categoryResult.categoryIds,
                    source_type: batch.source_type,
                    source_provider: provider.provider_key,
                    source_reference: String(normalized.sourceReference),
                    // Publication is the quality gate's decision, not the importer's default.
                    // A record that cannot be trusted, cannot be placed, or cannot legally be
                    // shown lands as a draft rather than going live and being wrong in public.
                    status: publication.status,
                }, {
                    transaction: t,
                    runDuplicateCheck: false,
                    // Geography was already resolved AND validated by the resolver, which
                    // found the city inside this country and region. Re-proving it per record
                    // was three redundant queries on every row.
                    resolvedCountry: ctx.countryCache?.get(location.countryId) || null,
                    // The ids came from directory_category_mappings, which holds a foreign
                    // key to directory_categories — they exist by construction.
                    preValidatedCategories: true,
                });
                outcome = 'created';
            }
            businessId = business.id;

            await db.DirectoryBusinessSource.create({
                business_id: business.id,
                provider_id: provider.id,
                external_id: String(normalized.sourceReference),
                field_values: fieldValues,
                raw_payload: row.raw || null,
                content_hash: hash,
                first_import_batch_id: batch.id,
                last_import_batch_id: batch.id,
                first_seen_at: new Date(),
                last_seen_at: new Date(),
                status: 'active',
            }, { transaction: t });

            if (classification.action === 'create_with_candidate') {
                // Uncertain: both rows stay, and a human decides.
                await db.DirectoryDuplicateCandidate.findOrCreate({
                    where: { business_id: business.id, candidate_id: classification.match.id },
                    defaults: {
                        business_id: business.id,
                        candidate_id: classification.match.id,
                        confidence: classification.scored.confidence,
                        signals: classification.scored.signals,
                        status: 'pending',
                    },
                    transaction: t,
                });
            }

            if (classification.action === 'link' && categoryResult.categoryIds.length) {
                const existing = await business.getCategories({ transaction: t });
                const merged = [...new Set([...existing.map((c) => c.id), ...categoryResult.categoryIds])];
                await businessService.syncCategories(db, business, merged, { transaction: t });
            }
        }

        // Quality, geography confidence and provenance in ONE write rather than an update
        // followed by a projection that rewrites the same row.
        const qualityPatch = {
            quality_score: scored.score,
            quality_flags: {
                missing: scored.missing,
                blockers: scored.blockers,
                decision: publication.reason,
                // Whether it CLEARED the bar, independently of whether this run published it.
                // Lets an operator activate everything eligible later without re-importing.
                publishable: publication.publishable,
            },
            geography_confidence: geographyMethod,
            last_import_batch_id: batch.id,
        };

        if (createdFresh) {
            // A brand-new business with exactly ONE source and no owner overrides: the
            // canonical projection is by definition that source's values — which are the
            // values just written. Re-deriving them costs five queries (load sources, load
            // business, load country, recompute, update) to arrive at the row already there.
            //
            // Provenance is the one thing the projection would have produced that the create
            // did not, so it is written directly: every populated field came from this
            // provider, which is exactly what one source means.
            const provenance = {};
            for (const [field, value] of Object.entries(fieldValues)) {
                if (value !== null && value !== undefined && value !== '') {
                    provenance[field] = {
                        layer: 'provider',
                        providerId: provider.id,
                        providerKey: provider.provider_key,
                    };
                }
            }
            await db.DirectoryBusiness.update({
                ...qualityPatch,
                field_provenance: provenance,
                // The projection would also have set these, and they are NOT cosmetic:
                // primary_provider_id is what the licence gate reads to decide whether a
                // business may be displayed, served publicly or indexed at all. With one
                // source, the primary provider is that source's provider by definition.
                primary_provider_id: provider.id,
                source_provider: provider.provider_key,
            }, { where: { id: businessId }, transaction: t });
        } else {
            await db.DirectoryBusiness.update(qualityPatch, { where: { id: businessId }, transaction: t });
            // Several sources, or a business that may carry owner overrides: recomputed from
            // ALL of them by precedence, so the result never depends on which provider
            // imported last and an owner's corrections survive a refresh.
            await conflictResolution.reprojectBusiness(db, businessId, { transaction: t });
        }

        await upsertRecordRow(db, batch, row, {
            status: outcome === 'linked' ? 'updated' : (outcome === 'created' ? 'created' : 'updated'),
            failure_code: null,
            error_message: null,
            business_id: businessId,
            normalized_payload: normalized,
        }, t, { firstPass: ctx.firstPass === true });
    });

    // Carried out of band so the caller can count licence and quality rejections without
    // re-deriving them. The record still imported — it simply is not publicly visible.
    processRecord.lastDecision = publication;
    return outcome;
}

function emptyCounters() {
    return {
        created: 0, updated: 0, linked: 0, unchanged: 0, skipped: 0, failed: 0,
        needs_review: 0, duplicate: 0, processed: 0,
        // Imported but not publicly visible. Deliberately distinct from `failed`: the record
        // landed fine, it simply is not allowed to be shown (licence) or is not good enough
        // yet (quality). Conflating them would hide a licence misconfiguration as "errors".
        license_rejected: 0, quality_rejected: 0,
    };
}

async function persistCounters(batch, counters, extra = {}) {
    await batch.update({
        processed_records: counters.processed,
        created_records: counters.created,
        // A linked source updates an existing business, so it counts as an update.
        updated_records: counters.updated + counters.linked,
        unchanged_records: counters.unchanged,
        skipped_records: counters.skipped + counters.unchanged,
        failed_records: counters.failed,
        review_records: counters.needs_review,
        duplicate_records: counters.duplicate,
        successful_records: counters.created + counters.updated + counters.linked + counters.unchanged,
        license_rejected_records: counters.license_rejected,
        quality_rejected_records: counters.quality_rejected,
        geography_review_records: counters.needs_review,
        ...extra,
    });
}

/**
 * Marks sources this provider did NOT send in a snapshot batch.
 *
 * Only ever runs for `is_snapshot` batches on a `snapshot` provider: absence in a delta feed
 * means nothing at all. Even then the rows are FLAGGED, never deleted — a provider dropping a
 * record is not authority to destroy a business that other providers may also describe.
 */
async function reconcileSnapshot(db, batch, provider, logger) {
    if (!batch.is_snapshot || provider.update_strategy !== 'snapshot') return 0;
    const { Op } = require('sequelize');
    const [affected] = await db.DirectoryBusinessSource.update(
        { status: 'missing_in_latest' },
        {
            where: {
                provider_id: provider.id,
                status: 'active',
                [Op.or]: [
                    { last_import_batch_id: { [Op.ne]: batch.id } },
                    { last_import_batch_id: null },
                ],
            },
        },
    );
    if (affected) logger.info?.(`[import ${batch.id}] snapshot reconciliation flagged ${affected} source(s) as missing_in_latest`);
    return affected;
}

/**
 * @param db       models
 * @param batchId  the only thing a queue job carries
 */
async function runBatch(db, batchId, {
    adapter = null, logger = console, onProgress = null, chunkSize = DEFAULT_CHUNK_SIZE,
    leaseId = null, autoPublish = false, qualityThreshold = 50, runPreflight = true,
} = {}) {
    const batch = await db.DirectoryImportBatch.findByPk(batchId);
    if (!batch) throw new Error(`Import batch ${batchId} not found`);

    if (db.DirectoryImportBatch.TERMINAL_STATUSES.includes(batch.status)) {
        logger.info?.(`[import ${batch.id}] already ${batch.status} — nothing to do`);
        return batch;
    }
    // A stale lease from a previous run of THIS batch is cleared before claiming, so a
    // cancelled-then-resumed batch is not blocked by its own past worker.
    if (batch.worker_lease_expires_at && batch.worker_lease_expires_at < new Date()) {
        await batch.update({ worker_lease_id: null, worker_lease_expires_at: null });
    }

    // Claim the batch before touching anything. Two workers on one batch would double-process
    // the same rows: the (provider, external_id) unique index would stop duplicate SOURCES,
    // but the counters and the checkpoint would both be nonsense.
    const workerLease = leaseId || lease.newLeaseId();
    const claimed = await lease.claim(db, batch.id, workerLease);
    if (!claimed) {
        logger.info?.(`[import ${batch.id}] already leased by another worker — skipping`);
        return batch;
    }

    // Provider resolution is a gate, not a lookup: unknown, disabled or unlicensed providers
    // fail the batch here rather than importing under a guessed configuration.
    let provider;
    try {
        provider = await providerRegistry.requireImportable(db, batch.source_provider);
    } catch (err) {
        await batch.update({ status: 'failed', error_message: err.message, finished_at: new Date() });
        logger.error?.(`[import ${batch.id}] rejected: ${err.message}`);
        throw err;
    }

    // Pre-flight before a single row is read. The cost asymmetry is the argument: a bad
    // mapping caught here costs a second; caught after four million rows it costs four
    // million wrong records. Skippable only for tests that inject their own adapter.
    if (runPreflight) {
        await batch.update({ status: 'validating' });
        const report = await preflight.runPreflight(db, batch, {
            logger,
            // The adapter IS the source when one is injected; there is no file to stat.
            hasInjectedAdapter: Boolean(adapter),
        });
        if (!report.ok) {
            const reasons = report.failures.map((f) => f.message).join('; ');
            await batch.update({
                status: 'failed',
                error_message: `Pre-flight failed: ${reasons}`.slice(0, 2000),
                finished_at: new Date(),
            });
            await lease.release(db, batch.id, workerLease);
            logger.error?.(`[import ${batch.id}] pre-flight failed: ${reasons}`);
            throw Object.assign(new Error(`Pre-flight failed: ${reasons}`), { status: 422, code: 'PREFLIGHT_FAILED' });
        }
        // Captured so the run stays explainable after mappings, priorities or licences change.
        await batch.update({
            config_snapshot: preflight.buildConfigSnapshot({
                provider, batch, permissions: report.permissions, thresholds: { qualityThreshold, autoPublish },
            }),
            ...(report.sourceInfo.checksum
                ? {
                    source_checksum: report.sourceInfo.checksum,
                    source_bytes: report.sourceInfo.bytes,
                    source_retrieved_at: new Date(),
                }
                : {}),
        });
    }

    const permissions = providerRegistry.permissions(provider);
    const source = adapter || createAdapterForBatch(batch, provider);
    const geoCache = new GeographyCache(db);
    // Verified geography mappings, cached for the run. Without it every row would re-query
    // the alias table for the same handful of place names.
    const aliasCache = new AliasCache(db, { providerId: provider.id });
    // Per-run caches for values that repeat on nearly every row. Bounded by the provider's
    // vocabulary and the batch's geography, not by record count — so they do not grow with
    // file size, which is the property that matters at ten million rows.
    const categoryCache = new Map();
    const countryCache = new Map();
    const counters = emptyCounters();
    const resumeFrom = batch.last_processed_offset || 0;
    const runStartedAt = Date.now();

    await batch.update({
        status: 'processing',
        provider_id: provider.id,
        started_at: batch.started_at || new Date(),
        // A resumed batch keeps its original started_at so duration stays meaningful.
        ...(batch.status === 'paused' ? { resumed_at: new Date(), pause_requested: false } : {}),
        error_message: null,
    });
    logger.info?.(`[import ${batch.id}] started — provider=${provider.provider_key} priority=${provider.priority} format=${batch.source_config?.format || batch.source_type} resumeFrom=${resumeFrom}`);

    let chunk = [];
    let cancelled = false;
    let paused = false;
    let lostLease = false;

    const flushChunk = async () => {
        // ONE transaction for the whole chunk, with each record inside its own SAVEPOINT.
        //
        // Per-record transactions were correct but paid a BEGIN/COMMIT round-trip and a WAL
        // flush on every single row — measured at ~3 of the 15 statements per record, and the
        // dominant cost at scale. A chunk transaction amortises that over `chunkSize` records
        // while the savepoints preserve the property that actually matters: one malformed
        // record rolls back alone and the other 499 still commit.
        //
        // The transaction is bounded by chunk size, never by file size, so a ten-million-row
        // import is ten thousand short transactions rather than one impossible one.
        const chunkRows = chunk;
        chunk = [];

        await db.sequelize.transaction(async (chunkTransaction) => {
            for (const row of chunkRows) {
                let outcome = 'failed';
                for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
                    try {
                        outcome = await processRecord(db, batch, row, {
                            geoCache, aliasCache, categoryCache, countryCache,
                            provider, permissions, logger, autoPublish, qualityThreshold,
                            outerTransaction: chunkTransaction,
                            // Only true when this run started at the beginning of the source.
                            // A resumed run may revisit rows and must use the upsert path.
                            firstPass: resumeFrom === 0,
                        });
                        // Records that imported but cannot be PUBLISHED are counted
                        // separately — "40,000 rows landed as drafts" is a different
                        // operational fact from "40,000 rows failed", and conflating them
                        // would hide a licence misconfiguration as an error rate.
                        const decision = processRecord.lastDecision;
                        if (decision && !decision.publishable) {
                            if (decision.reason === 'licence') counters.license_rejected += 1;
                            else if (decision.reason === 'below_quality_threshold' || decision.reason === 'blocked') {
                                counters.quality_rejected += 1;
                            }
                        }
                        break;
                    } catch (err) {
                        if (attempt === MAX_ATTEMPTS) {
                            logger.error?.(`[import ${batch.id}] row ${row.rowNumber} failed after ${MAX_ATTEMPTS} attempts: ${err.message}`);
                            // Recorded in its own SAVEPOINT: the record's own work has already
                            // rolled back, and this must not roll back with it or the failure
                            // would leave no trace.
                            await db.sequelize.transaction({ transaction: chunkTransaction }, (t) => upsertRecordRow(db, batch, row, {
                                status: 'failed', failure_code: FAILURE.WRITE_FAILED, error_message: err.message.slice(0, 2000),
                            }, t)).catch(() => { /* row already lost; do not cascade */ });
                            outcome = 'failed';
                        }
                    }
                }
                counters[outcome] = (counters[outcome] || 0) + 1;
                counters.processed += 1;
            }
        });

        // The checkpoint advances ONLY after the chunk's records have committed. Advancing
        // first would make a crash skip the rows it never actually wrote.
        // The checkpoint advances ONLY after the chunk transaction has committed above. A
        // checkpoint written before the commit would make a crash skip rows that were never
        // actually persisted.
        const lastRow = chunkRows.length ? chunkRows[chunkRows.length - 1].rowNumber : batch.last_processed_offset;
        const elapsedSeconds = (Date.now() - runStartedAt) / 1000;
        await persistCounters(batch, counters, {
            last_processed_offset: lastRow,
            total_records: counters.processed,
            checkpoint_state: { ...(batch.checkpoint_state || {}), lastRow, updatedAt: new Date().toISOString() },
            records_per_second: elapsedSeconds > 0 ? Number((counters.processed / elapsedSeconds).toFixed(2)) : null,
        });
        logger.info?.(`[import ${batch.id}] chunk processed — ${counters.processed} rows so far (+${chunkRows.length}, ${(counters.processed / Math.max(elapsedSeconds, 0.001)).toFixed(0)}/s)`);
        if (onProgress) await onProgress({ batch, counters });

        // Renewed per chunk. A worker that stops renewing has died, and the lease lapsing is
        // what lets another worker take over from the committed checkpoint.
        const stillOurs = await lease.renew(db, batch.id, workerLease);
        if (!stillOurs) {
            logger.warn?.(`[import ${batch.id}] lease lost — another worker has taken over; stopping`);
            lostLease = true;
            return;
        }

        await batch.reload();
        if (batch.cancel_requested) {
            cancelled = true;
            logger.info?.(`[import ${batch.id}] cancellation requested — stopping after this chunk`);
        } else if (batch.pause_requested) {
            // Graceful: the current chunk has already committed and the checkpoint is
            // accurate, so resuming later replays nothing.
            paused = true;
            logger.info?.(`[import ${batch.id}] pause requested — stopping cleanly at row ${lastRow}`);
        }
    };

    try {
        for await (const row of source.records()) {
            if (row.rowNumber <= resumeFrom) continue;
            chunk.push(row);
            if (chunk.length >= chunkSize) {
                // `await` here IS the backpressure: the reader cannot run ahead of the writer,
                // so a slow database slows ingestion instead of filling memory with rows.
                await flushChunk();
                if (cancelled || paused || lostLease) break;
            }
        }
        if (!cancelled && !paused && !lostLease && chunk.length) await flushChunk();

        if (lostLease) return batch;

        if (paused) {
            await persistCounters(batch, counters, {
                status: 'paused', paused_at: new Date(), pause_requested: false,
            });
            await lease.release(db, batch.id, workerLease);
            logger.info?.(`[import ${batch.id}] paused at row ${batch.last_processed_offset} — resumable`);
            return batch;
        }

        if (cancelled) {
            await persistCounters(batch, counters, { status: 'cancelled', cancelled_at: new Date(), finished_at: new Date() });
            // Released like every other exit. A lease left behind on cancellation would block
            // the batch from being resumed or retried until the TTL expired — which is exactly
            // the "stuck forever" failure a lease is supposed to prevent.
            await lease.release(db, batch.id, workerLease);
            logger.info?.(`[import ${batch.id}] cancelled after ${counters.processed} records`);
            return batch;
        }

        // Snapshot reconciliation runs only on a completed pass — flagging on a partial run
        // would mark records "missing" that simply had not been reached yet.
        await reconcileSnapshot(db, batch, provider, logger);

        const hadProblems = counters.failed > 0 || counters.needs_review > 0;
        const durationMs = Date.now() - runStartedAt;
        await persistCounters(batch, counters, {
            status: hadProblems ? 'completed_with_errors' : 'completed',
            finished_at: new Date(),
            // Written once, at completion, so an admin dashboard reads a number instead of
            // re-scanning millions of rows to compute one.
            duration_ms: durationMs,
            records_per_second: durationMs > 0 ? Number((counters.processed / (durationMs / 1000)).toFixed(2)) : null,
        });
        await lease.release(db, batch.id, workerLease);
        await provider.update({ last_import_at: new Date() });

        // A completed batch is the moment the directory's shape actually changes, so it is
        // also the moment the SEO layer has to catch up: location and category `business_count`
        // rollups decide which pages are indexable at all, and the sitemap shards are cached.
        // Refreshed here rather than on a timer so a page becomes indexable when its listings
        // arrive, not up to a TTL later.
        //
        // Deliberately outside the failure path of the import itself: a rollup problem must be
        // logged, not allowed to mark a successful batch as failed and trigger a retry of work
        // that already landed.
        try {
            const changed = await statsService.recomputeAll(db);
            sitemapService.invalidate();
            logger.info?.(`[import ${batch.id}] rollups refreshed — ${JSON.stringify(changed)}`);
        } catch (rollupErr) {
            logger.error?.(`[import ${batch.id}] rollup refresh failed: ${rollupErr.message}`);
        }

        logger.info?.(`[import ${batch.id}] completed — created=${counters.created} updated=${counters.updated} linked=${counters.linked} unchanged=${counters.unchanged} skipped=${counters.skipped} failed=${counters.failed} review=${counters.needs_review}`);
        return batch;
    } catch (err) {
        await persistCounters(batch, counters, { status: 'failed', error_message: err.message.slice(0, 2000), finished_at: new Date() });
        // Released on failure too: a failed batch must not stay leased, or a retry would be
        // refused until the TTL expired.
        await lease.release(db, batch.id, workerLease).catch(() => {});
        logger.error?.(`[import ${batch.id}] failed: ${err.message}`);
        throw err;
    }
}

/** Re-runs only the failed rows from their stored raw payloads. */
async function retryFailedRecords(db, batchId, { logger = console } = {}) {
    const batch = await db.DirectoryImportBatch.findByPk(batchId);
    if (!batch) throw new Error(`Import batch ${batchId} not found`);
    const provider = await providerRegistry.requireImportable(db, batch.source_provider);

    const failed = await db.DirectoryImportRecord.findAll({
        where: { batch_id: batch.id, status: 'failed' },
        limit: 10000, order: [['row_number', 'ASC']],
    });
    if (!failed.length) return { attempted: 0, recovered: 0 };

    const columnMapping = { ...(provider.field_mapping || {}), ...(batch.source_config?.columnMapping || {}) };
    const geoCache = new GeographyCache(db);
    let recovered = 0;

    for (const record of failed) {
        const raw = record.raw_payload || {};
        const row = {
            rowNumber: record.row_number,
            sourceReference: record.external_id,
            raw,
            normalized: record.normalized_payload || mapRow(raw, columnMapping),
        };
        try {
            const outcome = await processRecord(db, batch, row, { geoCache, provider, logger });
            if (['created', 'updated', 'linked'].includes(outcome)) recovered += 1;
        } catch (err) {
            logger.warn?.(`[import ${batch.id}] retry of row ${record.row_number} failed again: ${err.message}`);
        }
    }
    logger.info?.(`[import ${batch.id}] retry finished — attempted=${failed.length} recovered=${recovered}`);
    return { attempted: failed.length, recovered };
}

module.exports = {
    DEFAULT_CHUNK_SIZE,
    MAX_ATTEMPTS,
    FAILURE,
    ArraySource,
    makeIdempotencyKey,
    validateRecord,
    toFieldValues,
    classifyAgainstExisting,
    processRecord,
    reconcileSnapshot,
    runBatch,
    retryFailedRecords,
    emptyCounters,
};
