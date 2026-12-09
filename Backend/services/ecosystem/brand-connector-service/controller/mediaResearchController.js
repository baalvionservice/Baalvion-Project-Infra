'use strict';
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const research = require('../service/research');
const explorer = require('../service/researchExplorer');
const audit = require('../service/audit');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const DAY = 86_400_000;
const HISTORY = 30;
const SCAN_BATCH = 10;
const STALE_DAYS = 6;

const parse = (schema, value) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw invalid(parsed);
    return parsed.data;
};
const conflict = (message) => new AppError('CONFLICT', message, 409);

// The assumed earnings can be changed with RESEARCH_RPM, a JSON object like {"finance":{"long":[5,15],"short":[0.02,0.06]}}.
const range = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n) && n >= 0) && v[0] <= v[1];
const rpmTable = async () => {
    let saved = {};
    try { saved = JSON.parse(process.env.RESEARCH_RPM || '{}'); } catch { /* an invalid value keeps the defaults */ }
    const valid = Object.fromEntries(Object.entries(saved).filter(([k, v]) => research.NICHES.includes(k) && range(v?.long) && range(v?.short)));
    return { ...research.DEFAULT_RPM, ...valid };
};

const addChannelSchema = z.object({ input: z.string().trim().min(3).max(200), niche: z.enum(research.NICHES).default('other') });
const nicheSchema = z.object({
    phrase: z.string().trim().min(3).max(80).regex(/^[^<>]*$/, 'Remove the < and > characters'),
    language: z.string().trim().regex(/^[a-z]{2,3}$/).default('en'),
    region: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US'),
});

/** Each tracked channel with its latest numbers and a revenue range. */
const overview = async (onlyIds) => {
    const channels = await db.MediaResearchChannel.findAll({ ...(onlyIds ? { where: { id: onlyIds } } : {}), order: [['title', 'ASC']] });
    if (!channels.length) return [];
    const ids = channels.map((c) => c.id);
    const [latest] = await db.sequelize.query(
        'SELECT DISTINCT ON (channel_id) * FROM brand.media_research_snapshots WHERE channel_id IN (:ids) ORDER BY channel_id, taken_at DESC', { replacements: { ids } });
    const light = await db.MediaResearchSnapshot.findAll({
        where: { channel_id: ids, taken_at: { [Op.gte]: new Date(Date.now() - 60 * DAY) } }, attributes: ['channel_id', 'taken_at', 'subs', 'views'], order: [['taken_at', 'DESC']], raw: true,
    });
    const table = await rpmTable();
    return channels.map((c) => {
        const now = latest.find((s) => s.channel_id === c.id);
        const base = { id: c.id, youtube_id: c.youtube_id, title: c.title, handle: c.handle, country: c.country, niche: c.niche };
        if (!now) return { ...base, checked_at: null };
        // Compare with a snapshot at least 3 days older when there is one.
        const older = light.find((s) => s.channel_id === c.id && new Date(now.taken_at).getTime() - new Date(s.taken_at).getTime() >= 3 * DAY) ?? null;
        const m = research.metrics({ ...now, recent: now.recent ?? [] }, older);
        return { ...base, checked_at: now.taken_at, ...m, revenue: research.estimateRevenue(m, c.niche, table) };
    });
};

exports.status = handler(async (req, res) => sendSuccess(req, res, {
    enabled: research.enabled(), quota: await research.quotaStatus(db), niches: research.NICHES, rpm: await rpmTable(),
}));

exports.channels = handler(async (req, res) => sendSuccess(req, res, await overview()));

const saveSnapshot = async (api, channel, item) => {
    const snap = await research.takeSnapshot(api, item ?? await research.resolve(api, { id: channel.youtube_id }));
    return db.MediaResearchSnapshot.create({ channel_id: channel.id, ...snap });
};

exports.addChannel = handler(async (req, res) => {
    const { input, niche } = parse(addChannelSchema, req.body);
    const ref = research.parseChannelRef(input);
    if (await db.MediaResearchChannel.count() >= research.MAX_TRACKED) throw conflict(`You can track up to ${research.MAX_TRACKED} channels`);
    const api = research.makeApi(db);
    const item = await research.resolve(api, ref);
    if (await db.MediaResearchChannel.findOne({ where: { youtube_id: item.id } })) throw conflict(`${item.snippet.title} is already tracked`);
    const channel = await db.MediaResearchChannel.create({
        youtube_id: item.id, title: item.snippet.title.slice(0, 200), handle: item.snippet.customUrl?.slice(0, 100) ?? null,
        country: item.snippet.country ?? null, niche, added_by: String(req.auth.userId),
    });
    await audit.record(req, { action: 'research.channel_added', targetType: 'research_channel', targetId: channel.id, after: { title: channel.title, niche } });
    // The channel stays tracked even if the first check fails (for example the allowance ran out); it can be checked again.
    await saveSnapshot(api, channel, item).catch((err) => { console.error('[BaalvionMedia] research first check:', err.message); });
    return sendSuccess(req, res, (await overview()).find((c) => c.id === channel.id), 201);
});

