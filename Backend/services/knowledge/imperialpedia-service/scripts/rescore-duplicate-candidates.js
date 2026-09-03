/**
 * Re-scores pending duplicate candidates against the CURRENT rules and drops the ones that no
 * longer qualify.
 *
 * Needed because a pending candidate is not inert: it makes both businesses noindex until a
 * human rules on it. When the scoring rules tighten, every pair the old rules over-flagged is
 * still sitting there costing two pages their indexability, and no amount of reviewing fixes
 * a rule that was wrong.
 *
 * Only deletes pairs that now score SEPARATE. A pair still in the review band is left exactly
 * as it is — including its reviewed status — because this is a rule correction, not a way to
 * clear a backlog by deciding it does not matter.
 *
 *   node scripts/rescore-duplicate-candidates.js [--dry-run]
 */
const db = require('../models');
const duplicates = require('../service/directory/duplicateDetectionService');

const CHUNK = 2000;

async function run({ dryRun = false } = {}) {
    const [[{ count: total }]] = await db.sequelize.query(
        `SELECT COUNT(*)::int AS count FROM imperialpedia.directory_duplicate_candidates WHERE status = 'pending'`,
    );

    let scanned = 0; let dropped = 0; let kept = 0;
    let lastId = '00000000-0000-0000-0000-000000000000';
    const toDelete = [];

    for (;;) {
        const rows = await db.sequelize.query(`
            SELECT dc.id, dc.confidence,
                   b1.id AS a_id, b1.name AS a_name, b1.name_normalized AS a_name_norm,
                   b1.phone_normalized AS a_phone, b1.website_domain AS a_domain,
                   b1.address_line_1 AS a_addr, b1.postal_code AS a_post, b1.city_id AS a_city,
                   b2.id AS b_id, b2.name AS b_name, b2.name_normalized AS b_name_norm,
                   b2.phone_normalized AS b_phone, b2.website_domain AS b_domain,
                   b2.address_line_1 AS b_addr, b2.postal_code AS b_post, b2.city_id AS b_city
              FROM imperialpedia.directory_duplicate_candidates dc
              JOIN imperialpedia.directory_businesses b1 ON b1.id = dc.business_id
              JOIN imperialpedia.directory_businesses b2 ON b2.id = dc.candidate_id
             WHERE dc.status = 'pending' AND dc.id > :lastId
             ORDER BY dc.id
             LIMIT :limit
        `, { replacements: { lastId, limit: CHUNK }, type: db.Sequelize.QueryTypes.SELECT });
        if (!rows.length) break;
        lastId = rows[rows.length - 1].id;

        for (const r of rows) {
            scanned += 1;
            const a = {
                id: r.a_id, name: r.a_name, name_normalized: r.a_name_norm,
                phone_normalized: r.a_phone, website_domain: r.a_domain,
                address_line_1: r.a_addr, postal_code: r.a_post, city_id: r.a_city,
            };
            const b = {
                id: r.b_id, name: r.b_name, name_normalized: r.b_name_norm,
                phone_normalized: r.b_phone, website_domain: r.b_domain,
                address_line_1: r.b_addr, postal_code: r.b_post, city_id: r.b_city,
            };
            const scored = duplicates.scorePair(a, b);
            if (scored.band === 'separate') { toDelete.push(r.id); dropped += 1; }
            else kept += 1;
        }

        if (toDelete.length >= CHUNK && !dryRun) {
            await db.DirectoryDuplicateCandidate.destroy({ where: { id: toDelete.splice(0) } });
        }
        process.stdout.write(`\r  scanned ${scanned.toLocaleString()}/${total.toLocaleString()}  dropped ${dropped.toLocaleString()}   `);
    }
    if (toDelete.length && !dryRun) {
        await db.DirectoryDuplicateCandidate.destroy({ where: { id: toDelete } });
    }
    process.stdout.write('\n');
    return { total, scanned, dropped, kept };
}

module.exports = { run };

if (require.main === module) {
    run({ dryRun: process.argv.includes('--dry-run') })
        .then((r) => {
            console.log(`  pending at start : ${r.total.toLocaleString()}`);
            console.log(`  no longer flagged: ${r.dropped.toLocaleString()}`);
            console.log(`  still for review : ${r.kept.toLocaleString()}`);
            return db.sequelize.close();
        })
        .catch((e) => { console.error(e.message); process.exit(1); });
}
