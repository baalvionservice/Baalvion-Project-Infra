'use strict';
// Fills the niche board with real verdicts: every two hours it runs a few keyword searches for topics not checked in the last 30 days.
// A search is 100 YouTube units and one of the day's searches, so it stops early and leaves plenty for people's own checks.
// Switched on with RESEARCH_NICHE_SCAN=on. Safe with several copies of the service: only the one that gets the database lock works.
const { Op } = require('sequelize');
const research = require('./research');
const explorer = require('./researchExplorer');
const TOPICS = require('./nicheSeeds');

const HOUR = 3_600_000;
const LOCK = 918_275;
const PER_RUN = 2;
// Left unused for people: units and searches.
const UNIT_RESERVE = 2500;
const SEARCH_RESERVE = 60;
const DAYS = 30;
// English-language markets only, since the topics are English. Earlier ones are checked first.
const MARKETS = ['US', 'GB', 'IN', 'CA', 'AU'];

/** Topic and country pairs with no saved check in the last 30 days, the biggest market first. */
const duePairs = async (database, now) => {
    const rows = await database.MediaResearchExplore.findAll({ where: { kind: 'keyword', language: 'en', explored_at: { [Op.gte]: new Date(now - DAYS * 24 * HOUR) } }, attributes: ['q', 'region'], raw: true });
    const done = new Set(rows.map((r) => `${r.q}|${r.region}`));
    const out = [];
    for (const region of MARKETS) for (const q of TOPICS) if (!done.has(`${q}|${region}`)) out.push({ q, region });
    return out;
};

const runDue = async ({ now = Date.now(), api, database = require('../models'), count = PER_RUN, explore, quota = (d, n) => research.quotaStatus(d, n) } = {}) => {
    const pairs = await duePairs(database, now);
    let scanned = 0; let failed = 0;
    for (const { q, region } of pairs) {
        if (scanned + failed >= count) break;
        const left = await quota(database, now);
        if (left.left - UNIT_RESERVE < 100 || left.searches_left - SEARCH_RESERVE < 1) break;
        try {
            const result = await (explore ?? explorer.exploreKeyword)(api, { q, region, language: 'en', now });
            await database.MediaResearchExplore.create({ kind: 'keyword', q, region, language: 'en', explored_at: new Date(result.taken_at), score: result.score ?? null, result, created_by: 'auto' });
            scanned += 1;
        } catch (err) {
            failed += 1;
            console.error('[BaalvionMedia] niche scan:', q, region, err.message);
            if (err.code === 'QUOTA') break;
        }
    }
    return { scanned, failed, remaining: Math.max(0, pairs.length - scanned) };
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
    if (process.env.RESEARCH_NICHE_SCAN !== 'on') return;
    const go = () => run().then((r) => console.log('[BaalvionMedia] niche scan:', JSON.stringify(r))).catch((err) => console.error('[BaalvionMedia] niche scan:', err.message));
    setTimeout(go, 300_000).unref();
    setInterval(go, 2 * HOUR).unref();
};

module.exports = { runDue, run, start, duePairs, TOPICS, MARKETS };