exports.removeChannel = handler(async (req, res) => {
    const channel = await db.MediaResearchChannel.findByPk(idOf(req));
    if (!channel) throw notFound('Channel');
    await db.sequelize.transaction(async (t) => {
        await db.MediaResearchSnapshot.destroy({ where: { channel_id: channel.id }, transaction: t });
        await channel.destroy({ transaction: t });
        await audit.record(req, { action: 'research.channel_removed', targetType: 'research_channel', targetId: channel.id, before: { title: channel.title } }, t);
    });
    return sendSuccess(req, res, { removed: true });
});

/** Checks one channel, or all of them, for as long as the daily allowance lasts. */
exports.refresh = handler(async (req, res) => {
    const { id } = parse(z.object({ id: z.coerce.number().int().positive().optional() }), req.body ?? {});
    const channels = id ? [await db.MediaResearchChannel.findByPk(id)] : await db.MediaResearchChannel.findAll({ order: [['id', 'ASC']] });
    if (channels.some((c) => !c)) throw notFound('Channel');
    const api = research.makeApi(db);
    const done = [];
    const failed = [];
    for (const channel of channels) {
        try {
            await saveSnapshot(api, channel);
            done.push(channel.title);
        } catch (err) {
            failed.push({ title: channel.title, reason: err.message });
            // Out of allowance: no point trying the rest.
            if (err.code === 'QUOTA') break;
        }
    }
    return sendSuccess(req, res, { checked: done.length, failed, quota: await research.quotaStatus(db) });
});

exports.channel = handler(async (req, res) => {
    const channel = await db.MediaResearchChannel.findByPk(idOf(req));
    if (!channel) throw notFound('Channel');
    const snaps = await db.MediaResearchSnapshot.findAll({ where: { channel_id: channel.id }, order: [['taken_at', 'DESC']], limit: HISTORY, raw: true });
    const [summary] = (await overview()).filter((c) => c.id === channel.id);
    return sendSuccess(req, res, {
        ...summary,
        content_map: snaps[0] ? research.contentMap(snaps[0].recent) : null,
        history: snaps.map((s) => ({ at: s.taken_at, subs: s.subs === null ? null : Number(s.subs), views: Number(s.views), videos: s.videos })).reverse(),
        recent: (snaps[0]?.recent ?? []).slice(0, 20).map(({ id, title, published, seconds, views }) => ({ id, title, published, seconds, views })),
    });
});

// ---- niches ----

const nicheRows = async () => {
    const niches = await db.MediaResearchNiche.findAll({ order: [['phrase', 'ASC']] });
    if (!niches.length) return [];
    const [latest] = await db.sequelize.query(
        'SELECT DISTINCT ON (niche_id) * FROM brand.media_research_scans WHERE niche_id IN (:ids) ORDER BY niche_id, scanned_at DESC', { replacements: { ids: niches.map((n) => n.id) } });
    return niches.map((n) => {
        const scan = latest.find((s) => s.niche_id === n.id);
        return {
            id: n.id, phrase: n.phrase, language: n.language, region: n.region, active: n.active,
            scanned_at: scan?.scanned_at ?? null,
            ...(scan ? { results: scan.results, median_views: Number(scan.median_views), small_wins: scan.small_wins, opening: research.opening(scan.small_wins), top: scan.top } : {}),
        };
    });
};

exports.niches = handler(async (req, res) => sendSuccess(req, res, await nicheRows()));

exports.suggestions = handler(async (req, res) => {
    const [niches, [latest]] = await Promise.all([
        db.MediaResearchNiche.findAll({ attributes: ['phrase'] }),
        db.sequelize.query('SELECT DISTINCT ON (niche_id) top FROM brand.media_research_scans ORDER BY niche_id, scanned_at DESC'),
    ]);
    return sendSuccess(req, res, research.suggestPhrases(latest, niches.map((n) => n.phrase)));
});

exports.addNiche = handler(async (req, res) => {
    const data = parse(nicheSchema, req.body);
    if (await db.MediaResearchNiche.count() >= research.MAX_NICHES) throw conflict(`You can keep up to ${research.MAX_NICHES} search phrases`);
    const row = await db.sequelize.transaction(async (t) => {
        const created = await db.MediaResearchNiche.create({ ...data, added_by: String(req.auth.userId) }, { transaction: t })
            .catch((err) => { throw err.name === 'SequelizeUniqueConstraintError' ? conflict('That phrase is already on the list') : err; });
        await audit.record(req, { action: 'research.niche_added', targetType: 'research_niche', targetId: created.id, after: data }, t);
        return created;
    });
    return sendSuccess(req, res, row, 201);
});

exports.removeNiche = handler(async (req, res) => {
    const niche = await db.MediaResearchNiche.findByPk(idOf(req));
    if (!niche) throw notFound('Search phrase');
    await db.sequelize.transaction(async (t) => {
        await db.MediaResearchScan.destroy({ where: { niche_id: niche.id }, transaction: t });
        await niche.destroy({ transaction: t });
        await audit.record(req, { action: 'research.niche_removed', targetType: 'research_niche', targetId: niche.id, before: { phrase: niche.phrase } }, t);
    });
    return sendSuccess(req, res, { removed: true });
});

