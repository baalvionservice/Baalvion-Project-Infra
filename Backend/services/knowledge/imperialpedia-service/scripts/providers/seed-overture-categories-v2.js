/**
 * Second-pass Overture category mapping.
 *
 * The first import left 8,679 active businesses with NO category. A business without a
 * category has no canonical URL — `businessSegments()` returns null — so it can never be
 * served and never be indexed. They were pages we had already paid to import and could not
 * show anyone.
 *
 * 7,224 of them turned out to carry a perfectly good Overture category that this directory
 * simply had no mapping for: `civic_organization`, `historic_site`, `christian_place_of_worship`
 * and 156 others. The remaining 1,390 have no category in the source at all, and 65 are map
 * furniture — bridges, rivers, lakes, fountains — which do not belong in a business directory
 * and are deliberately left unmapped rather than forced into a category that would misdescribe
 * them.
 *
 * Idempotent: every write is findOrCreate + update, so re-running adds only what is new.
 */
const db = require('../../models');
const categoryService = require('../../service/directory/categoryService');
const providerRegistry = require('../../service/directory/providerRegistryService');
const { normalizePlaceName } = require('../../service/directory/normalizationService');

const TAXONOMY = require('./overture-taxonomy-v2.json');
const MAP = require('./overture-category-map-v2.json');
const PROVIDER_KEY = 'overture-places';

async function ensureChild(parentRow, name, sortOrder) {
    const existing = await db.DirectoryCategory.findOne({
        where: { name, parent_id: parentRow.id },
    });
    if (existing) return { row: existing, created: false };
    const row = await categoryService.createCategory(db, {
        name, parentId: parentRow.id, sortOrder,
    });
    return { row, created: true };
}

async function run() {
    let createdRoots = 0;
    let createdChildren = 0;

    // 1. New roots and their children.
    const rootCount = await db.DirectoryCategory.count({ where: { parent_id: null } });
    for (const [i, root] of TAXONOMY.roots.entries()) {
        let rootRow = await db.DirectoryCategory.findOne({
            where: { name: root.name, parent_id: null },
        });
        if (!rootRow) {
            rootRow = await categoryService.createCategory(db, {
                name: root.name, sortOrder: rootCount + i,
            });
            createdRoots += 1;
        }
        // The slug generator must have produced the slug the mapping targets. If it did not,
        // every mapping pointing at this root's children would silently fail to resolve.
        if (rootRow.slug !== root.slug) {
            throw new Error(`Root "${root.name}" slugified to "${rootRow.slug}", expected "${root.slug}"`);
        }
        for (const [j, childName] of root.children.entries()) {
            const { created } = await ensureChild(rootRow, childName, j);
            if (created) createdChildren += 1;
        }
    }

    // 2. Extra children hung off roots that already existed.
    for (const [parentSlug, children] of Object.entries(TAXONOMY.children_of_existing)) {
        const parentRow = await db.DirectoryCategory.findOne({
            where: { slug: parentSlug, parent_id: null },
        });
        if (!parentRow) throw new Error(`Existing root not found: ${parentSlug}`);
        const base = await db.DirectoryCategory.count({ where: { parent_id: parentRow.id } });
        for (const [j, childName] of children.entries()) {
            const { created } = await ensureChild(parentRow, childName, base + j);
            if (created) createdChildren += 1;
        }
    }

    // 3. The mappings themselves.
    const categories = await db.DirectoryCategory.findAll({
        where: { is_active: true }, attributes: ['id', 'slug'],
    });
    const bySlug = new Map(categories.map((c) => [c.slug, c.id]));

    let mapped = 0;
    const missingTargets = [];
    for (const [sourceValue, targetSlug] of Object.entries(MAP)) {
        if (sourceValue === '_comment') continue;
        const categoryId = bySlug.get(targetSlug);
        if (!categoryId) { missingTargets.push(`${sourceValue} -> ${targetSlug}`); continue; }

        // The key MUST come from the service's own normaliser. A hand-rolled toLowerCase
        // produces keys that never match at read time, and the failure is silent: every
        // category just lands in the review queue looking unmapped. That exact bug cost a
        // whole import pass earlier.
        const key = normalizePlaceName(sourceValue);
        const [row] = await db.DirectoryCategoryMapping.findOrCreate({
            where: { source_provider: PROVIDER_KEY, source_value_normalized: key },
            defaults: {
                source_provider: PROVIDER_KEY,
                source_value: sourceValue,
                source_value_normalized: key,
                category_id: categoryId,
                status: 'mapped',
                occurrences: 0,
            },
        });
        await row.update({ category_id: categoryId, status: 'mapped' });
        mapped += 1;
    }

    providerRegistry.invalidate(PROVIDER_KEY);

    if (missingTargets.length) {
        throw new Error(`Mapping targets missing from taxonomy:\n  ${missingTargets.join('\n  ')}`);
    }
    return { createdRoots, createdChildren, mapped };
}

module.exports = { run, MAP, TAXONOMY, PROVIDER_KEY };

if (require.main === module) {
    run()
        .then((r) => {
            console.log(`  roots created    : ${r.createdRoots}`);
            console.log(`  children created : ${r.createdChildren}`);
            console.log(`  mappings seeded  : ${r.mapped}`);
            return db.sequelize.close();
        })
        .catch((e) => { console.error(e.message); process.exit(1); });
}
