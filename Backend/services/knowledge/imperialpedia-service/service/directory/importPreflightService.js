'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const providerRegistry = require('./providerRegistryService');
const { resolveSourcePath } = require('./importSourceService');

// Pre-flight: everything that must be true BEFORE a worker starts reading millions of rows.
//
// The cost asymmetry is the whole argument for this module. Discovering a bad field mapping
// after 4 million rows means 4 million wrong records to unpick; discovering it here costs a
// second. Every check below is one that would otherwise fail late, fail slowly, or — worst —
// not fail at all and simply produce wrong data.
//
// Checks are grouped by what a failure means:
//   BLOCKING  — the import cannot run at all
//   WARNING   — it can run, but an operator should look first
//
// The checksum is also computed here, which is what makes a run reproducible: the batch
// records exactly which bytes it processed, so nobody can later re-run "the same import" on
// a different file without it being visible.

const SEVERITY = { BLOCKING: 'blocking', WARNING: 'warning' };

const check = (id, severity, ok, message, detail = null) => ({ id, severity, ok, message, detail });

/**
 * Streams a file to a SHA-256 without loading it.
 *
 * Deliberately streamed even though it is "just a checksum": the whole point of this pipeline
 * is that file size never dictates memory, and a preflight that read a 40GB file into a
 * buffer would break that guarantee before the import even started.
 */
async function checksumFile(filePath) {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const stream = fs.createReadStream(filePath);
        let bytes = 0;
        stream.on('data', (chunk) => { bytes += chunk.length; hash.update(chunk); });
        stream.on('error', reject);
        stream.on('end', () => resolve({ checksum: hash.digest('hex'), bytes }));
    });
}

/**
 * Runs every pre-flight check for a batch.
 *
 * Returns a report rather than throwing, so an admin sees ALL the problems at once instead of
 * fixing them one failed attempt at a time.
 */
async function runPreflight(db, batch, { logger = console, hasInjectedAdapter = false } = {}) {
    const checks = [];
    let provider = null;
    let sourceInfo = { checksum: null, bytes: null, path: null };

    // --- provider ----------------------------------------------------------------------
    try {
        provider = await providerRegistry.requireImportable(db, batch.source_provider);
        checks.push(check('provider', SEVERITY.BLOCKING, true, `Provider "${provider.provider_key}" is enabled and permitted to import`));
    } catch (err) {
        // requireImportable already distinguishes unknown / disabled / unlicensed, so the
        // message tells the operator which of the three it is.
        checks.push(check('provider', SEVERITY.BLOCKING, false, err.message, { code: err.code }));
        return finalize(checks, { provider: null, sourceInfo });
    }

    // --- licence -----------------------------------------------------------------------
    const permissions = providerRegistry.permissions(provider);
    checks.push(check('license_import', SEVERITY.BLOCKING, Boolean(provider.can_import && provider.can_store),
        provider.can_import && provider.can_store
            ? 'Licence permits import and storage'
            : 'Licence does not permit importing or storing this dataset'));

    // Not blocking: data we may store but not serve is a legitimate configuration (internal
    // enrichment). It must simply never reach a public page — which the indexability layer
    // already enforces. Surfaced as a warning so the operator is not surprised by the result.
    checks.push(check('license_public', SEVERITY.WARNING, permissions.canPublicServe,
        permissions.canPublicServe
            ? 'Licence permits public serving'
            : 'Licence does NOT permit public serving — imported records will be stored but never publicly visible'));
    checks.push(check('license_index', SEVERITY.WARNING, permissions.canIndex,
        permissions.canIndex
            ? 'Licence permits search indexing'
            : 'Licence does NOT permit indexing — records will be served with noindex and kept out of sitemaps'));
    checks.push(check('license_verified', SEVERITY.WARNING, Boolean(provider.license_verified_at),
        provider.license_verified_at
            ? `Licence verified ${new Date(provider.license_verified_at).toISOString().slice(0, 10)} (${provider.license_name || 'unnamed'})`
            : 'Licence has never been explicitly verified by an administrator'));

    // --- adapter -----------------------------------------------------------------------
    const format = batch.source_config?.format || provider.adapter || provider.source_type;
    const known = ['csv', 'ndjson', 'json', 'api'].includes(format);
    checks.push(check('adapter', SEVERITY.BLOCKING, known,
        known ? `Adapter "${format}" is available` : `No adapter for source format "${format}"`));

    // --- source ------------------------------------------------------------------------
    // When the caller injects its own adapter the source is already open — an in-memory
    // array, a test fixture, a stream handed in by a supervisor — so there is no file on the
    // import volume to stat or checksum. Every other check still runs: provider, licence,
    // mappings, geography and database are exactly as relevant either way.
    if (hasInjectedAdapter) {
        checks.push(check('source', SEVERITY.WARNING, true,
            'Source supplied by the caller — file existence and checksum are not applicable',
            { injected: true }));
    } else if (format === 'api') {
        const endpoint = batch.source_config?.endpoint || batch.source_name;
        checks.push(check('source', SEVERITY.BLOCKING, Boolean(endpoint),
            endpoint ? `API source configured (${String(endpoint).split('?')[0]})` : 'No API endpoint configured'));
        // Not a blocker, but an unlimited API import will hammer a provider.
        checks.push(check('rate_limit', SEVERITY.WARNING, Boolean(batch.source_config?.rateLimitPerSecond),
            batch.source_config?.rateLimitPerSecond
                ? `Rate limited to ${batch.source_config.rateLimitPerSecond} requests/second`
                : 'No rate limit configured for this API source — the provider may throttle or block us'));
    } else {
        try {
            const filePath = resolveSourcePath(batch.source_config?.path || batch.source_name);
            const stat = fs.statSync(filePath);
            checks.push(check('source', SEVERITY.BLOCKING, stat.size > 0,
                stat.size > 0
                    ? `Source file readable (${(stat.size / 1024 / 1024).toFixed(1)} MB)`
                    : 'Source file is empty'));

            // The reproducibility anchor.
            const { checksum, bytes } = await checksumFile(filePath);
            sourceInfo = { checksum, bytes, path: path.basename(filePath) };
            checks.push(check('checksum', SEVERITY.WARNING, true, `Source checksum ${checksum.slice(0, 16)}…`, { checksum, bytes }));

            // A re-run under the same identity on DIFFERENT bytes is the exact failure this
            // check exists to catch: same batch name, silently different data.
            if (batch.source_checksum && batch.source_checksum !== checksum) {
                checks.push(check('checksum_changed', SEVERITY.BLOCKING, false,
                    'The source file has CHANGED since this import was created. Create a new import rather than resuming this one.',
                    { previous: batch.source_checksum, current: checksum }));
            }
        } catch (err) {
            checks.push(check('source', SEVERITY.BLOCKING, false, `Source unreadable: ${err.message}`));
        }
    }

    // --- mappings ------------------------------------------------------------------------
    const fieldMapping = { ...(provider.field_mapping || {}), ...(batch.source_config?.columnMapping || {}) };
    const mappedFields = Object.keys(fieldMapping);
    // Without a name there is no business; without an identity field a re-import duplicates
    // everything. Those two are the only genuinely mandatory mappings.
    const hasName = mappedFields.includes('name');
    checks.push(check('field_mapping_name', SEVERITY.BLOCKING, hasName || mappedFields.length === 0,
        hasName ? 'Business name is mapped'
            : mappedFields.length === 0
                ? 'No explicit field mapping — the adapter will use its default column names'
                : 'Field mapping does not map "name", so no record can produce a business'));

    checks.push(check('identity_field', SEVERITY.BLOCKING, Boolean(provider.identity_field),
        provider.identity_field
            ? `Identity field "${provider.identity_field}" — re-imports will match rather than duplicate`
            : 'No identity field configured; every re-import would create duplicates'));

    const mappingCount = await db.DirectoryCategoryMapping.count({
        where: { source_provider: provider.provider_key, status: 'mapped' },
    });
    // Not blocking: unmapped categories go to the review queue by design rather than being
    // invented, so an import with none simply produces a lot of review work.
    checks.push(check('category_mapping', SEVERITY.WARNING, mappingCount > 0,
        mappingCount > 0
            ? `${mappingCount} category mapping(s) configured`
            : 'No category mappings configured — every provider category will go to the review queue'));

    // --- infrastructure --------------------------------------------------------------------
    try {
        await db.sequelize.authenticate();
        checks.push(check('database', SEVERITY.BLOCKING, true, 'Database reachable'));
    } catch (err) {
        checks.push(check('database', SEVERITY.BLOCKING, false, `Database unreachable: ${err.message}`));
    }

    // Geography must exist before businesses can be placed in it.
    const countryCount = await db.DirectoryCountry.count({ where: { is_active: true } });
    checks.push(check('geography', SEVERITY.BLOCKING, countryCount > 0,
        countryCount > 0
            ? `${countryCount} active countries in canonical geography`
            : 'No canonical geography is seeded; nothing could be placed'));

    logger.info?.(`[preflight ${batch.id}] ${checks.filter((c) => c.ok).length}/${checks.length} checks passed`);
    return finalize(checks, { provider, sourceInfo, permissions });
}

