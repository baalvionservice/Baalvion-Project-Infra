'use strict';

const db = require('../models');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');
const importService = require('../service/directory/importService');
const categoryMapping = require('../service/directory/categoryMappingService');
const { resolveSourcePath } = require('../service/directory/importSourceService');
const providerRegistry = require('../service/directory/providerRegistryService');
const { enqueueBatch, getJobState, removeQueuedJob } = require('../queues/directoryImportQueue');
const preflightService = require('../service/directory/importPreflightService');
const dryRunService = require('../service/directory/importDryRunService');
const qualityService = require('../service/directory/qualityService');
const auditService = require('../service/directory/auditService');
const {
    createImportSchema, listImportsQuerySchema, listReviewsQuerySchema,
    approveReviewSchema, rejectReviewSchema, mapCategorySchema,
} = require('../validators/directorySchemas');

// Admin surface for the import pipeline. Every route behind this controller is mounted under
// authMiddleware + an admin role check — these endpoints can write to the public directory
// and read files from the import volume, so they are never public.

const ADMIN_ROLES = ['admin', 'owner', 'super_admin', 'system'];
const isAdmin = (req) => (req.auth?.roles || []).some((r) => ADMIN_ROLES.includes(r));

const validate = (schema, data) => {
    const result = schema.safeParse(data);
    if (!result.success) {
        const err = new AppError('VALIDATION_ERROR', 'Validation failed', 400);
        err.details = result.error.flatten();
        throw err;
    }
    return result.data;
};

/**
 * Translates a service-layer error (which carries `status`/`code` but is not an AppError)
 * into one the error middleware understands. Without it, "cannot pause a completed import"
 * surfaces as a 500. Mirrors the existing translation in this file's other handlers.
 */
const toImportError = (err) => {
    if (err instanceof AppError) return err;
    if (err && typeof err.status === 'number') {
        const appError = new AppError(err.code || 'IMPORT_ERROR', err.message, err.status);
        if (err.details) appError.details = err.details;
        return appError;
    }
    return err;
};

/** Queueing is best-effort in development, where Redis may not be running. */
const enqueueImport = (batchId) => enqueueBatch(batchId);

const requireAdmin = (req) => {
    if (!isAdmin(req)) throw new AppError('FORBIDDEN', 'Admin role required', 403);
};

const actor = (req) => (req.auth?.sub ? String(req.auth.sub) : null);

const serializeBatch = (b, jobState = undefined) => ({
    id: b.id,
    provider: b.source_provider,
    sourceType: b.source_type,
    sourceName: b.source_name,
    status: b.status,
    scope: { countryId: b.scope_country_id, cityId: b.scope_city_id },
    counts: {
        total: b.total_records,
        processed: b.processed_records,
        created: b.created_records,
        updated: b.updated_records,
        successful: b.successful_records,
        skipped: b.skipped_records,
        failed: b.failed_records,
        needsReview: b.review_records,
        duplicates: b.duplicate_records,
    },
    lastProcessedOffset: b.last_processed_offset,
    cancelRequested: b.cancel_requested,
    errorMessage: b.error_message,
    timestamps: {
        createdAt: b.created_at, queuedAt: b.queued_at, startedAt: b.started_at,
        finishedAt: b.finished_at, cancelledAt: b.cancelled_at,
    },
    ...(jobState !== undefined ? { job: jobState } : {}),
});

// --- submit ----------------------------------------------------------------------------

