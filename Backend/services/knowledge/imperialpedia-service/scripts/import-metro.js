/**
 * Imports one prepared metro CSV, scoped to a single city.
 *
 * Deliberately scoped: `scopeCityId` puts the run in one-city safety mode, so a record whose
 * address resolves elsewhere is rejected rather than quietly filed under the wrong place. A
 * bounding box crosses municipal lines, so this WILL reject some rows — that is the point.
 *
 * Records land as drafts. Publication stays a separate, deliberate step.
 *
 *   node scripts/import-metro.js --city=new-york-city --file=/path/new-york-city.csv
 */
const path = require('node:path');
const db = require('../models');
const importService = require('../service/directory/importService');
const providerRegistry = require('../service/directory/providerRegistryService');

const PROVIDER_KEY = 'overture-places';

function arg(name, fallback = null) {
    const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.split('=').slice(1).join('=') : fallback;
}

async function run() {
    const citySlug = arg('city');
    const file = arg('file');
    if (!citySlug || !file) {
        throw new Error('usage: --city=<slug> --file=<absolute csv path>');
    }

    const provider = await providerRegistry.requireImportable(db, PROVIDER_KEY);
    const city = await db.DirectoryCity.findOne({ where: { slug: citySlug } });
    if (!city) throw new Error(`No city with slug "${citySlug}" — seed the geography first`);

    // Idempotency is keyed on the file, so re-running the same extract resumes the same batch
    // rather than creating a second one that would re-walk every row.
    // Path relative to DIRECTORY_IMPORT_SOURCE_DIR, which resolveSourcePath enforces as a
    // containment boundary — an absolute path outside it is rejected, by design.
    const root = process.env.DIRECTORY_IMPORT_SOURCE_DIR || '';
    const relPath = root && file.startsWith(root)
        ? path.relative(root, file)
        : file;

    const idempotencyKey = importService.makeIdempotencyKey(
        'csv', `${PROVIDER_KEY}:${path.basename(file)}`,
    );

    const [batch, created] = await db.DirectoryImportBatch.findOrCreate({
        where: { idempotency_key: idempotencyKey },
        defaults: {
            source_type: 'csv',
            source_provider: PROVIDER_KEY,
            provider_id: provider.id,
            source_name: relPath,
            idempotency_key: idempotencyKey,
            status: 'pending',
            created_by: 'script:import-metro',
            scope_country_id: city.country_id,
            scope_region_id: city.region_id,
            scope_city_id: city.id,
            // The adapter is built by the pipeline from this, not injected: that keeps the
            // pre-flight file checks (existence, checksum, path containment) in play. An
            // injected adapter deliberately skips them, which is right for a test and wrong
            // for a real import.
            source_config: { format: 'csv', path: relPath },
        },
    });

    console.log(`  ${created ? 'created' : 'resuming'} batch ${batch.id} for ${city.name}`);

    const started = Date.now();
    let lastLogged = 0;
    await importService.runBatch(db, batch.id, {
        logger: { info: () => {}, warn: () => {}, error: (m) => console.error(m) },
        onProgress: (p) => {
            const n = p.processed || 0;
            if (n - lastLogged < 2000) return;
            lastLogged = n;
            const rate = n / ((Date.now() - started) / 1000);
            process.stdout.write(`\r  ${n.toLocaleString()} processed  ${rate.toFixed(0)}/s   `);
        },
        // Never auto-publish. A record becomes visible because someone decided it should.
        autoPublish: false,
    });
    process.stdout.write('\n');

    await batch.reload();
    console.log(`  status    : ${batch.status}`);
    console.log(`  total     : ${(batch.total_records || 0).toLocaleString()}`);
    console.log(`  created   : ${(batch.created_records || 0).toLocaleString()}`);
    console.log(`  updated   : ${(batch.updated_records || 0).toLocaleString()}`);
    console.log(`  failed    : ${(batch.failed_records || 0).toLocaleString()}`);
    console.log(`  geo review: ${(batch.geography_review_records || 0).toLocaleString()}`);
    console.log(`  rate      : ${(batch.records_per_second || 0)}/s`);
}

if (require.main === module) {
    run()
        .then(() => db.sequelize.close())
        .catch((e) => { console.error(e.message); process.exit(1); });
}
module.exports = { run };