function finalize(checks, { provider, sourceInfo, permissions = null }) {
    const failures = checks.filter((c) => !c.ok && c.severity === SEVERITY.BLOCKING);
    const warnings = checks.filter((c) => !c.ok && c.severity === SEVERITY.WARNING);
    return {
        ok: failures.length === 0,
        checks,
        failures,
        warnings,
        provider: provider ? { id: provider.id, key: provider.provider_key, priority: provider.priority } : null,
        permissions,
        sourceInfo,
    };
}

/**
 * The configuration snapshot stored on the batch.
 *
 * Captures everything that could change the RESULT of a run — mappings, priority, licence,
 * thresholds — so a completed import stays explainable after any of them is edited. Provider
 * secrets are deliberately excluded: adapter_options can hold API credentials, and this
 * snapshot is readable by every admin who can see the batch.
 */
function buildConfigSnapshot({ provider, batch, permissions, thresholds = {} }) {
    return {
        capturedAt: new Date().toISOString(),
        provider: {
            key: provider.provider_key,
            priority: provider.priority,
            identityField: provider.identity_field,
            updateStrategy: provider.update_strategy,
        },
        // The licence AS IT WAS. If permissions are widened or narrowed later, this records
        // what the run was actually allowed to do at the time.
        license: {
            canImport: Boolean(provider.can_import),
            canStore: Boolean(provider.can_store),
            canDisplay: Boolean(permissions?.canDisplay),
            canPublicServe: Boolean(permissions?.canPublicServe),
            canIndex: Boolean(permissions?.canIndex),
            attributionRequired: Boolean(permissions?.attributionRequired),
            licenseName: provider.license_name || null,
            licenseVersion: provider.license_version || null,
            verifiedAt: provider.license_verified_at || null,
        },
        fieldMapping: { ...(provider.field_mapping || {}), ...(batch.source_config?.columnMapping || {}) },
        thresholds,
        // NOTE: adapter_options is intentionally NOT captured — it can contain API keys.
    };
}

module.exports = { SEVERITY, runPreflight, checksumFile, buildConfigSnapshot };
