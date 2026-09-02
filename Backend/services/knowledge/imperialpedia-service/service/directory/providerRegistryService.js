'use strict';

// Central provider lookup. The importer asks `providerRegistry.get(db, key)` and receives a
// configuration; it never branches on a provider name.
//
// Any `if (provider === 'provider_a')` anywhere outside this file is a bug — provider-specific
// behaviour belongs in the provider ROW (field mapping, adapter options, priority, licence)
// or, if genuinely different, in its own adapter class.

class ProviderError extends Error {
    constructor(message, status = 422, code = 'PROVIDER_ERROR') {
        super(message);
        this.status = status;
        this.code = code;
    }
}

// Short-lived cache: an import resolves the same provider for every one of a million rows,
// and the configuration cannot change mid-batch in any way we want to honour halfway through.
const CACHE_TTL_MS = 30_000;
const cache = new Map();

function cacheKey(key) { return `provider:${key}`; }

function putCache(key, value) {
    cache.set(cacheKey(key), { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

function getCache(key) {
    const hit = cache.get(cacheKey(key));
    if (!hit) return undefined;
    if (hit.expiresAt < Date.now()) {
        cache.delete(cacheKey(key));
        return undefined;
    }
    return hit.value;
}

/** Call after any provider write so the next lookup sees it. */
function invalidate(providerKey = null) {
    if (providerKey) cache.delete(cacheKey(providerKey));
    else cache.clear();
}

/** Returns the provider row, or null. Unknown providers are the caller's problem to report. */
async function find(db, providerKey, { useCache = true } = {}) {
    if (!providerKey) return null;
    if (useCache) {
        const cached = getCache(providerKey);
        if (cached !== undefined) return cached;
    }
    const provider = await db.DirectoryProvider.findOne({ where: { provider_key: providerKey } });
    if (useCache) putCache(providerKey, provider);
    return provider;
}

/**
 * Resolves a provider for an IMPORT. Throws with a clear message rather than importing under
 * a guessed configuration:
 *   - unknown provider  -> 422
 *   - disabled provider -> 409 (existing data is untouched; only new imports stop)
 *   - can_import false  -> 403
 */
async function requireImportable(db, providerKey, { useCache = true } = {}) {
    const provider = await find(db, providerKey, { useCache });
    if (!provider) {
        throw new ProviderError(`Unknown provider "${providerKey}"`, 422, 'UNKNOWN_PROVIDER');
    }
    if (!provider.enabled) {
        throw new ProviderError(`Provider "${providerKey}" is disabled; new imports are rejected`, 409, 'PROVIDER_DISABLED');
    }
    if (!provider.can_import) {
        throw new ProviderError(
            `Provider "${providerKey}" has no recorded import permission (can_import is false)`,
            403, 'LICENSE_FORBIDS_IMPORT',
        );
    }
    if (!provider.can_store) {
        throw new ProviderError(
            `Provider "${providerKey}" has no recorded storage permission (can_store is false)`,
            403, 'LICENSE_FORBIDS_STORE',
        );
    }
    return provider;
}

async function list(db, { enabledOnly = false } = {}) {
    const where = enabledOnly ? { enabled: true } : {};
    return db.DirectoryProvider.findAll({ where, order: [['priority', 'DESC'], ['name', 'ASC']] });
}

/**
 * Licence view used by rendering and indexing. Deliberately conservative: a missing provider
 * grants nothing, because "we do not know the licence" must never read as "anything goes".
 */
function permissions(provider) {
    if (!provider) {
        return {
            canDisplay: false, canPublicServe: false, canIndex: false,
            attributionRequired: false, attributionText: null,
        };
    }
    return {
        canDisplay: Boolean(provider.can_display),
        canPublicServe: Boolean(provider.can_public_serve),
        // Indexing additionally requires the right to serve the page publicly at all —
        // an indexable page nobody may serve is incoherent.
        canIndex: Boolean(provider.can_index && provider.can_public_serve),
        attributionRequired: Boolean(provider.attribution_required),
        attributionText: provider.attribution_text || null,
    };
}

/**
 * Licence view for a BUSINESS, which is not the same question as for a provider row.
 *
 * There are three distinct states, and collapsing them is how a directory either 404s its own
 * first-party listings or publishes data it has no licence to show:
 *
 *   - a provider row was loaded          -> use its recorded permissions, verbatim
 *   - the row claims an external source   -> grant NOTHING. A business that says it came from
 *     but no provider resolved               a dataset whose licence we cannot read is exactly
 *                                            the case where "unknown" must not mean "allowed"
 *   - the row claims no external source   -> first-party. We created it, there is no third
 *     at all                                 party's licence to respect, so it is servable
 *
 * `source_provider` is the tell: the importer always stamps it, so its absence together with
 * an absent `primary_provider_id` means nothing external ever claimed this record.
 */
function permissionsForBusiness(business, provider = null) {
    if (provider) return permissions(provider);

    const claimsExternalSource = Boolean(
        business && (business.source_provider || business.primary_provider_id)
    );
    if (claimsExternalSource) return permissions(null);

    return {
        canDisplay: true, canPublicServe: true, canIndex: true,
        attributionRequired: false, attributionText: null,
        firstParty: true,
    };
}

/** Adapter options merged from the provider row and the batch's own overrides. */
function adapterConfigFor(provider, batchConfig = {}) {
    return {
        ...(provider.adapter_options || {}),
        ...batchConfig,
        format: batchConfig.format || provider.adapter || provider.source_type,
        // Computed AFTER the spreads: batchConfig also carries a `columnMapping`, and letting
        // it through the spread would replace the provider's field mapping wholesale instead
        // of layering on top of it — silently un-mapping every column the batch did not name.
        columnMapping: { ...(provider.field_mapping || {}), ...(batchConfig.columnMapping || {}) },
    };
}

module.exports = {
    ProviderError,
    find,
    requireImportable,
    list,
    permissions,
    permissionsForBusiness,
    adapterConfigFor,
    invalidate,
    CACHE_TTL_MS,
};
