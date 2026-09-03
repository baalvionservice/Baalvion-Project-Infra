/**
 * Generates editorial copy for every city x category listing page that has listings.
 *
 * Skips rows a person has edited — see listingGuideService.save. Safe to re-run: it refreshes
 * the figures in generated copy, which is the point, since a category that has doubled since
 * generation is being described by a stale number until this runs again.
 */
const db = require('../models');
const guides = require('../service/directory/listingGuideService');

async function run({ citySlug = null, dryRun = false } = {}) {
    const cities = await db.DirectoryCity.findAll({
        where: citySlug ? { slug: citySlug } : { business_count: { [db.Sequelize.Op.gt]: 0 } },
    });
    const categories = await db.DirectoryCategory.findAll({ where: { is_active: true } });

    let created = 0; let updated = 0; let skipped = 0; let empty = 0;

    for (const city of cities) {
        const region = city.region_id ? await db.DirectoryRegion.findByPk(city.region_id) : null;
        for (const category of categories) {
            const built = await guides.build(db, { city, category, region });
            if (!built) { empty += 1; continue; }
            if (dryRun) { created += 1; continue; }
            const result = await guides.save(db, {
                cityId: city.id, categoryId: category.id,
                intro: built.intro, stats: built.stats,
            });
            if (result.created) created += 1;
            else if (result.updated) updated += 1;
            else skipped += 1;
        }
        process.stdout.write(`\r  ${city.name}: ${created + updated} guides   `);
    }
    process.stdout.write('\n');
    return { created, updated, skipped, empty };
}

module.exports = { run };

if (require.main === module) {
    const cityArg = process.argv.find((a) => a.startsWith('--city='));
    run({
        citySlug: cityArg ? cityArg.split('=')[1] : null,
        dryRun: process.argv.includes('--dry-run'),
    })
        .then((r) => {
            console.log(`  created            : ${r.created}`);
            console.log(`  refreshed          : ${r.updated}`);
            console.log(`  skipped (edited)   : ${r.skipped}`);
            console.log(`  no listings        : ${r.empty}`);
            return db.sequelize.close();
        })
        .catch((e) => { console.error(e); process.exit(1); });
}
