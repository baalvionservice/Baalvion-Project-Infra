'use strict';

const db = require('../models');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');
const providerRegistry = require('../service/directory/providerRegistryService');
const conflictResolution = require('../service/directory/conflictResolutionService');
const {
    createProviderSchema, updateProviderSchema, setProviderEnabledSchema,
    verifyLicenseSchema, listImportsQuerySchema,
} = require('../validators/directorySchemas');

// Admin management of the provider registry. Configuring a provider here is the ONLY step
// required to ingest a new licensed dataset — no code change, no deploy.

const ADMIN_ROLES = ['admin', 'owner', 'super_admin', 'system'];
const isAdmin = (req) => (req.auth?.roles || []).some((r) => ADMIN_ROLES.includes(r));
const actor = (req) => (req.auth?.sub ? String(req.auth.sub) : null);

const validate = (schema, data) => {
    const result = schema.safeParse(data);
    if (!result.success) {
        const err = new AppError('VALIDATION_ERROR', 'Validation failed', 400);
        err.details = result.error.flatten();
        throw err;
    }
    return result.data;
};

const requireAdmin = (req) => {
    if (!isAdmin(req)) throw new AppError('FORBIDDEN', 'Admin role required', 403);
};

/**
 * Public shape of a provider.
 *
 * `adapter_options` is deliberately NOT returned: it is where API credentials live. The
 * response reports only WHICH option keys are set, never their values, so an admin can see
 * that a token is configured without the endpoint becoming a credential-exfiltration route.
 */
const serializeProvider = (p) => ({
    id: p.id,
    providerKey: p.provider_key,
    name: p.name,
    sourceType: p.source_type,
    adapter: p.adapter,
    enabled: p.enabled,
    priority: p.priority,
    identityField: p.identity_field,
    updateStrategy: p.update_strategy,
    fieldMapping: p.field_mapping,
    categoryMapping: p.category_mapping,
    locationRules: p.location_rules,
    adapterOptionKeys: Object.keys(p.adapter_options || {}),
    license: {
        canImport: p.can_import,
        canStore: p.can_store,
        canDisplay: p.can_display,
        canPublicServe: p.can_public_serve,
        canIndex: p.can_index,
        attributionRequired: p.attribution_required,
        attributionText: p.attribution_text,
        licenseName: p.license_name,
        licenseUrl: p.license_url,
        licenseVersion: p.license_version,
        licenseVerifiedAt: p.license_verified_at,
        licenseVerifiedBy: p.license_verified_by,
    },
    notes: p.notes,
    businessCount: p.business_count,
    lastImportAt: p.last_import_at,
});

// Maps the camelCase API shape onto the snake_case row.
function toRow(input) {
    const row = {};
    const map = {
        providerKey: 'provider_key', name: 'name', sourceType: 'source_type', adapter: 'adapter',
        enabled: 'enabled', priority: 'priority', identityField: 'identity_field',
        updateStrategy: 'update_strategy', fieldMapping: 'field_mapping',
        categoryMapping: 'category_mapping', locationRules: 'location_rules',
        adapterOptions: 'adapter_options',
    };
    for (const [from, to] of Object.entries(map)) {
        if (input[from] !== undefined) row[to] = input[from];
    }
    if (input.license) {
        const l = input.license;
        const licenceMap = {
            canImport: 'can_import', canStore: 'can_store', canDisplay: 'can_display',
            canPublicServe: 'can_public_serve', canIndex: 'can_index',
            attributionRequired: 'attribution_required', attributionText: 'attribution_text',
            licenseName: 'license_name', licenseUrl: 'license_url',
            licenseVersion: 'license_version', notes: 'notes',
        };
        for (const [from, to] of Object.entries(licenceMap)) {
            if (l[from] !== undefined) row[to] = l[from];
        }
    }
    return row;
}

exports.listProviders = async (req, res, next) => {
    try {
        requireAdmin(req);
        const providers = await providerRegistry.list(db);
        sendSuccess(req, res, { providers: providers.map(serializeProvider) });
    } catch (err) { next(err); }
};

exports.getProvider = async (req, res, next) => {
    try {
        requireAdmin(req);
        const provider = await providerRegistry.find(db, req.params.providerKey, { useCache: false });
        if (!provider) throw new AppError('NOT_FOUND', 'Provider not found', 404);

        const [sourceCount, activeSources, recentBatches] = await Promise.all([
            db.DirectoryBusinessSource.count({ where: { provider_id: provider.id } }),
            db.DirectoryBusinessSource.count({ where: { provider_id: provider.id, status: 'active' } }),
            db.DirectoryImportBatch.findAll({
                where: { provider_id: provider.id },
                order: [['created_at', 'DESC']], limit: 10,
            }),
        ]);

        sendSuccess(req, res, {
            ...serializeProvider(provider),
            statistics: {
                sourceRecords: sourceCount,
                activeSourceRecords: activeSources,
                missingInLatest: sourceCount - activeSources,
            },
            recentImports: recentBatches.map((b) => ({
                id: b.id, status: b.status, sourceName: b.source_name,
                processed: b.processed_records, created: b.created_records,
                updated: b.updated_records, failed: b.failed_records,
                startedAt: b.started_at, finishedAt: b.finished_at,
            })),
        });
    } catch (err) { next(err); }
};

