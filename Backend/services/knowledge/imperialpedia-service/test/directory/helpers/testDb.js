'use strict';

// Boots the real models against the local Postgres for integration tests.
//
// config/appConfig.js deliberately refuses to load without JWT/internal-secret env vars —
// that guard protects the running service and must stay. These are throwaway local-only
// values set before the module loads, so the guard is satisfied without weakening it.

const REQUIRED_DEFAULTS = {
    JWT_PUBLIC_KEY: 'test-only-not-a-real-key',
    JWT_ACCESS_SECRET: 'test-only',
    JWT_REFRESH_SECRET: 'test-only',
    INTERNAL_SERVICE_SECRET: 'test-only',
    DB_HOST: 'localhost',
    DB_PORT: '5432',
    DB_NAME: 'baalvion_db',
    DB_USER: 'baalvion',
    DB_PASSWORD: 'baalvion_dev_pass',
    DB_SSL: 'false',
    // 'test' (not 'development') so models/index.js turns Sequelize SQL logging off —
    // otherwise every assertion is buried under query dumps.
    NODE_ENV: 'test',
};

for (const [key, value] of Object.entries(REQUIRED_DEFAULTS)) {
    if (!process.env[key]) process.env[key] = value;
}

const db = require('../../../models');

/** Skips an integration suite cleanly when no local Postgres is available. */
async function isDatabaseAvailable() {
    try {
        await db.sequelize.authenticate();
        return true;
    } catch {
        return false;
    }
}

/**
 * Registers (or refreshes) a fully-permissioned mock provider for a suite.
 *
 * The pipeline is provider-gated by design — an unregistered, disabled or unlicensed provider
 * cannot import — so every integration suite must declare the provider it acts as. Licence
 * flags are set explicitly here, exactly as an admin would have to, rather than defaulting on.
 */
async function ensureTestProvider(providerKey, overrides = {}) {
    const defaults = {
        provider_key: providerKey,
        name: `Test provider ${providerKey}`,
        source_type: 'csv',
        adapter: 'csv',
        enabled: true,
        priority: 50,
        identity_field: 'external_id',
        update_strategy: 'incremental',
        can_import: true,
        can_store: true,
        can_display: true,
        can_public_serve: true,
        can_index: true,
        license_name: 'Synthetic test fixture (not a real licence)',
        license_verified_at: new Date(),
        ...overrides,
    };
    const [provider] = await db.DirectoryProvider.findOrCreate({
        where: { provider_key: providerKey },
        defaults,
    });
    await provider.update(defaults);
    require('../../../service/directory/providerRegistryService').invalidate(providerKey);
    return provider;
}

/** Removes everything a test created, keyed by provider, so suites never leak into each other. */
async function cleanupProvider(provider) {
    const businesses = await db.DirectoryBusiness.findAll({
        where: { source_provider: provider }, attributes: ['id'], raw: true,
    });
    const ids = businesses.map((b) => b.id);
    if (ids.length) {
        await db.DirectoryDuplicateCandidate.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessCategory.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessSlugHistory.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessSource.destroy({ where: { business_id: ids } });
        await db.DirectoryBusiness.destroy({ where: { id: ids } });
    }
    const batches = await db.DirectoryImportBatch.findAll({
        where: { source_provider: provider }, attributes: ['id'], raw: true,
    });
    const batchIds = batches.map((b) => b.id);
    if (batchIds.length) {
        await db.DirectoryLocationReview.destroy({ where: { import_batch_id: batchIds } });
        await db.DirectoryImportRecord.destroy({ where: { batch_id: batchIds } });
        await db.DirectoryImportBatch.destroy({ where: { id: batchIds } });
    }
    await db.DirectoryCategoryMapping.destroy({ where: { source_provider: provider } });

    // Source rows reference the provider with ON DELETE RESTRICT, so they must go first.
    const providerRow = await db.DirectoryProvider.findOne({ where: { provider_key: provider } });
    if (providerRow) {
        await db.DirectoryBusinessSource.destroy({ where: { provider_id: providerRow.id } });
        await db.DirectoryProvider.destroy({ where: { id: providerRow.id } });
    }
    require('../../../service/directory/providerRegistryService').invalidate(provider);
}

module.exports = { db, isDatabaseAvailable, cleanupProvider, ensureTestProvider };
