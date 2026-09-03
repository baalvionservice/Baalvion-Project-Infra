/**
 * Attaches categories to businesses that were imported before their source category had a
 * mapping. Reads the category back out of each record's stored raw_payload — the importer
 * keeps it, so this needs no re-download and no network access.
 *
 * Only touches businesses that currently have NO category at all. A business that already has
 * one was categorised by a mapping that was correct at import time, and silently re-deriving
 * it here would let a later mapping edit rewrite history for records nobody asked to change.
 *
 * Recomputes completeness afterwards, because category presence is one of its inputs: a record
 * that gains a category has genuinely become more complete and its indexability may flip.
 */
const db = require('../../models');
const categoryMapping = require('../../service/directory/categoryMappingService');
const businessService = require('../../service/directory/businessService');
const quality = require('../../service/directory/qualityService');
const statsService = require('../../service/directory/statsService');

const PROVIDER_KEY = 'overture-places';
const CHUNK = 500;

async function run({ dryRun = false } = {}) {
    const [[{ count: pending }]] = await db.sequelize.query(`
        SELECT COUNT(*)::int AS count
          FROM imperialpedia.directory_businesses b
         WHERE b.status = 'active'
           AND NOT EXISTS (SELECT 1 FROM imperialpedia.directory_business_categories bc
                            WHERE bc.business_id = b.id)
    `);

    let scanned = 0;
    let attached = 0;
    let stillUnmapped = 0;
    let noSourceCategory = 0;
    const cache = new Map();

    // Keyset pagination, not OFFSET. Attaching a category removes a row from this result set,
    // so an advancing OFFSET would step straight over the rows that shifted down into the
    // window it just left — the same fault that silently truncated the sitemap to 12% of its
    // advertised size. Paging on the last id read is stable no matter what the loop mutates.
    //
    // DISTINCT ON (b.id) because a business that absorbed a duplicate holds MORE THAN ONE
    // import record. Without it the same business is returned once per source row and the
    // second attach violates the (business_id, category_id) unique constraint.
    let lastId = '00000000-0000-0000-0000-000000000000';
    for (;;) {
        const rows = await db.sequelize.query(`
            SELECT DISTINCT ON (b.id) b.id, r.raw_payload->>'category' AS source_category
              FROM imperialpedia.directory_businesses b
              JOIN imperialpedia.directory_import_records r ON r.business_id = b.id
             WHERE b.status = 'active'
               AND b.id > :lastId
               AND NOT EXISTS (SELECT 1 FROM imperialpedia.directory_business_categories bc
                                WHERE bc.business_id = b.id)
             ORDER BY b.id
             LIMIT :limit
        `, { replacements: { limit: CHUNK, lastId }, type: db.Sequelize.QueryTypes.SELECT });

        if (!rows.length) break;
        lastId = rows[rows.length - 1].id;

        for (const row of rows) {
            scanned += 1;
            const source = (row.source_category || '').trim();
            if (!source) { noSourceCategory += 1; continue; }

            let resolved = cache.get(source);
            if (!resolved) {
                resolved = await categoryMapping.resolveCategories(db, PROVIDER_KEY, [source]);
                cache.set(source, resolved);
            }
            if (!resolved.categoryIds.length) { stillUnmapped += 1; continue; }
            if (dryRun) { attached += 1; continue; }

            await db.sequelize.transaction(async (transaction) => {
                const business = await db.DirectoryBusiness.findByPk(row.id, { transaction });
                if (!business) return;
                // isNew: the NOT EXISTS above proved it holds no category rows, so the DELETE
                // syncCategories would otherwise issue is a guaranteed no-op.
                await businessService.syncCategories(db, business, resolved.categoryIds, {
                    transaction, isNew: true, preValidated: true,
                });
                const rescored = quality.score({
                    fieldValues: {
                        name: business.name, phone: business.phone, website: business.website,
                        address_line_1: business.address_line_1, postal_code: business.postal_code,
                        email: business.email, description: business.description,
                    },
                    geographyMethod: 'exact',
                    countryId: business.country_id,
                    categoryIds: resolved.categoryIds,
                    permissions: { can_public_serve: true, can_index: true },
                    duplicateBand: null,
                });
                await business.update(
                    { completeness_score: rescored.completeness },
                    { transaction },
                );
            });
            attached += 1;
        }
        process.stdout.write(`\r  scanned ${scanned}/${pending}  attached ${attached}   `);
    }
    process.stdout.write('\n');

    if (!dryRun && attached) await statsService.recomputeAll(db);
    return { pending, scanned, attached, stillUnmapped, noSourceCategory };
}

module.exports = { run };

if (require.main === module) {
    run({ dryRun: process.argv.includes('--dry-run') })
        .then((r) => {
            console.log(`  uncategorised at start : ${r.pending.toLocaleString()}`);
            console.log(`  categories attached    : ${r.attached.toLocaleString()}`);
            console.log(`  no category in source  : ${r.noSourceCategory.toLocaleString()}`);
            console.log(`  still unmapped         : ${r.stillUnmapped.toLocaleString()}`);
            return db.sequelize.close();
        })
        .catch((e) => { console.error(e); process.exit(1); });
}