exports.createImport = async (req, res, next) => {
    try {
        requireAdmin(req);
        const input = validate(createImportSchema, req.body);

        // Provider gate FIRST. An unknown, disabled or unlicensed provider is rejected here
        // with a clear reason, rather than being discovered by a worker minutes later.
        let provider;
        try {
            provider = await providerRegistry.requireImportable(db, input.provider);
        } catch (err) {
            throw new AppError(err.code || 'PROVIDER_ERROR', err.message, err.status || 422);
        }

        // An API provider has no file; a file provider must have a resolvable one.
        const format = input.format || provider.adapter || provider.source_type;
        const absolutePath = format === 'api' ? null : resolveSourcePath(input.path);

        // One-city safety mode: verify the scope actually exists and is internally coherent,
        // so an operator cannot mistype an id and silently get a country-wide import.
        if (input.scopeCountryId) {
            const country = await db.DirectoryCountry.findByPk(input.scopeCountryId);
            if (!country) throw new AppError('VALIDATION_ERROR', 'scopeCountryId does not exist', 422);
            if (input.scopeCityId) {
                const city = await db.DirectoryCity.findByPk(input.scopeCityId);
                if (!city) throw new AppError('VALIDATION_ERROR', 'scopeCityId does not exist', 422);
                if (city.country_id !== input.scopeCountryId) {
                    throw new AppError('VALIDATION_ERROR', 'scopeCityId does not belong to scopeCountryId', 422);
                }
            }
        }

        const idempotencyKey = input.idempotencyKey
            || importService.makeIdempotencyKey(format, `${provider.provider_key}:${input.path}`);

        const [batch, created] = await db.DirectoryImportBatch.findOrCreate({
            where: { idempotency_key: idempotencyKey },
            defaults: {
                source_type: format === 'ndjson' ? 'json' : format,
                source_provider: provider.provider_key,
                provider_id: provider.id,
                source_name: input.path,
                idempotency_key: idempotencyKey,
                status: 'pending',
                created_by: actor(req),
                scope_country_id: input.scopeCountryId || null,
                scope_region_id: input.scopeRegionId || null,
                scope_city_id: input.scopeCityId || null,
                scope_category_id: input.scopeCategoryId || null,
                // Only meaningful for a snapshot provider; the pipeline ignores it otherwise.
                is_snapshot: input.isSnapshot === true && provider.update_strategy === 'snapshot',
                source_config: {
                    format,
                    path: input.path,
                    delimiter: input.delimiter || ',',
                    quote: input.quote || '"',
                    hasHeader: input.hasHeader !== false,
                    // Batch overrides layer on top of the provider's own field mapping.
                    columnMapping: input.columnMapping || {},
                },
            },
        });

        // Re-submitting a finished batch is a no-op rather than a silent reprocess.
        if (!created && ['completed', 'completed_with_errors'].includes(batch.status)) {
            return sendSuccess(req, res, { ...serializeBatch(batch), alreadyCompleted: true }, 200);
        }

        await batch.update({ status: 'queued', queued_at: new Date(), cancel_requested: false });
        await enqueueBatch(batch.id);

        sendSuccess(req, res, {
            ...serializeBatch(batch),
            provider: { key: provider.provider_key, name: provider.name, priority: provider.priority },
            resolvedPath: absolutePath,
        }, created ? 201 : 200);
    } catch (err) { next(err); }
};

// --- monitor ---------------------------------------------------------------------------

exports.listImports = async (req, res, next) => {
    try {
        requireAdmin(req);
        const { page, perPage, status, provider } = validate(listImportsQuerySchema, req.query);
        const where = {};
        if (status) where.status = status;
        if (provider) where.source_provider = provider;

        const { rows, count } = await db.DirectoryImportBatch.findAndCountAll({
            where, limit: perPage, offset: (page - 1) * perPage, order: [['created_at', 'DESC']],
        });
        sendSuccess(req, res, {
            imports: rows.map((b) => serializeBatch(b)),
            meta: { page, perPage, total: count, totalPages: Math.max(1, Math.ceil(count / perPage)) },
        });
    } catch (err) { next(err); }
};

exports.getImport = async (req, res, next) => {
    try {
        requireAdmin(req);
        const batch = await db.DirectoryImportBatch.findByPk(req.params.id);
        if (!batch) throw new AppError('NOT_FOUND', 'Import batch not found', 404);

        // Redis may be down while Postgres is fine; a missing job state must not 500 the
        // monitoring endpoint an operator is using to diagnose exactly that.
        const jobState = await getJobState(batch.id).catch(() => null);

        const [failureBreakdown, pendingReviews] = await Promise.all([
            db.DirectoryImportRecord.findAll({
                where: { batch_id: batch.id, status: 'failed' },
                attributes: ['failure_code', [db.sequelize.fn('COUNT', '*'), 'count']],
                group: ['failure_code'],
                raw: true,
            }),
            db.DirectoryLocationReview.count({ where: { import_batch_id: batch.id, status: 'pending' } }),
        ]);

        sendSuccess(req, res, {
            ...serializeBatch(batch, jobState),
            failureBreakdown,
            pendingLocationReviews: pendingReviews,
        });
    } catch (err) { next(err); }
};

