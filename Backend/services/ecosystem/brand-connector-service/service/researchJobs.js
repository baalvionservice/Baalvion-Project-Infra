'use strict';
// The daily automatic check: tracked channels not checked for 20 hours, then the stalest niche phrases,
// until the day's allowance is nearly used. Switched on with RESEARCH_AUTO=true. Safe with several
// copies of the service running: only the one that gets the database lock does the work.
const db = require('../models');
const research = require('./research');

const HOUR = 3_600_000;
const LOCK = 918_273;
// Left unused so a person can still add a channel or scan a phrase by hand.
const RESERVE = 500;

const runOnce = async ({ now = Date.now(), fetcher } = {}) => {
    if (!research.enabled()) return { skipped: 'no API key' };
    return db.sequelize.transaction(async (t) => {
        const [[{ locked }]] = await db.sequelize.query('SELECT pg_try_advisory_xact_lock(:lock) AS locked', { replacements: { lock: LOCK }, transaction: t });
        if (!locked) return { skipped: 'another copy is running' };
        const api = research.makeApi(db, { fetcher, now: () => now });
        const spare = async () => (await research.quotaStatus(db, now)).left - RESERVE;
        let checked = 0;
        const channels = await db.MediaResearchChannel.findAll({ order: [['id', 'ASC']] });
        for (const channel of channels) {
            if ((await spare()) < 3) break;
            const last = await db.MediaResearchSnapshot.findOne({ where: { channel_id: channel.id }, order: [['taken_at', 'DESC']], attributes: ['taken_at'] });
            if (last && now - new Date(last.taken_at).getTime() < 20 * HOUR) continue;
            try {
                const snap = await research.takeSnapshot(api, await research.resolve(api, { id: channel.youtube_id }), now);
                await db.MediaResearchSnapshot.create({ channel_id: channel.id, ...snap });
                checked += 1;
            } catch (err) {
                console.error('[BaalvionMedia] research job:', channel.title, err.message);
                if (err.code === 'QUOTA') break;
            }
        }
        // Customers' rank tracking comes before staff niche scans: it is what they pay for.
        let ranked = 0;
        try { ranked = await require('./researchRank').runDue({ api, now, spare }); } catch (err) { console.error('[BaalvionMedia] rank job:', err.message); }
        let scanned = 0;
        const stale = new Date(now - 6 * 24 * HOUR);
        const niches = await db.MediaResearchNiche.findAll({ where: { active: true }, order: [['id', 'ASC']] });
        const last = new Map((await db.MediaResearchScan.findAll({ attributes: ['niche_id', [db.sequelize.fn('max', db.sequelize.col('scanned_at')), 'at']], group: ['niche_id'], raw: true })).map((r) => [r.niche_id, new Date(r.at)]));
        const due = niches.filter((n) => !last.has(n.id) || last.get(n.id) < stale).sort((a, b) => (last.get(a.id)?.getTime() ?? 0) - (last.get(b.id)?.getTime() ?? 0));
        for (const niche of due) {
            if ((await spare()) < research.SEARCH_UNITS + 5) break;
            try {
                await db.MediaResearchScan.create({ niche_id: niche.id, ...(await research.scanPhrase(api, niche, { now })) });
                scanned += 1;
            } catch (err) {
                console.error('[BaalvionMedia] research job:', niche.phrase, err.message);
                if (err.code === 'QUOTA') break;
            }
        }
        return { checked, scanned, ranked };
    });
};

const startResearchJobs = () => {
    // Saved YouTube results are deleted after 30 days whether or not the automatic check is switched on.
    const syncChannels = () => require('../controller/mediaResearchChannelsController').syncDue().catch((err) => console.error('[BaalvionMedia] channel sync job:', err.message));
    if (process.env.RESEARCH_AUTO === 'true') setInterval(syncChannels, HOUR).unref();
    const purge = () => require('../controller/mediaResearchController').purgeOld().catch((err) => console.error('[BaalvionMedia] research purge:', err.message));
    purge();
    setInterval(purge, 6 * HOUR).unref();
    if (process.env.RESEARCH_AUTO !== 'true') return null;
    const timer = setInterval(() => runOnce().catch((err) => console.error('[BaalvionMedia] research job:', err.message)), HOUR);
    timer.unref();
    return timer;
};

module.exports = { runOnce, startResearchJobs };
