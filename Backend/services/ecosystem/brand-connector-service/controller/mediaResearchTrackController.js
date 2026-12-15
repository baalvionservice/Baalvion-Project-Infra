'use strict';
// A signed-in user's tracked channels, and the outlier feed. Channels and snapshots are shared between users; only the link is personal.
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const { board } = require('../service/nicheBoard');
const { pool, formats } = require('../service/discover');
const research = require('../service/research');
const staff = require('./mediaResearchController');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const plans = require('../service/researchPlans');
const me = (req) => String(req.auth.userId);
const parse = (schema, value) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw invalid(parsed);
    return parsed.data;
};
const verified = (req) => {
    if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first. We sent you a link when you signed up.', 403);
};

// Customers see public numbers only: no revenue estimate is ever shown to them.
const publicView = ({ revenue, ...rest }) => rest;

exports.list = handler(async (req, res) => {
    const links = await db.MediaResearchUserTrack.findAll({ where: { user_id: me(req) }, attributes: ['channel_id'], raw: true });
    const all = links.length ? await staff.overview(links.map((l) => l.channel_id)) : [];
    return sendSuccess(req, res, { limit: (await plans.planFor(me(req))).tracked, items: all.map(publicView) });
});

exports.add = handler(async (req, res) => {
    verified(req);
    const { input } = parse(z.object({ input: z.string().trim().min(3).max(200) }), req.body);
    const ref = research.parseChannelRef(input);
    const mine = await db.MediaResearchUserTrack.count({ where: { user_id: me(req) } });
    const trackLimit = (await plans.planFor(me(req))).tracked;
    const api = research.makeApi(db, { scope: 'public' });
    let item;
    try { item = await research.resolve(api, ref); } catch (err) {
        if (err.code === 'QUOTA') throw new AppError('BUSY', 'We are at capacity for new lookups right now. Please try again later.', 503);
        throw err;
    }
    let channel = await db.MediaResearchChannel.findOne({ where: { youtube_id: item.id } });
    const already = channel && await db.MediaResearchUserTrack.findOne({ where: { user_id: me(req), channel_id: channel.id } });
    if (!already && mine >= trackLimit) throw new AppError('LIMIT', `You can track up to ${trackLimit} channels on your plan. Remove one to add another.`, 409);
    if (!channel) {
        channel = await db.MediaResearchChannel.create({
            youtube_id: item.id, title: item.snippet.title.slice(0, 200), handle: item.snippet.customUrl?.slice(0, 100) ?? null,
            country: item.snippet.country ?? null, niche: 'other', added_by: `user:${me(req)}`,
        });
        // The first snapshot is saved now so the channel has numbers at once. If the allowance ran out it is taken at the next scheduled check.
        try { await db.MediaResearchSnapshot.create({ channel_id: channel.id, ...(await research.takeSnapshot(api, item)) }); } catch (err) { console.error('[BaalvionMedia] first snapshot:', err.message); }
    }
    if (!already) await db.MediaResearchUserTrack.findOrCreate({ where: { user_id: me(req), channel_id: channel.id }, defaults: { user_id: me(req), channel_id: channel.id } });
    const [one] = await staff.overview([channel.id]);
    return sendSuccess(req, res, publicView(one), already ? 200 : 201);
});

exports.remove = handler(async (req, res) => {
    const link = await db.MediaResearchUserTrack.findOne({ where: { user_id: me(req), channel_id: idOf(req) } });
    if (!link) throw notFound('Tracked channel');
    await link.destroy();
    return sendSuccess(req, res, { removed: true });
});

exports.detail = handler(async (req, res) => {
    const link = await db.MediaResearchUserTrack.findOne({ where: { user_id: me(req), channel_id: idOf(req) } });
    if (!link) throw notFound('Tracked channel');
    const snaps = await db.MediaResearchSnapshot.findAll({ where: { channel_id: link.channel_id }, order: [['taken_at', 'DESC']], limit: 30, raw: true });
    const [summary] = await staff.overview([link.channel_id]);
    return sendSuccess(req, res, {
        ...publicView(summary),
        content_map: snaps[0] ? research.contentMap(snaps[0].recent) : null,
        history: snaps.map((s) => ({ at: s.taken_at, subs: s.subs === null ? null : Number(s.subs), views: Number(s.views) })).reverse(),
        recent: (snaps[0]?.recent ?? []).slice(0, 15).map(({ id, title, published, seconds, views }) => ({ id, title, published, seconds, views })),
    });
});

exports.erase = async (userId) => db.MediaResearchUserTrack.destroy({ where: { user_id: String(userId) } });

// ---- outliers: videos that did far better than their channel's size, found in searches people already made (no YouTube units spent) ----

