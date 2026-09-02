'use strict';

const providerRegistry = require('./providerRegistryService');
const categoryMapping = require('./categoryMappingService');
const duplicateDetection = require('./duplicateDetectionService');
const quality = require('./qualityService');
const { AliasCache } = require('./geographyAliasService');
const { GeographyCache, resolveLocation, STATUS_RESOLVED } = require('./locationResolverService');
const { createAdapterForBatch } = require('./importSourceService');
const { deriveBusinessFields } = require('./normalizationService');

// Dry run: process a sample through the REAL pipeline and report what would happen, without
// writing a single business row.
//
// This exists because the alternative is discovering a bad field mapping after four million
// records — and then having four million wrong records to unpick. A dry run costs seconds and
// answers the questions that actually go wrong in practice: is the name column mapped to the
// right field, do these city names resolve, are the categories mapped, and how much of this
// dataset is even publishable?
//
// The guarantee is structural, not a promise to be careful: every function called here is
// read-only, and there is no transaction, no create, and no update in this file. The one risk
// worth naming is `recordUnmapped`, which the live pipeline calls to populate the category
// review queue — it is deliberately NOT called here, so a dry run cannot even enqueue work.

const DEFAULT_SAMPLE_SIZE = Number(process.env.DIRECTORY_DRYRUN_SAMPLE || 1000);

/** A per-run counter that also keeps a bounded set of examples for the admin UI. */
function tally(limit = 10) {
    return { count: 0, examples: [], add(example) { this.count += 1; if (this.examples.length < limit) this.examples.push(example); } };
}

/**
 * Runs a sample through the full read path.
 *
 * `sampleSize` bounds the work: a dry run of a 10M-row file reads the first N rows and stops,
 * so the answer arrives in seconds. That is a genuine limitation — the sample is the head of
 * the file, not a random sample — and it is stated in the result rather than hidden, because
 * a file sorted by region would give a misleading geography picture.
 */