exports.createProvider = async (req, res, next) => {
    try {
        requireAdmin(req);
        const input = validate(createProviderSchema, req.body);

        const existing = await providerRegistry.find(db, input.providerKey, { useCache: false });
        if (existing) throw new AppError('CONFLICT', `Provider "${input.providerKey}" already exists`, 409);

        // Created disabled with every permission false unless explicitly stated. A provider
        // must be deliberately switched on, never on by accident.
        const provider = await db.DirectoryProvider.create({ ...toRow(input), enabled: input.enabled === true });
        providerRegistry.invalidate(input.providerKey);
        sendSuccess(req, res, serializeProvider(provider), 201);
    } catch (err) { next(err); }
};

exports.updateProvider = async (req, res, next) => {
    try {
        requireAdmin(req);
        const input = validate(updateProviderSchema, req.body);
        const provider = await providerRegistry.find(db, req.params.providerKey, { useCache: false });
        if (!provider) throw new AppError('NOT_FOUND', 'Provider not found', 404);

        const priorityChanged = input.priority !== undefined && input.priority !== provider.priority;
        await provider.update(toRow(input));
        providerRegistry.invalidate(provider.provider_key);

        // Priority decides field conflicts, so changing it changes the canonical values of
        // every business this provider contributes to. Re-projecting is what makes priority
        // configuration take effect without re-importing anything.
        let reprojected = 0;
        if (priorityChanged) {
            const sources = await db.DirectoryBusinessSource.findAll({
                where: { provider_id: provider.id }, attributes: ['business_id'], group: ['business_id'], raw: true,
            });
            for (const { business_id: businessId } of sources) {
                await conflictResolution.reprojectBusiness(db, businessId);
                reprojected += 1;
            }
        }

        sendSuccess(req, res, { ...serializeProvider(provider), reprojectedBusinesses: reprojected });
    } catch (err) { next(err); }
};

exports.setProviderEnabled = async (req, res, next) => {
    try {
        requireAdmin(req);
        const { enabled } = validate(setProviderEnabledSchema, req.body);
        const provider = await providerRegistry.find(db, req.params.providerKey, { useCache: false });
        if (!provider) throw new AppError('NOT_FOUND', 'Provider not found', 404);

        await provider.update({ enabled });
        providerRegistry.invalidate(provider.provider_key);

        // Disabling stops NEW imports. Existing records are deliberately untouched — pulling
        // a provider's data is a separate, explicit decision with its own consequences.
        const dependentSources = await db.DirectoryBusinessSource.count({ where: { provider_id: provider.id } });
        const soleSourceBusinesses = await db.sequelize.query(`
            SELECT COUNT(*)::int AS count FROM (
                SELECT business_id FROM imperialpedia.directory_business_sources
                 GROUP BY business_id HAVING COUNT(DISTINCT provider_id) = 1
                    AND MIN(provider_id::text) = :providerId
            ) t
        `, { replacements: { providerId: provider.id }, type: db.Sequelize.QueryTypes.SELECT });

        sendSuccess(req, res, {
            providerKey: provider.provider_key,
            enabled: provider.enabled,
            impact: {
                dependentSourceRecords: dependentSources,
                // Businesses that would have no remaining source if this provider's data were
                // removed — the blast radius an operator needs before removing a provider.
                businessesWithThisProviderAsOnlySource: soleSourceBusinesses[0]?.count ?? 0,
                existingDataRetained: true,
            },
        });
    } catch (err) { next(err); }
};

exports.verifyLicense = async (req, res, next) => {
    try {
        requireAdmin(req);
        const input = validate(verifyLicenseSchema, req.body);
        const provider = await providerRegistry.find(db, req.params.providerKey, { useCache: false });
        if (!provider) throw new AppError('NOT_FOUND', 'Provider not found', 404);

        await provider.update({
            ...toRow({ license: input }),
            license_verified_at: new Date(),
            license_verified_by: actor(req),
        });
        providerRegistry.invalidate(provider.provider_key);
        sendSuccess(req, res, serializeProvider(provider));
    } catch (err) { next(err); }
};

exports.listProviderSources = async (req, res, next) => {
    try {
        requireAdmin(req);
        const { page, perPage } = validate(listImportsQuerySchema, req.query);
        const provider = await providerRegistry.find(db, req.params.providerKey, { useCache: false });
        if (!provider) throw new AppError('NOT_FOUND', 'Provider not found', 404);

        const { rows, count } = await db.DirectoryBusinessSource.findAndCountAll({
            where: { provider_id: provider.id },
            include: [{ association: 'business', attributes: ['id', 'name', 'slug', 'status'] }],
            limit: perPage, offset: (page - 1) * perPage, order: [['last_seen_at', 'DESC']],
        });

        sendSuccess(req, res, {
            sources: rows.map((s) => ({
                id: s.id, externalId: s.external_id, status: s.status,
                firstSeenAt: s.first_seen_at, lastSeenAt: s.last_seen_at,
                lastImportBatchId: s.last_import_batch_id,
                business: s.business ? { id: s.business.id, name: s.business.name, slug: s.business.slug, status: s.business.status } : null,
            })),
            meta: { page, perPage, total: count, totalPages: Math.max(1, Math.ceil(count / perPage)) },
        });
    } catch (err) { next(err); }
};
