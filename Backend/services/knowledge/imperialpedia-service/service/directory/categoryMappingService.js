'use strict';

const { Op } = require('sequelize');
const { normalizePlaceName } = require('./normalizationService');

// Provider taxonomy -> our taxonomy.
//
// This layer exists to stop a messy provider feed from spawning thousands of junk category
// pages. There is deliberately NO code path that creates a directory_categories row from
// source data: an unmapped value is recorded (with an occurrence count, so the highest-volume
// ones get attention first) and the business is imported without that category.
//
// The raw source value is always preserved for auditing.

/** Case/accent-insensitive lookup key. Reuses the place-name normaliser: same rules apply. */
function mappingKey(value) {
    return normalizePlaceName(value);
}

/**
 * Resolves source category strings to directory category ids.
 * Returns { categoryIds, unmapped, ignored } — never throws on an unknown value.
 */
async function resolveCategories(db, provider, sourceValues, { transaction = null } = {}) {
    const values = (Array.isArray(sourceValues) ? sourceValues : [sourceValues])
        .map((v) => (v == null ? null : String(v).trim()))
        .filter(Boolean);

    if (!values.length) return { categoryIds: [], unmapped: [], ignored: [] };

    const keys = [...new Set(values.map(mappingKey).filter(Boolean))];
    if (!keys.length) return { categoryIds: [], unmapped: [], ignored: [] };

    const rows = await db.DirectoryCategoryMapping.findAll({
        where: { source_provider: provider, source_value_normalized: { [Op.in]: keys } },
        transaction,
    });
    const byKey = new Map(rows.map((r) => [r.source_value_normalized, r]));

    const categoryIds = [];
    const unmapped = [];
    const ignored = [];

    for (const value of values) {
        const key = mappingKey(value);
        if (!key) continue;
        const mapping = byKey.get(key);

        if (mapping && mapping.status === 'mapped' && mapping.category_id) {
            if (!categoryIds.includes(mapping.category_id)) categoryIds.push(mapping.category_id);
        } else if (mapping && mapping.status === 'ignored') {
            ignored.push(value);
        } else {
            unmapped.push(value);
        }
    }

    return { categoryIds, unmapped, ignored };
}

/**
 * Records unmapped source values so an admin can map the common ones.
 * Uses an atomic increment rather than read-modify-write — concurrent import workers hitting
 * the same category value must not lose counts to a lost update.
 */
async function recordUnmapped(db, provider, values, { transaction = null } = {}) {
    for (const value of [...new Set(values)]) {
        const key = mappingKey(value);
        if (!key) continue;
        const [row, created] = await db.DirectoryCategoryMapping.findOrCreate({
            where: { source_provider: provider, source_value_normalized: key },
            defaults: {
                source_provider: provider,
                source_value: value.slice(0, 255),
                source_value_normalized: key,
                status: 'pending',
                occurrences: 1,
            },
            transaction,
        });
        if (!created) await row.increment('occurrences', { by: 1, transaction });
    }
}

/**
 * Applies a newly-mapped category to businesses that were already imported carrying that
 * source value.
 *
 * Without this, mapping is a dead letter for existing data: a re-import of the identical file
 * is detected as unchanged (by content hash) and short-circuits, so the mapping would only
 * ever affect records that happen to change later. Mapping is an admin action, so it carries
 * its own effect rather than waiting for one.
 *
 * Bounded and idempotent: it reads the stored normalized payloads for this provider and adds
 * the category to businesses that do not already have it.
 */
async function backfillMappedCategory(db, mapping, { limit = 50000 } = {}) {
    if (mapping.status !== 'mapped' || !mapping.category_id) return { scanned: 0, updated: 0 };

    const records = await db.DirectoryImportRecord.findAll({
        attributes: ['business_id', 'normalized_payload'],
        where: {
            business_id: { [Op.ne]: null },
            normalized_payload: { [Op.ne]: null },
        },
        include: [{
            association: 'batch',
            attributes: [],
            required: true,
            where: { source_provider: mapping.source_provider },
        }],
        limit,
    });

    let updated = 0;
    const seen = new Set();
    for (const record of records) {
        const categories = record.normalized_payload?.categories || [];
        const matches = categories.some((value) => mappingKey(value) === mapping.source_value_normalized);
        if (!matches || seen.has(record.business_id)) continue;
        seen.add(record.business_id);

        const [, created] = await db.DirectoryBusinessCategory.findOrCreate({
            where: { business_id: record.business_id, category_id: mapping.category_id },
            defaults: { business_id: record.business_id, category_id: mapping.category_id, is_primary: false },
        });
        if (created) updated += 1;
    }
    return { scanned: records.length, updated };
}

/** Admin action: point a source value at one of our categories, and apply it retroactively. */
async function mapCategory(db, mappingId, categoryId, reviewedBy, { backfill = true } = {}) {
    const mapping = await db.DirectoryCategoryMapping.findByPk(mappingId);
    if (!mapping) throw Object.assign(new Error('Category mapping not found'), { status: 404 });

    const category = await db.DirectoryCategory.findByPk(categoryId);
    if (!category) throw Object.assign(new Error('Target category does not exist'), { status: 422 });

    await mapping.update({ category_id: categoryId, status: 'mapped', reviewed_by: reviewedBy || null });
    if (backfill) mapping.backfill = await backfillMappedCategory(db, mapping);
    return mapping;
}

/** Admin action: deliberately drop a source value ("Other", "Uncategorized", ...). */
async function ignoreCategory(db, mappingId, reviewedBy) {
    const mapping = await db.DirectoryCategoryMapping.findByPk(mappingId);
    if (!mapping) throw Object.assign(new Error('Category mapping not found'), { status: 404 });
    return mapping.update({ category_id: null, status: 'ignored', reviewed_by: reviewedBy || null });
}

module.exports = { mappingKey, resolveCategories, recordUnmapped, mapCategory, ignoreCategory, backfillMappedCategory };