async function runDryRun(db, batch, { sampleSize = DEFAULT_SAMPLE_SIZE, adapter = null, logger = console } = {}) {
    const provider = await providerRegistry.requireImportable(db, batch.source_provider);
    const permissions = providerRegistry.permissions(provider);

    const source = adapter || createAdapterForBatch(batch, provider);
    const geoCache = new GeographyCache(db);
    const aliasCache = new AliasCache(db, { providerId: provider.id });

    const stats = {
        seen: 0,
        valid: 0,
        invalid: tally(),
        geographyResolved: 0,
        geographyReview: tally(),
        geographyMethods: {},
        categoryMapped: 0,
        categoryReview: tally(),
        duplicateCandidates: tally(),
        wouldLink: tally(),
        qualityRejected: tally(),
        publishable: 0,
        licenseBlocked: 0,
        qualityScores: [],
    };
    // The first few records, fully traced — what an admin actually inspects before committing
    // to a large import.
    const samples = [];

    const importService = require('./importService');

    for await (const row of source.records()) {
        if (stats.seen >= sampleSize) break;
        stats.seen += 1;
        const normalized = row.normalized;

        const invalid = importService.validateRecord(normalized, { requireExternalId: true });
        if (invalid) {
            stats.invalid.add({ row: row.rowNumber, code: invalid.code, message: invalid.message });
            continue;
        }
        stats.valid += 1;

        // --- geography ------------------------------------------------------------------
        const location = await resolveLocation(geoCache, normalized, {
            aliasCache,
            scopeCountryId: batch.scope_country_id || null,
            scopeCityId: batch.scope_city_id || null,
        });
        const method = location.method || (location.status === STATUS_RESOLVED ? 'exact' : 'unresolved');
        stats.geographyMethods[method] = (stats.geographyMethods[method] || 0) + 1;

        if (location.status === STATUS_RESOLVED && location.countryId) {
            stats.geographyResolved += 1;
        } else {
            stats.geographyReview.add({
                row: row.rowNumber,
                source: [normalized.cityName, normalized.regionName, normalized.countryName].filter(Boolean).join(', '),
                reason: location.reason,
            });
        }

        // --- categories -----------------------------------------------------------------
        // resolveCategories is a read; recordUnmapped (which WRITES to the review queue) is
        // deliberately not called, so a dry run leaves no trace at all.
        const categoryResult = await categoryMapping.resolveCategories(db, provider.provider_key, normalized.categories);
        if (categoryResult.categoryIds.length) stats.categoryMapped += 1;
        if (categoryResult.unmapped.length) {
            stats.categoryReview.add({ row: row.rowNumber, values: categoryResult.unmapped.slice(0, 5) });
        }

        // --- identity -------------------------------------------------------------------
        const fieldValues = importService.toFieldValues(normalized);
        const derived = deriveBusinessFields({ ...fieldValues, city_id: location.cityId }, {});
        let duplicateBand = null;
        let matchInfo = null;
        if (location.cityId || derived.phone_normalized || derived.website_domain) {
            const probe = { ...fieldValues, ...derived, city_id: location.cityId, country_id: location.countryId };
            const classification = await importService.classifyAgainstExisting(db, probe);
            if (classification.action === 'link') {
                duplicateBand = duplicateDetection.BAND_AUTO;
                matchInfo = { action: 'link', confidence: classification.scored.confidence, businessId: classification.match.id };
                stats.wouldLink.add({ row: row.rowNumber, businessId: classification.match.id, confidence: classification.scored.confidence });
            } else if (classification.action === 'create_with_candidate') {
                duplicateBand = duplicateDetection.BAND_REVIEW;
                matchInfo = { action: 'review', confidence: classification.scored.confidence, businessId: classification.match.id };
                stats.duplicateCandidates.add({ row: row.rowNumber, businessId: classification.match.id, confidence: classification.scored.confidence });
            }
        }

        // --- quality + licence ------------------------------------------------------------
        const scored = quality.score({
            fieldValues,
            geographyMethod: method,
            countryId: location.countryId,
            categoryIds: categoryResult.categoryIds,
            permissions,
            duplicateBand,
        });
        const decision = quality.publicationDecision(scored);
        stats.qualityScores.push(scored.score);
        if (decision.publishable) stats.publishable += 1;
        else if (decision.reason === 'licence') stats.licenseBlocked += 1;
        else stats.qualityRejected.add({ row: row.rowNumber, score: scored.score, blockers: scored.blockers, missing: scored.missing });

        if (samples.length < 10) {
            samples.push({
                rowNumber: row.rowNumber,
                // Truncated: raw rows can be wide, and the point is a readable comparison.
                source: Object.fromEntries(Object.entries(row.raw || {}).slice(0, 15)),
                normalized: fieldValues,
                geography: {
                    method, status: location.status, reason: location.reason,
                    countryId: location.countryId, regionId: location.regionId, cityId: location.cityId,
                },
                categories: { mapped: categoryResult.categoryIds.length, unmapped: categoryResult.unmapped },
                identity: matchInfo,
                quality: { score: scored.score, blockers: scored.blockers, missing: scored.missing },
                decision,
            });
        }
    }

    if (typeof source.close === 'function') await source.close();

    const avgQuality = stats.qualityScores.length
        ? Number((stats.qualityScores.reduce((a, b) => a + b, 0) / stats.qualityScores.length).toFixed(1))
        : 0;

    const pct = (n) => (stats.seen ? Number(((n / stats.seen) * 100).toFixed(1)) : 0);

    logger.info?.(`[dry-run ${batch.id}] sampled ${stats.seen} rows — ${stats.publishable} publishable`);

    return {
        sampled: stats.seen,
        // Stated plainly: this is the head of the file, not a random sample, and a file
        // ordered by region would give a skewed geography picture.
        samplingNote: `The first ${stats.seen} records were read. This is the head of the source, not a random sample.`,
        provider: { key: provider.provider_key, priority: provider.priority },
        license: permissions,
        summary: {
            valid: stats.valid,
            invalid: stats.invalid.count,
            validPct: pct(stats.valid),
            geographyResolved: stats.geographyResolved,
            geographyResolvedPct: pct(stats.geographyResolved),
            geographyReview: stats.geographyReview.count,
            categoryMapped: stats.categoryMapped,
            categoryMappedPct: pct(stats.categoryMapped),
            categoryReview: stats.categoryReview.count,
            duplicateCandidates: stats.duplicateCandidates.count,
            wouldLink: stats.wouldLink.count,
            licenseBlocked: stats.licenseBlocked,
            qualityRejected: stats.qualityRejected.count,
            publishable: stats.publishable,
            publishablePct: pct(stats.publishable),
            averageQuality: avgQuality,
        },
        geographyMethods: stats.geographyMethods,
        problems: {
            invalid: stats.invalid.examples,
            geographyReview: stats.geographyReview.examples,
            categoryReview: stats.categoryReview.examples,
            duplicateCandidates: stats.duplicateCandidates.examples,
            qualityRejected: stats.qualityRejected.examples,
        },
        samples,
    };
}

module.exports = { DEFAULT_SAMPLE_SIZE, runDryRun };