const OUTLIER_DAYS = 14;
const regionOf = (req) => {
    const region = String(req.query.region || 'US').toUpperCase();
    if (!/^[A-Z]{2}$/.test(region)) throw new AppError('VALIDATION_ERROR', 'Please check the fields', 400);
    return region;
};

// Searches by visitors and customers. The team's own searches are never listed.
const listed = { [Op.or]: [{ created_by: 'public' }, { created_by: 'auto' }, { created_by: { [Op.like]: 'user:%' } }] };
const savedSearches = (region, days, limit) => db.MediaResearchExplore.findAll({
    where: { kind: 'keyword', ...(region === 'ALL' ? {} : { region }), explored_at: { [Op.gte]: new Date(Date.now() - days * 86_400_000) }, ...listed },
    order: [['explored_at', 'DESC']], limit,
});
const regionOrAll = (req) => (String(req.query.region || '').toUpperCase() === 'ALL' ? 'ALL' : regionOf(req));

const DISCOVER_DAYS = 30;
exports.outliers = handler(async (req, res) => {
    const region = regionOrAll(req);
    const all = pool(await savedSearches(region, DISCOVER_DAYS, 1500), { shorts: true });
    return sendSuccess(req, res, { region, days: DISCOVER_DAYS, total: all.length, items: all.slice(0, 300), formats: formats(all), note: 'Found in searches people made in the last 30 days. A snapshot, not a ranking of all of YouTube.' });
});

exports.titleChanges = handler(async (req, res) => {
    const region = regionOrAll(req);
    const where = { first_seen: { [Op.gte]: new Date(Date.now() - DISCOVER_DAYS * 86_400_000) }, ...(region === 'ALL' ? {} : { region }) };
    const rows = await db.MediaResearchTitleWatch.findAll({ where, raw: true });
    const items = rows.filter((r) => r.changed_at).map((r) => ({
        id: r.video_id, title: r.title, old_title: r.old_title, channel: r.channel, keyword: r.keyword, region: r.region,
        views: Number(r.views), views_since: Math.max(0, Number(r.views) - Number(r.views_at_change)), changed_at: r.changed_at,
    })).sort((a, b) => b.views_since - a.views_since).slice(0, 100);
    return sendSuccess(req, res, { region, watched: rows.length, since: rows.reduce((min, r) => (!min || r.first_seen < min ? r.first_seen : min), null), items });
});

const NICHE_DAYS = 30;
/** Verdicts for the keywords searched on the website lately. The team's own searches are never listed. */
exports.niches = handler(async (req, res) => {
    const all = String(req.query.region || '').toUpperCase() === 'ALL';
    const rows = await savedSearches(all ? 'ALL' : regionOf(req), NICHE_DAYS, 1500);
    return sendSuccess(req, res, { days: NICHE_DAYS, items: board(rows).slice(0, 120) });
});

/** Niches whose score or small-channel wins rose between two checks at least a week apart. Empty until the same keyword has been checked twice. */
exports.rising = handler(async (req, res) => {
    const region = regionOf(req);
    const rows = await savedSearches(region, NICHE_DAYS, 3000);
    return sendSuccess(req, res, { region, days: NICHE_DAYS, items: require('../service/nicheRising').rising(rows), note: 'Compares the newest saved check of a keyword with its oldest one from the last 30 days, at least a week apart. A reading of saved searches, not of all of YouTube.' });
});

// Marks are kept with their letters, so words in Hindi and other scripts stay whole.
const wordsOf = (text) => String(text).toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 1);
const FILLER = new Set('a an the and or of to in on at for with from is are my your how what why'.split(' '));

/** The thumbnails of outperforming videos on one topic, from saved searches only (no YouTube units spent). */
exports.proven = handler(async (req, res) => {
    const region = regionOf(req);
    const q = String(req.query.q || '').trim();
    const wanted = wordsOf(q).filter((w) => !FILLER.has(w));
    if (q.length > 80 || !wanted.length) throw new AppError('VALIDATION_ERROR', 'Type a topic of a few words', 400);
    // Every word of the topic must be in the video's title or in the search that found it. A longer word also matches its endings.
    const about = (v) => { const has = wordsOf(`${v.title} ${v.keyword}`); return wanted.every((w) => has.some((h) => h === w || (w.length > 3 && h.startsWith(w)))); };
    const items = pool(await savedSearches(region, OUTLIER_DAYS, 1500)).filter(about).slice(0, 12);
    return sendSuccess(req, res, { region, q, days: OUTLIER_DAYS, items });
});


/** The week's fastest-growing videos, built once a day from the saved trending lists. `data` is null until the first build. */
exports.weeklyFastest = handler(async (req, res) => sendSuccess(req, res, await require('../service/trendingWeekly').latest()));
