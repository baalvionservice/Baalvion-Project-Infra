/**
 * Applies name-based leaf refinement to already-imported businesses.
 *
 * See service/directory/categoryRefinementService.js for why this is safe: a rule fires only
 * when the name matches AND the business already sits in the rule's root, so a dental supply
 * shop is never filed under Dentists.
 *
 * The leaf is attached with is_primary = false. Making it primary would change
 * primaryCategoryOf and therefore the CANONICAL URL, silently 301-ing pages that may already
 * be indexed. As a secondary the listing appears on the leaf page — the entire point — and its
 * own URL does not move.
 *
 *   node scripts/refine-categories.js --city=chicago [--dry-run]
 */
const db = require('../models');
const refine = require('../service/directory/categoryRefinementService');
const statsService = require('../service/directory/statsService');

const CHUNK = 2000;

function arg(name, fallback = null) {
    const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.split('=').slice(1).join('=') : fallback;
}

async function run({ citySlug = null, dryRun = false } = {}) {
    // leaf slug -> { id, parentSlug }. A rule naming a category nobody created must fail
    // loudly here rather than silently attaching nothing for the rest of the run.
    const categories = await db.sequelize.query(`
        SELECT c.id, c.slug, p.slug AS parent_slug
          FROM imperialpedia.directory_categories c
          LEFT JOIN imperialpedia.directory_categories p ON p.id = c.parent_id
         WHERE c.is_active = true
    `, { type: db.Sequelize.QueryTypes.SELECT });
    const bySlug = new Map(categories.map((c) => [c.slug, c]));

    const missing = refine.RULES
        .filter((r) => !bySlug.has(r.leaf))
        .map((r) => r.leaf);
    if (missing.length) {
        throw new Error(`Rules name categories that do not exist: ${[...new Set(missing)].join(', ')}`);
    }
    const wrongParent = refine.RULES.filter((r) => bySlug.get(r.leaf).parent_slug !== r.root);
    if (wrongParent.length) {
        throw new Error(
            'Rules whose leaf is not a child of the stated root:\n  '
            + wrongParent.map((r) => `${r.leaf} is under ${bySlug.get(r.leaf).parent_slug}, rule says ${r.root}`).join('\n  '),
        );
    }

    let city = null;
    if (citySlug) {
        city = await db.DirectoryCity.findOne({ where: { slug: citySlug } });
        if (!city) throw new Error(`No city with slug "${citySlug}"`);
    }

    let scanned = 0; let refined = 0; let attachments = 0;
    let lastId = '00000000-0000-0000-0000-000000000000';

    for (;;) {
        // Keyset paging: this loop INSERTS category rows, and an OFFSET over a set whose
        // membership it is changing steps over rows it never examined.
        const rows = await db.sequelize.query(`
            SELECT b.id, b.name,
                   array_agg(DISTINCT coalesce(p.slug, c.slug)) AS root_slugs,
                   array_agg(DISTINCT c.slug)                   AS own_slugs
              FROM imperialpedia.directory_businesses b
              JOIN imperialpedia.directory_business_categories bc ON bc.business_id = b.id
              JOIN imperialpedia.directory_categories c ON c.id = bc.category_id
              LEFT JOIN imperialpedia.directory_categories p ON p.id = c.parent_id
             WHERE b.status = 'active'
               AND b.id > :lastId
               ${city ? 'AND b.city_id = :cityId' : ''}
             GROUP BY b.id, b.name
             ORDER BY b.id
             LIMIT :limit
        `, {
            replacements: { lastId, limit: CHUNK, ...(city ? { cityId: city.id } : {}) },
            type: db.Sequelize.QueryTypes.SELECT,
        });
        if (!rows.length) break;
        lastId = rows[rows.length - 1].id;

        const inserts = [];
        for (const row of rows) {
            scanned += 1;
            const leaves = refine.leavesFor({ name: row.name, rootSlugs: row.root_slugs });
            if (!leaves.length) continue;
            // Never re-attach one it already has, and never touch a business that has already
            // been categorised at leaf level by the provider — that classification is better
            // evidence than a name.
            const have = new Set(row.own_slugs);
            const toAdd = leaves.filter((l) => !have.has(l));
            if (!toAdd.length) continue;
            refined += 1;
            for (const leaf of toAdd) {
                inserts.push({ business_id: row.id, category_id: bySlug.get(leaf).id });
            }
        }

        if (inserts.length && !dryRun) {
            await db.DirectoryBusinessCategory.bulkCreate(
                inserts.map((i) => ({ ...i, is_primary: false })),
                { ignoreDuplicates: true },
            );
        }
        attachments += inserts.length;
        process.stdout.write(`\r  scanned ${scanned.toLocaleString()}  refined ${refined.toLocaleString()}   `);
    }
    process.stdout.write('\n');

    if (!dryRun && attachments) await statsService.recomputeAll(db);
    return { scanned, refined, attachments };
}

module.exports = { run };

if (require.main === module) {
    run({ citySlug: arg('city'), dryRun: process.argv.includes('--dry-run') })
        .then((r) => {
            console.log(`  businesses scanned : ${r.scanned.toLocaleString()}`);
            console.log(`  businesses refined : ${r.refined.toLocaleString()}`);
            console.log(`  categories attached: ${r.attachments.toLocaleString()}`);
            return db.sequelize.close();
        })
        .catch((e) => { console.error(e.message); process.exit(1); });
}
