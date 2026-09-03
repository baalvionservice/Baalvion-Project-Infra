/**
 * Everything a freshly imported metro needs before its pages are worth serving.
 *
 *   1. publish   — drafts the quality gate marked publishable become active
 *   2. categories— attach categories the mapping could not resolve at import time
 *   3. refine    — name-based leaf refinement within the provider's own root
 *   4. guides    — per city+category editorial copy
 *   5. stats     — rollups the listing thresholds and sitemap read
 *
 * Publication is step one and is DELIBERATE: the importer never auto-publishes, so nothing
 * becomes visible until someone runs this. Only records the quality scorer marked publishable
 * are promoted — the flag is written at import time by qualityService, and this reads it
 * rather than re-deciding, so a record cannot be published here on a laxer rule than the one
 * that judged it.
 *
 *   node scripts/finish-metro.js --city=boston [--dry-run]
 */
const db = require('../models');
const statsService = require('../service/directory/statsService');
const sitemapService = require('../service/directory/sitemapService');

function arg(name, fallback = null) {
    const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.split('=').slice(1).join('=') : fallback;
}

async function publish(city, { dryRun }) {
    const [rows] = await db.sequelize.query(`
        UPDATE imperialpedia.directory_businesses
           SET status = 'active', updated_at = NOW()
         WHERE city_id = :cityId
           AND status = 'draft'
           -- Written by qualityService at import time. Read, never re-derived: publishing on a
           -- different rule than the one that judged the record is how a gate stops meaning
           -- anything.
           AND (quality_flags->>'publishable')::boolean IS TRUE
           ${dryRun ? 'AND false' : ''}
        RETURNING id
    `, { replacements: { cityId: city.id } });
    if (dryRun) {
        const [[{ count }]] = await db.sequelize.query(`
            SELECT COUNT(*)::int AS count FROM imperialpedia.directory_businesses
             WHERE city_id = :cityId AND status = 'draft'
               AND (quality_flags->>'publishable')::boolean IS TRUE
        `, { replacements: { cityId: city.id } });
        return count;
    }
    return rows.length;
}

async function run({ citySlug, dryRun = false }) {
    if (!citySlug) throw new Error('usage: --city=<slug> [--dry-run]');
    const city = await db.DirectoryCity.findOne({ where: { slug: citySlug } });
    if (!city) throw new Error(`No city with slug "${citySlug}"`);

    const published = await publish(city, { dryRun });
    console.log(`  published        : ${published.toLocaleString()}`);

    // Required AFTER publishing: both of these only consider active businesses, because an
    // unpublished record has no page to categorise for.
    const { run: backfillCategories } = require('./providers/backfill-overture-categories');
    const cat = await backfillCategories({ dryRun });
    console.log(`  categories fixed : ${cat.attached.toLocaleString()}`);

    const { run: refineCategories } = require('./refine-categories');
    const ref = await refineCategories({ citySlug, dryRun });
    console.log(`  leaves refined   : ${ref.attachments.toLocaleString()}`);

    const { run: generateGuides } = require('./generate-listing-guides');
    const g = await generateGuides({ citySlug, dryRun });
    console.log(`  guides           : ${(g.created + g.updated).toLocaleString()}`);

    if (!dryRun) {
        await statsService.recomputeAll(db);
        sitemapService.invalidate();
    }

    const [[counts]] = await db.sequelize.query(`
        SELECT COUNT(*)::int AS active,
               COUNT(*) FILTER (WHERE latitude IS NOT NULL)::int AS with_geo
          FROM imperialpedia.directory_businesses
         WHERE city_id = :cityId AND status = 'active'
    `, { replacements: { cityId: city.id } });
    console.log(`  ${city.name} active : ${counts.active.toLocaleString()} (${counts.with_geo.toLocaleString()} positioned)`);
    return counts;
}

module.exports = { run };

if (require.main === module) {
    run({ citySlug: arg('city'), dryRun: process.argv.includes('--dry-run') })
        .then(() => db.sequelize.close())
        .catch((e) => { console.error(e.message); process.exit(1); });
}
