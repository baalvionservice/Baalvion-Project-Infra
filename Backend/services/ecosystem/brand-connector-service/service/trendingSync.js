'use strict';
// Keeps YouTube's most-popular list fresh for every country, once an hour, so a visitor never waits on it and a quiet country is never hours old.
// One unit of YouTube allowance per country per run (about 2,700 a day for 111 countries). Switched on with RESEARCH_TRENDING_SYNC=on.
// Safe with several copies of the service: only the one that gets the database lock works.
const { Op } = require('sequelize');
const research = require('./research');
const explorer = require('./researchExplorer');

const HOUR = 3_600_000;
const LOCK = 918_274;
// Left unused so people can still run their own checks.
const RESERVE = 800;
// ISO codes YouTube serves a most-popular list for (the same list the website offers).
const REGIONS = 'DZ AR AM AU AT AZ BH BD BY BE BO BA BR BG KH CA CL CO CR HR CY CZ DK DO EC EG SV EE FI FR GE DE GH GR GT HN HK HU IS IN ID IQ IE IL IT JM JP JO KZ KE KW LA LV LB LY LI LT LU MY MT MX MD ME MA NP NL NZ NI NG MK NO OM PK PA PG PY PE PH PL PT PR QA RO RU SA SN RS SG SK SI ZA KR ES LK SE CH TW TZ TH TN TR UG UA AE GB US UY VE VN YE ZW'.split(' ');

/** Refresh every country whose saved list is older than 50 minutes. Returns how many were refreshed and how many were already fresh. */
const runDue = async ({ now = Date.now(), api, database = require('../models'), regions = REGIONS, units } = {}) => {
    const left = units || (async () => (await research.quotaStatus(database, now)).left - RESERVE);
    const since = new Date(now - 50 * 60_000);
    const fresh = new Set((await database.MediaResearchExplore.findAll({ where: { kind: 'trending', q: 'trending', explored_at: { [Op.gte]: since } }, attributes: ['region'], raw: true })).map((r) => r.region));
    let refreshed = 0; let skipped = 0; let failed = 0;
    for (const region of regions) {
        if (fresh.has(region)) { skipped += 1; continue; }
        if ((await left()) < 1) break;
        try {
            const result = await explorer.trending(api, { region, now });
            await database.MediaResearchExplore.create({ kind: 'trending', q: 'trending', region, language: '--', explored_at: new Date(result.taken_at), score: null, result, created_by: 'system' });
            refreshed += 1;
        } catch (err) {
            failed += 1;
            console.error('[BaalvionMedia] trending sync:', region, err.message);
            if (err.code === 'QUOTA') break;
        }
    }
    return { refreshed, skipped, failed, regions: regions.length };
};

const run = async ({ now = Date.now(), fetcher } = {}) => {
    const db = require('../models');
    if (!research.enabled()) return { skipped: 'no API key' };
    return db.sequelize.transaction(async (t) => {
        const [[{ locked }]] = await db.sequelize.query('SELECT pg_try_advisory_xact_lock(:lock) AS locked', { replacements: { lock: LOCK }, transaction: t });
        if (!locked) return { skipped: 'another copy is running' };
        return runDue({ now, api: research.makeApi(db, { fetcher, now: () => now }) });
    });
};

const start = () => {
    if (process.env.RESEARCH_TRENDING_SYNC !== 'on') return;
    const go = () => run().then(async (r) => {
        console.log('[BaalvionMedia] trending sync:', JSON.stringify(r));
        // Once a day, work out the week's fastest-growing videos from the lists just saved.
        try { const w = await require('./trendingWeekly').maybeBuild(); if (!w.skipped) console.log('[BaalvionMedia] weekly fastest:', JSON.stringify(w)); } catch (err) { console.error('[BaalvionMedia] weekly fastest:', err.message); }
    }).catch((err) => console.error('[BaalvionMedia] trending sync:', err.message));
    setTimeout(go, 120_000).unref();
    setInterval(go, HOUR).unref();
};

module.exports = { runDue, run, start, REGIONS, RESERVE };