/** Scans one phrase, or the stalest ones, while the daily allowance lasts. A scan costs one search and a few units. */
const scanSome = async (api, niches) => {
    const done = [];
    const failed = [];
    for (const niche of niches) {
        try {
            const result = await research.scanPhrase(api, niche);
            await db.MediaResearchScan.create({ niche_id: niche.id, ...result });
            done.push(niche.phrase);
        } catch (err) {
            failed.push({ phrase: niche.phrase, reason: err.message });
            if (err.code === 'QUOTA') break;
        }
    }
    return { scanned: done.length, failed };
};

exports.scan = handler(async (req, res) => {
    const { id } = parse(z.object({ id: z.coerce.number().int().positive().optional() }), req.body ?? {});
    let niches;
    if (id) {
        niches = [await db.MediaResearchNiche.findByPk(id)];
        if (!niches[0]) throw notFound('Search phrase');
    } else {
        // The phrases checked longest ago come first; ones scanned within the last few days are left alone.
        const rows = await nicheRows();
        const stale = Date.now() - STALE_DAYS * DAY;
        const order = rows.filter((r) => r.active && (!r.scanned_at || new Date(r.scanned_at).getTime() < stale))
            .sort((a, b) => (a.scanned_at ? new Date(a.scanned_at).getTime() : 0) - (b.scanned_at ? new Date(b.scanned_at).getTime() : 0)).slice(0, SCAN_BATCH);
        niches = await db.MediaResearchNiche.findAll({ where: { id: order.map((r) => r.id) } });
    }
    const api = research.makeApi(db);
    const result = await scanSome(api, niches);
    return sendSuccess(req, res, { ...result, quota: await research.quotaStatus(db) });
});

// ---- keyword explorer and trending ----

const CACHE_HOURS = { keyword: 24, trending: 1 };
const exploreSchema = z.object({
    q: z.string().trim().min(2).max(100).regex(/^[^<>]*$/, 'Remove the < and > characters'),
    region: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US'),
    language: z.string().trim().toLowerCase().regex(/^[a-z]{2,3}$/).default('en'),
    fresh: z.boolean().optional(),
});
const trendingSchema = z.object({
    region: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US'),
    category: z.string().trim().regex(/^\d{1,3}$/).optional().or(z.literal('').transform(() => undefined)),
    fresh: z.boolean().optional(),
});

/** The same question asked again within the window is answered from what is saved, so it costs nothing. */
const answer = async (req, res, { kind, q, region, language, fresh, run }) => {
    const since = new Date(Date.now() - CACHE_HOURS[kind] * 3_600_000);
    if (!fresh) {
        const kept = await db.MediaResearchExplore.findOne({ where: { kind, q, region, language, explored_at: { [Op.gte]: since } }, order: [['explored_at', 'DESC']] });
        if (kept) return sendSuccess(req, res, { id: kept.id, cached: true, ...kept.result });
    }
    const result = await run(research.makeApi(db));
    const row = await db.MediaResearchExplore.create({
        kind, q, region, language, explored_at: new Date(result.taken_at), score: result.score ?? null, result, created_by: String(req.auth.userId),
    });
    return sendSuccess(req, res, { id: row.id, cached: false, ...result, quota: await research.quotaStatus(db) });
};

exports.explore = handler(async (req, res) => {
    const { q, region, language, fresh } = parse(exploreSchema, req.body);
    return answer(req, res, { kind: 'keyword', q: q.toLowerCase(), region, language, fresh, run: (api) => explorer.exploreKeyword(api, { q, region, language }) });
});

exports.trending = handler(async (req, res) => {
    const { region, category, fresh } = parse(trendingSchema, req.body ?? {});
    return answer(req, res, { kind: 'trending', q: category ? `trending:${category}` : 'trending', region, language: '--', fresh, run: (api) => explorer.trending(api, { region, category }) });
});

/** Recent explorations, newest first, without the full result. */
exports.explores = handler(async (req, res) => {
    const rows = await db.MediaResearchExplore.findAll({ where: { kind: 'keyword' }, order: [['explored_at', 'DESC']], limit: 30, attributes: ['id', 'q', 'region', 'language', 'explored_at', 'score'] });
    return sendSuccess(req, res, rows);
});

exports.exploreOne = handler(async (req, res) => {
    const row = await db.MediaResearchExplore.findByPk(idOf(req));
    if (!row) throw notFound('Exploration');
    return sendSuccess(req, res, { id: row.id, cached: true, ...row.result });
});

/** Public YouTube data is not kept past 30 days. */
exports.purgeOld = (now = Date.now()) => db.MediaResearchExplore.destroy({ where: { explored_at: { [Op.lt]: new Date(now - 30 * DAY) } } });

exports.scanSome = scanSome;
exports.overview = overview;