// --- cancel ----------------------------------------------------------------------------

exports.cancelImport = async (req, res, next) => {
    try {
        requireAdmin(req);
        const batch = await db.DirectoryImportBatch.findByPk(req.params.id);
        if (!batch) throw new AppError('NOT_FOUND', 'Import batch not found', 404);

        if (db.DirectoryImportBatch.TERMINAL_STATUSES.includes(batch.status)) {
            throw new AppError('CONFLICT', `Batch is already ${batch.status}`, 409);
        }

        // Cooperative: flag it and let the worker stop at the next chunk boundary. Killing an
        // active job mid-transaction is what corrupts counters and leaves half-written rows.
        await batch.update({ cancel_requested: true, status: 'cancelling' });

        // If it never started, drop the queued job outright and settle the state now.
        const removed = await removeQueuedJob(batch.id).catch(() => false);
        if (removed) {
            await batch.update({ status: 'cancelled', cancelled_at: new Date(), finished_at: new Date() });
        }

        sendSuccess(req, res, { id: batch.id, status: batch.status, removedFromQueue: removed });
    } catch (err) { next(err); }
};

// --- retry -----------------------------------------------------------------------------

exports.retryImport = async (req, res, next) => {
    try {
        requireAdmin(req);
        const batch = await db.DirectoryImportBatch.findByPk(req.params.id);
        if (!batch) throw new AppError('NOT_FOUND', 'Import batch not found', 404);

        const mode = req.query.mode === 'failed-records' ? 'failed-records' : 'resume';

        if (mode === 'failed-records') {
            // Re-runs only the failed rows from their stored raw payloads — the fix-mapping-
            // then-replay path, which does not need the source file again.
            const result = await importService.retryFailedRecords(db, batch.id);
            return sendSuccess(req, res, { id: batch.id, mode, ...result });
        }

        if (batch.status === 'processing') {
            throw new AppError('CONFLICT', 'Batch is currently processing', 409);
        }
        await batch.update({ status: 'queued', queued_at: new Date(), cancel_requested: false, error_message: null });
        await enqueueBatch(batch.id);
        sendSuccess(req, res, { id: batch.id, mode, status: batch.status });
    } catch (err) { next(err); }
};

// --- location reviews ------------------------------------------------------------------

exports.listLocationReviews = async (req, res, next) => {
    try {
        requireAdmin(req);
        const { page, perPage, status } = validate(listReviewsQuerySchema, req.query);
        const { rows, count } = await db.DirectoryLocationReview.findAndCountAll({
            where: { import_batch_id: req.params.id, status },
            include: [
                { association: 'candidateCity', attributes: ['id', 'name', 'slug'], required: false },
                { association: 'candidateRegion', attributes: ['id', 'name', 'slug'], required: false },
                { association: 'candidateCountry', attributes: ['id', 'name', 'slug'], required: false },
            ],
            limit: perPage, offset: (page - 1) * perPage,
            order: [['confidence_score', 'DESC']],
        });

        sendSuccess(req, res, {
            reviews: rows.map((r) => ({
                id: r.id,
                source: {
                    country: r.source_country, region: r.source_region,
                    city: r.source_city, locality: r.source_locality,
                },
                suggested: r.candidateCity
                    ? { cityId: r.candidateCity.id, cityName: r.candidateCity.name,
                        regionName: r.candidateRegion?.name || null, countryName: r.candidateCountry?.name || null }
                    : null,
                alternatives: r.alternatives,
                confidence: Number(r.confidence_score),
                reason: r.reason,
                status: r.status,
                importRecordId: r.import_record_id,
            })),
            meta: { page, perPage, total: count, totalPages: Math.max(1, Math.ceil(count / perPage)) },
        });
    } catch (err) { next(err); }
};

