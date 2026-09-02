'use strict';

const { normalizePlaceName } = require('./normalizationService');

// Explicit geography aliases: "CA" -> California, "Bombay" -> Mumbai.
//
// The rule that governs this module: AN ALIAS IS A HUMAN DECISION. There is no function here
// that lets the importer create one, and no inference that turns a near-match into a
// permanent mapping. That restraint is the point — an importer able to mint its own aliases
// would quietly promote every misspelling in a ten-million-row feed into canonical geography,
// and the damage would be invisible until someone noticed three cities named after one place.
//
// Unknown geography therefore goes to the review queue instead. A reviewer who confirms it
// creates the alias, and every subsequent import resolves it automatically.
//
// Resolution order in locationResolverService is: exact match -> ALIAS (here) -> coordinates
// -> fuzzy (review only). Aliases sit above coordinates because a verified human mapping is
// better evidence than a point that merely lands nearby.

const CONFIDENCE = {
    EXACT: 'exact',
    ALIAS: 'alias',
    PROVIDER_MAPPING: 'provider_mapping',
    COORDINATE: 'coordinate',
    FUZZY: 'fuzzy',
    UNRESOLVED: 'unresolved',
};

// Which resolution levels may publish without a human looking first. Configurable, but the
// default deliberately excludes FUZZY: a fuzzy geographic match is a guess, and a guess that
// publishes is a business shown in the wrong city.
const AUTO_PUBLISH_CONFIDENCE = new Set([
    CONFIDENCE.EXACT, CONFIDENCE.ALIAS, CONFIDENCE.PROVIDER_MAPPING, CONFIDENCE.COORDINATE,
]);

const isAutoPublishable = (confidence) => AUTO_PUBLISH_CONFIDENCE.has(confidence);

/** The one normalisation used for both writing and looking up an alias. */
function aliasKey(value) {
    return normalizePlaceName(value) || '';
}

/**
 * In-request alias cache.
 *
 * An import resolves the same handful of place names across millions of rows; without this,
 * every row would issue an alias query per level. Scoped to one run so an alias added
 * mid-import is picked up by the next one rather than being cached for the process lifetime.
 */
class AliasCache {
    constructor(db, { providerId = null } = {}) {
        this.db = db;
        this.providerId = providerId;
        this.cache = new Map();
    }

    cacheKey(entityType, value, parent) {
        return [entityType, aliasKey(value), parent.countryId || '', parent.regionId || ''].join('|');
    }

    /**
     * Finds the canonical entity id an alias points at, or null.
     *
     * A provider-scoped alias wins over a global one: "CA" meaning Canada in one feed must not
     * be overridden by a global mapping to California. Ordering is done in SQL so the
     * preference is applied by the query, not by whichever row Postgres returned first.
     */
    async resolve(entityType, value, { countryId = null, regionId = null } = {}) {
        const normalized = aliasKey(value);
        if (!normalized) return null;

        const key = this.cacheKey(entityType, value, { countryId, regionId });
        if (this.cache.has(key)) return this.cache.get(key);

        const { Op } = require('sequelize');
        const rows = await this.db.DirectoryGeographyAlias.findAll({
            where: {
                entity_type: entityType,
                alias_normalized: normalized,
                is_active: true,
                // Global aliases plus any scoped to this provider.
                provider_id: this.providerId ? { [Op.or]: [null, this.providerId] } : null,
                // A parent-scoped alias only applies inside that parent; an unscoped one
                // applies anywhere.
                parent_country_id: countryId ? { [Op.or]: [null, countryId] } : null,
                parent_region_id: regionId ? { [Op.or]: [null, regionId] } : null,
            },
            order: [
                // Most specific first: provider-scoped, then region-scoped, then country.
                [this.db.sequelize.literal('provider_id IS NULL'), 'ASC'],
                [this.db.sequelize.literal('parent_region_id IS NULL'), 'ASC'],
                [this.db.sequelize.literal('parent_country_id IS NULL'), 'ASC'],
            ],
            limit: 1,
        });

        const entityId = rows.length ? rows[0].entity_id : null;
        this.cache.set(key, entityId);
        return entityId;
    }
}

/**
 * Records an alias. Called by a reviewer's approval, never by the importer.
 *
 * `createdBy` is required in spirit — an alias changes how every future import resolves, so
 * it carries attribution. Idempotent: approving the same mapping twice reactivates rather
 * than failing, because a reviewer repeating themselves is not an error.
 */
async function createAlias(db, {
    entityType, entityId, alias, providerId = null,
    parentCountryId = null, parentRegionId = null,
    createdBy = null, source = 'manual', notes = null,
}, { transaction = null } = {}) {
    if (!db.DirectoryGeographyAlias.ENTITY_TYPES.includes(entityType)) {
        throw Object.assign(new Error(`Unknown geography entity type "${entityType}"`), { status: 422 });
    }
    const normalized = aliasKey(alias);
    if (!normalized) {
        throw Object.assign(new Error('Alias cannot be empty after normalisation'), { status: 422 });
    }

    const [row, created] = await db.DirectoryGeographyAlias.findOrCreate({
        where: {
            entity_type: entityType,
            alias_normalized: normalized,
            provider_id: providerId,
            parent_country_id: parentCountryId,
            parent_region_id: parentRegionId,
        },
        defaults: {
            entity_type: entityType, entity_id: entityId,
            alias: String(alias).trim(), alias_normalized: normalized,
            provider_id: providerId,
            parent_country_id: parentCountryId, parent_region_id: parentRegionId,
            created_by: createdBy, source, notes, is_active: true,
        },
        transaction,
    });
    if (!created) {
        await row.update({ entity_id: entityId, is_active: true, created_by: createdBy, notes }, { transaction });
    }
    return row;
}

/** Deactivates rather than deletes: a retired alias stays auditable. */
async function deactivateAlias(db, aliasId, { transaction = null } = {}) {
    const row = await db.DirectoryGeographyAlias.findByPk(aliasId, { transaction });
    if (!row) return null;
    await row.update({ is_active: false }, { transaction });
    return row;
}

async function listAliases(db, { entityType = null, providerId = null, page = 1, perPage = 50 } = {}) {
    const where = { is_active: true };
    if (entityType) where.entity_type = entityType;
    if (providerId) where.provider_id = providerId;
    const limit = Math.min(Math.max(Number(perPage) || 50, 1), 200);
    return db.DirectoryGeographyAlias.findAndCountAll({
        where, limit, offset: (Math.max(Number(page) || 1, 1) - 1) * limit,
        order: [['entity_type', 'ASC'], ['alias_normalized', 'ASC']],
    });
}

module.exports = {
    CONFIDENCE, AUTO_PUBLISH_CONFIDENCE, isAutoPublishable,
    aliasKey, AliasCache, createAlias, deactivateAlias, listAliases,
};
