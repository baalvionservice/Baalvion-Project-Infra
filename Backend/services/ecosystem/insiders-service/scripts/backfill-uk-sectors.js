'use strict';
/**
 * Give UK companies a sector name.
 *
 * Companies House returns each company's SIC code but not its name, so UK records were stored with
 * no sector and never appeared when a visitor filtered by sector. This fills industry_group from
 * Companies House' own published SIC list (data/ukSic.js). Only rows that have none are touched, and
 * a code missing from the list is left empty rather than guessed.
 *
 *   node scripts/backfill-uk-sectors.js [--dry]
 */
const db = require('../models');
const NAMES = require('../data/ukSic');

const DRY = process.argv.includes('--dry');

(async () => {
    const schema = db.sequelize.options.define?.schema || 'insiders';
    const codes = Object.keys(NAMES);
    const values = codes.map((_, i) => `(:c${i}, :n${i})`).join(', ');
    const replacements = {};
    codes.forEach((c, i) => { replacements[`c${i}`] = c; replacements[`n${i}`] = NAMES[c]; });

    const [[before]] = await db.sequelize.query(
        `SELECT COUNT(*) FILTER (WHERE industry_group IS NULL) AS no_sector, COUNT(*) AS total
           FROM "${schema}"."companies" WHERE source = 'companies_house'`);
    console.log(`[uk-sectors] ${before.total} UK companies, ${before.no_sector} without a sector`);

    const sql = `FROM (VALUES ${values}) AS v(code, name)
                 WHERE c.source = 'companies_house' AND c.industry_group IS NULL AND c.industry_code = v.code`;
    if (DRY) {
        const [[r]] = await db.sequelize.query(`SELECT COUNT(*) AS n FROM "${schema}"."companies" c, (VALUES ${values}) AS v(code, name)
            WHERE c.source = 'companies_house' AND c.industry_group IS NULL AND c.industry_code = v.code`, { replacements });
        console.log(`[uk-sectors] dry run: ${r.n} would be named`);
        process.exit(0);
    }
    const [, meta] = await db.sequelize.query(
        `UPDATE "${schema}"."companies" c SET industry_group = v.name ${sql}`, { replacements });
    console.log(`[uk-sectors] named ${meta.rowCount ?? meta} companies`);

    const [rest] = await db.sequelize.query(
        `SELECT industry_code, COUNT(*) AS n FROM "${schema}"."companies"
          WHERE source = 'companies_house' AND industry_group IS NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 5`);
    console.log(`[uk-sectors] still without a sector: ${rest.length ? rest.map((r) => `${r.industry_code || 'no code'} (${r.n})`).join(', ') : 'none'}`);
    process.exit(0);
})().catch((e) => { console.error('[uk-sectors] failed:', e); process.exit(1); });
