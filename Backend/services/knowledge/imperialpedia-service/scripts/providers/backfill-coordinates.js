/**
 * Applies a coordinate CSV produced by pull-overture-coordinates.py.
 *
 * Joins on directory_business_sources.external_id — the provider's own record id — rather than
 * on name or address, so a record is matched by identity and never by resemblance.
 *
 * Only fills coordinates that are ABSENT. A business that already has a position got it from
 * somewhere (an owner edit, an earlier provider), and a bulk backfill silently overwriting
 * that would be a provider quietly outranking a human.
 */
const fs = require('node:fs');
const readline = require('node:readline');
const db = require('../../models');

const CHUNK = 5000;

/** Rejects anything outside the valid coordinate space before it reaches the database. */
function validCoord(lat, lon) {
    return Number.isFinite(lat) && Number.isFinite(lon)
        && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180
        // 0,0 is in the Gulf of Guinea and is what a failed parse looks like, not a business.
        && !(lat === 0 && lon === 0);
}

async function flush(rows) {
    if (!rows.length) return 0;
    const values = rows.map((_, i) => `($${i * 3 + 1}, $${i * 3 + 2}::double precision, $${i * 3 + 3}::double precision)`).join(',');
    const bind = rows.flatMap((r) => [r.id, r.lon, r.lat]);
    const [, meta] = await db.sequelize.query(`
        WITH incoming(external_id, longitude, latitude) AS (VALUES ${values}),
        picked AS (
            -- One coordinate per business. A business that absorbed a duplicate holds several
            -- sources; ordering by external_id makes the choice deterministic rather than
            -- dependent on scan order.
            SELECT DISTINCT ON (s.business_id) s.business_id, i.latitude, i.longitude
              FROM imperialpedia.directory_business_sources s
              JOIN incoming i ON i.external_id = s.external_id
             WHERE s.status <> 'withdrawn'
             ORDER BY s.business_id, s.external_id
        )
        UPDATE imperialpedia.directory_businesses b
           SET latitude = p.latitude, longitude = p.longitude, updated_at = NOW()
          FROM picked p
         WHERE p.business_id = b.id
           AND b.latitude IS NULL
    `, { bind });
    return meta.rowCount || 0;
}

async function run(csvPath, { dryRun = false } = {}) {
    if (!fs.existsSync(csvPath)) throw new Error(`No such file: ${csvPath}`);
    const rl = readline.createInterface({
        input: fs.createReadStream(csvPath),
        crlfDelay: Infinity,
    });

    let header = null;
    let batch = [];
    let read = 0; let skipped = 0; let updated = 0;

    for await (const line of rl) {
        if (!line.trim()) continue;
        const cells = line.split(',');
        if (!header) {
            header = cells.map((c) => c.trim().replace(/^"|"$/g, ''));
            continue;
        }
        read += 1;
        const row = Object.fromEntries(header.map((h, i) => [h, cells[i]]));
        const lat = Number(row.latitude);
        const lon = Number(row.longitude);
        if (!row.id || !validCoord(lat, lon)) { skipped += 1; continue; }
        batch.push({ id: row.id.trim(), lat, lon });

        if (batch.length >= CHUNK) {
            if (!dryRun) updated += await flush(batch);
            batch = [];
            process.stdout.write(`\r  read ${read.toLocaleString()}  updated ${updated.toLocaleString()}   `);
        }
    }
    if (batch.length && !dryRun) updated += await flush(batch);
    process.stdout.write('\n');
    return { read, skipped, updated };
}

module.exports = { run, validCoord };

if (require.main === module) {
    const path = process.argv[2];
    if (!path) { console.error('usage: node backfill-coordinates.js <coords.csv> [--dry-run]'); process.exit(1); }
    run(path, { dryRun: process.argv.includes('--dry-run') })
        .then((r) => {
            console.log(`  rows read     : ${r.read.toLocaleString()}`);
            console.log(`  rejected      : ${r.skipped.toLocaleString()}`);
            console.log(`  businesses set: ${r.updated.toLocaleString()}`);
            return db.sequelize.close();
        })
        .catch((e) => { console.error(e.message); process.exit(1); });
}