exports.approveLocationReview = async (req, res, next) => {
    try {
        requireAdmin(req);
        const input = validate(approveReviewSchema, req.body || {});
        const review = await db.DirectoryLocationReview.findOne({
            where: { id: req.params.reviewId, import_batch_id: req.params.id },
        });
        if (!review) throw new AppError('NOT_FOUND', 'Location review not found', 404);
        if (review.status !== 'pending') {
            throw new AppError('CONFLICT', `Review already ${review.status}`, 409);
        }

        // The reviewer may accept the suggestion or substitute a different city.
        const cityId = input.cityId || review.candidate_city_id;
        if (!cityId) throw new AppError('VALIDATION_ERROR', 'No city to approve — supply cityId', 422);

        const city = await db.DirectoryCity.findByPk(cityId);
        if (!city) throw new AppError('VALIDATION_ERROR', 'cityId does not exist', 422);

        const batch = await db.DirectoryImportBatch.findByPk(review.import_batch_id);
        const record = review.import_record_id
            ? await db.DirectoryImportRecord.findByPk(review.import_record_id)
            : null;

        let outcome = null;
        if (record && record.normalized_payload) {
            // The reviewer's decision IS the location — processRecord takes it verbatim
            // rather than re-resolving, which would just reproduce the original ambiguity.
            outcome = await importService.processRecord(db, batch, {
                rowNumber: record.row_number,
                sourceReference: record.external_id,
                raw: record.raw_payload,
                normalized: record.normalized_payload,
            }, {
                provider: batch.source_provider || 'unknown',
                logger: console,
                geoCache: null,
                overrideLocation: {
                    status: 'resolved',
                    countryId: input.countryId || city.country_id,
                    regionId: input.regionId || city.region_id,
                    cityId: city.id,
                    localityId: null,
                    confidence: 1,
                    reason: 'Approved by reviewer',
                    alternatives: [],
                },
            });
        }

        await review.update({ status: 'approved', reviewed_by: actor(req), reviewed_at: new Date() });
        // The record left needs_review, so the batch's review counter must follow it down.
        if (outcome && batch.review_records > 0) {
            await batch.decrement('review_records', { by: 1 });
        }

        sendSuccess(req, res, { id: review.id, status: 'approved', cityId: city.id, recordOutcome: outcome });
    } catch (err) { next(err); }
};

exports.rejectLocationReview = async (req, res, next) => {
    try {
        requireAdmin(req);
        const input = validate(rejectReviewSchema, req.body || {});
        const review = await db.DirectoryLocationReview.findOne({
            where: { id: req.params.reviewId, import_batch_id: req.params.id },
        });
        if (!review) throw new AppError('NOT_FOUND', 'Location review not found', 404);
        if (review.status !== 'pending') {
            throw new AppError('CONFLICT', `Review already ${review.status}`, 409);
        }

        await review.update({
            status: 'rejected',
            reason: input.reason ? input.reason.slice(0, 255) : review.reason,
            reviewed_by: actor(req),
            reviewed_at: new Date(),
        });
        // Rejection is final for this record: it is skipped, never guessed into a location.
        if (review.import_record_id) {
            await db.DirectoryImportRecord.update(
                { status: 'skipped', failure_code: 'location_rejected' },
                { where: { id: review.import_record_id } },
            );
        }
        sendSuccess(req, res, { id: review.id, status: 'rejected' });
    } catch (err) { next(err); }
};

// --- duplicates ------------------------------------------------------------------------

