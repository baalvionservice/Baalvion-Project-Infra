'use strict';
/**
 * Load the product rules in data/product-rules/*.json into tradeops.product_rules.
 *
 *   node scripts/load-product-rules.js --check    # read and check the files, change nothing
 *   node scripts/load-product-rules.js            # check, then add new rules and update changed ones
 *
 * A rule that was loaded earlier and is no longer in the files is set to "retired", so an order stops
 * showing it but the history stays. Run it after `node migrate.js`.
 */
const path = require('path');
const { loadFiles } = require('../service/journey/ruleFiles');

async function main() {
    const rules = loadFiles(path.join(__dirname, '..', 'data', 'product-rules'));
    const verified = rules.filter((r) => r.status === 'verified').length;
    console.log(`${rules.length} rules read (${verified} verified, ${rules.length - verified} not shown on orders).`);
    if (process.argv.includes('--check')) return;

    const { sequelize } = require('../models');
    const run = (q, replacements) => sequelize.query(q, { replacements }).then(([r]) => r);
    let added = 0; let updated = 0;
    for (const r of rules) {
        const row = await run(
            `INSERT INTO tradeops.product_rules (hs_prefix, country, direction, kind, title, detail, document_type, source_name, source_url, checked_on, status)
             VALUES (:hs, :country, :direction, :kind, :title, :detail, :doc, :sname, :surl, :checked, :status)
             ON CONFLICT (hs_prefix, country, direction, kind, title) DO UPDATE SET detail = EXCLUDED.detail, document_type = EXCLUDED.document_type,
                source_name = EXCLUDED.source_name, source_url = EXCLUDED.source_url, checked_on = EXCLUDED.checked_on, status = EXCLUDED.status, updated_at = now()
             RETURNING (xmax = 0) AS inserted`,
            { hs: r.hsPrefix, country: r.country, direction: r.direction, kind: r.kind, title: r.title.trim(), detail: r.detail.trim(), doc: r.documentType || null, sname: r.sourceName.trim(), surl: r.sourceUrl, checked: r.checkedOn, status: r.status },
        );
        if (row[0].inserted) added += 1; else updated += 1;
    }
    const keys = rules.map((r) => `${r.hsPrefix}|${r.country}|${r.direction}|${r.kind}|${r.title.trim()}`);
    const retired = await run(
        "UPDATE tradeops.product_rules SET status = 'retired', updated_at = now() WHERE status <> 'retired' AND (hs_prefix || '|' || country || '|' || direction || '|' || kind || '|' || title) NOT IN (:keys) RETURNING id",
        { keys: keys.length ? keys : [''] },
    );
    console.log(`added ${added}, updated ${updated}, retired ${retired.length}.`);
    await sequelize.close();
}

// The model layer keeps connections and timers open, so exit once the work is done.
main().then(() => process.exit(0)).catch((e) => { console.error(e.message || e); process.exit(1); });