exports.listBatchDuplicates = async (req, res, next) => {
    try {
        requireAdmin(req);
        const { page, perPage } = validate(listReviewsQuerySchema, req.query);

        // Duplicate candidates are not batch-scoped in the schema (a duplicate pair may span
        // batches), so scope by the businesses this batch actually produced.
        const records = await db.DirectoryImportRecord.findAll({
            where: { batch_id: req.params.id },
            attributes: ['business_id'],
            raw: true,
        });
        const businessIds = records.map((r) => r.business_id).filter(Boolean);
        if (!businessIds.length) {
            return sendSuccess(req, res, { duplicates: [], meta: { page, perPage, total: 0, totalPages: 1 } });
        }

        const { Op } = require('sequelize');
        const { rows, count } = await db.DirectoryDuplicateCandidate.findAndCountAll({
            where: { [Op.or]: [{ business_id: businessIds }, { candidate_id: businessIds }] },
            limit: perPage, offset: (page - 1) * perPage,
            order: [['confidence', 'DESC']],
        });

        sendSuccess(req, res, {
            duplicates: rows.map((d) => ({
                id: d.id, businessId: d.business_id, candidateId: d.candidate_id,
                confidence: Number(d.confidence), signals: d.signals, status: d.status,
            })),
            meta: { page, perPage, total: count, totalPages: Math.max(1, Math.ceil(count / perPage)) },
        });
    } catch (err) { next(err); }
};

// --- category mappings -----------------------------------------------------------------

/**
 * Pre-flight: everything that must be true before a worker reads a single row.
 *
 * Read-only and safe to run repeatedly. Returns the full check list rather than the first
 * failure, so an operator fixes every problem in one pass instead of discovering them one
 * failed attempt at a time.
 */
exports.preflightImport = async (req, res, next) => {
    try {
        requireAdmin(req);
        const batch = await db.DirectoryImportBatch.findByPk(req.params.id);
        if (!batch) throw new AppError('NOT_FOUND', 'Import batch not found', 404);

        const report = await preflightService.runPreflight(db, batch);
        if (report.ok && ['pending', 'validating'].includes(batch.status)) {
            await batch.update({ status: 'ready' });
        }
        sendSuccess(req, res, {
            ok: report.ok,
            checks: report.checks,
            failures: report.failures,
            warnings: report.warnings,
            // Licence flags only — never adapter options, which can hold API credentials.
            license: report.permissions,
            source: report.sourceInfo,
        });
    } catch (err) { next(toImportError(err)); }
};

/**
 * Dry run: processes a sample through the real pipeline and reports what WOULD happen.
 *
 * Mandatory before a large import in practice, because the alternative is finding a bad field
 * mapping after four million rows. Writes no business data — see importDryRunService.
 */
exports.dryRunImport = async (req, res, next) => {
    try {
        requireAdmin(req);
        const batch = await db.DirectoryImportBatch.findByPk(req.params.id);
        if (!batch) throw new AppError('NOT_FOUND', 'Import batch not found', 404);

        const sampleSize = Math.min(
            Math.max(Number.parseInt(req.query.sample, 10) || dryRunService.DEFAULT_SAMPLE_SIZE, 1),
            10000,
        );
        const result = await dryRunService.runDryRun(db, batch, { sampleSize });
        sendSuccess(req, res, result);
    } catch (err) { next(toImportError(err)); }
};

/** Requests a graceful pause. Cooperative: the worker stops at the next chunk boundary. */
exports.pauseImport = async (req, res, next) => {
    try {
        requireAdmin(req);
        const batch = await db.DirectoryImportBatch.findByPk(req.params.id);
        if (!batch) throw new AppError('NOT_FOUND', 'Import batch not found', 404);
        if (!['processing', 'queued', 'ready'].includes(batch.status)) {
            throw new AppError('INVALID_STATE', `Cannot pause a ${batch.status} import`, 409);
        }
        // A flag, never a process kill: the worker finishes its chunk, commits, records an
        // accurate checkpoint and then stops. Killing it mid-transaction would roll the chunk
        // back and leave the checkpoint pointing past work that no longer exists.
        await batch.update({ status: 'pausing', pause_requested: true });
        await auditService.record(db, {
            action: 'directory.import_paused', entityType: 'import_batch', entityId: batch.id,
            ...auditService.actorFrom(req), after: { status: 'pausing' },
        });
        sendSuccess(req, res, { id: batch.id, status: batch.status, message: 'The import will pause at the next chunk boundary.' });
    } catch (err) { next(toImportError(err)); }
};

/** Resumes a paused import from its committed checkpoint. */
exports.resumeImport = async (req, res, next) => {
    try {
        requireAdmin(req);
        const batch = await db.DirectoryImportBatch.findByPk(req.params.id);
        if (!batch) throw new AppError('NOT_FOUND', 'Import batch not found', 404);
        if (!['paused', 'pausing'].includes(batch.status)) {
            throw new AppError('INVALID_STATE', `Cannot resume a ${batch.status} import`, 409);
        }
        // The checkpoint is NOT reset — that is the whole point. Rows at or below
        // last_processed_offset are skipped, so resuming replays nothing.
        await batch.update({ status: 'queued', pause_requested: false, resumed_at: new Date() });
        await enqueueImport(batch.id).catch(() => { /* queue optional in dev */ });
        await auditService.record(db, {
            action: 'directory.import_resumed', entityType: 'import_batch', entityId: batch.id,
            ...auditService.actorFrom(req),
            after: { status: 'queued', resume_from: batch.last_processed_offset },
        });
        sendSuccess(req, res, {
            id: batch.id, status: batch.status, resumeFrom: batch.last_processed_offset,
        });
    } catch (err) { next(toImportError(err)); }
};

/** Per-provider data-quality rollup. Aggregated in SQL, never by scanning business rows. */
exports.providerQuality = async (req, res, next) => {
    try {
        requireAdmin(req);
        const provider = await db.DirectoryProvider.findOne({ where: { provider_key: req.params.providerKey } });
        if (!provider) throw new AppError('NOT_FOUND', 'Provider not found', 404);
        const summary = await qualityService.providerQualitySummary(db, provider.id);
        sendSuccess(req, res, {
            provider: { key: provider.provider_key, name: provider.name },
            summary,
            signals: qualityService.SIGNALS.map((s) => ({ key: s.key, weight: s.weight, label: s.label })),
        });
    } catch (err) { next(toImportError(err)); }
};

exports.listCategoryMappings = async (req, res, next) => {
    try {
        requireAdmin(req);
        const { page, perPage, status } = validate(listReviewsQuerySchema, req.query);
        const where = {};
        if (['pending', 'mapped', 'ignored'].includes(status)) where.status = status;
        if (req.query.provider) where.source_provider = String(req.query.provider).slice(0, 80);

        const { rows, count } = await db.DirectoryCategoryMapping.findAndCountAll({
            where,
            include: [{ association: 'category', attributes: ['id', 'name', 'slug'], required: false }],
            limit: perPage, offset: (page - 1) * perPage,
            // Highest-volume unmapped values first — mapping those clears the most records.
            order: [['occurrences', 'DESC']],
        });

        sendSuccess(req, res, {
            mappings: rows.map((m) => ({
                id: m.id, provider: m.source_provider, sourceValue: m.source_value,
                status: m.status, occurrences: m.occurrences,
                category: m.category ? { id: m.category.id, name: m.category.name, slug: m.category.slug } : null,
            })),
            meta: { page, perPage, total: count, totalPages: Math.max(1, Math.ceil(count / perPage)) },
        });
    } catch (err) { next(err); }
};

exports.mapCategoryMapping = async (req, res, next) => {
    try {
        requireAdmin(req);
        const { categoryId } = validate(mapCategorySchema, req.body);
        const mapping = await categoryMapping.mapCategory(db, req.params.mappingId, categoryId, actor(req));
        sendSuccess(req, res, { id: mapping.id, status: mapping.status, categoryId: mapping.category_id });
    } catch (err) {
        next(err.status ? new AppError('VALIDATION_ERROR', err.message, err.status) : err);
    }
};

exports.ignoreCategoryMapping = async (req, res, next) => {
    try {
        requireAdmin(req);
        const mapping = await categoryMapping.ignoreCategory(db, req.params.mappingId, actor(req));
        sendSuccess(req, res, { id: mapping.id, status: mapping.status });
    } catch (err) {
        next(err.status ? new AppError('VALIDATION_ERROR', err.message, err.status) : err);
    }
};
