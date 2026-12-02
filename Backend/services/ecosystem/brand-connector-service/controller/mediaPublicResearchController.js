'use strict';
// What the public research website can ask for. No sign-in: every request is limited by address, the YouTube units
// visitors may use come from their own daily share, and an answer someone already asked for is served from what is saved.
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const research = require('../service/research');
const explorer = require('../service/researchExplorer');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { invalid } = require('../utils/handler');

// The shared wrapper looks at the signed-in user; visitors have none.
const handler = (fn) => async (req, res, next) => {
    try { return await fn(req, res); } catch (err) { return next(err); }
};

const CACHE_HOURS = { keyword: 24, trending: 1 };
// Fresh (uncached) explorations one address may start, so one visitor cannot spend the day's public share.
const FRESH_PER_HOUR = 6;
const fresh = new Map();

const parse = (schema, value) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw invalid(parsed);
    return parsed.data;
};

/** True and counted if this address may start another fresh exploration this hour. */
const allowFresh = (ip, now = Date.now()) => {
    const recent = (fresh.get(ip) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= FRESH_PER_HOUR) { fresh.set(ip, recent); return false; }
    fresh.set(ip, [...recent, now]);
    // Keeps the map from growing without end.
    if (fresh.size > 20_000) for (const [k, v] of fresh) if (!v.some((t) => now - t < 3_600_000)) fresh.delete(k);
    return true;
};

// The same words in a different case or spacing are one question, so they share one saved answer.
const normalise = (q) => q.toLowerCase().replace(/\s+/g, ' ').trim();

const exploreSchema = z.object({
    q: z.string().trim().min(2).max(80).regex(/^[^<>]*$/, 'Remove the < and > characters'),
    region: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US'),
    language: z.string().trim().toLowerCase().regex(/^[a-z]{2,3}$/).default('en'),
});
const trendingSchema = z.object({
    region: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US'),
    category: z.string().trim().regex(/^\d{1,3}$/).optional().or(z.literal('').transform(() => undefined)),
});

const busy = () => new AppError('BUSY', 'We are at capacity for new keywords right now. Keywords other people searched are still instant; please try again later.', 503);

/** The saved answer if there is a recent one, otherwise a fresh one from YouTube. Never sends internal fields. */
const answer = async (req, res, { kind, q, region, language, run }) => {
    const since = new Date(Date.now() - CACHE_HOURS[kind] * 3_600_000);
    const kept = await db.MediaResearchExplore.findOne({ where: { kind, q, region, language, explored_at: { [Op.gte]: since } }, order: [['explored_at', 'DESC']] });
    if (kept) return sendSuccess(req, res, { cached: true, age_minutes: Math.round((Date.now() - kept.explored_at.getTime()) / 60_000), ...kept.result });
    if (!research.enabled()) throw new AppError('UNAVAILABLE', 'Research is not switched on yet', 503);
    if (!allowFresh(req.ip)) throw new AppError('RATE_LIMITED', 'You have searched a lot of new keywords this hour. Please try again a little later.', 429);
    let result;
    try {
        result = await run(research.makeApi(db, { scope: 'public' }));
    } catch (err) {
        if (err.code === 'QUOTA') throw busy();
        throw err;
    }
    await db.MediaResearchExplore.create({ kind, q, region, language, explored_at: new Date(result.taken_at), score: result.score ?? null, result, created_by: 'public' });
    return sendSuccess(req, res, { cached: false, age_minutes: 0, ...result });
};

exports.explore = handler(async (req, res) => {
    const { q, region, language } = parse(exploreSchema, req.query);
    return answer(req, res, { kind: 'keyword', q: normalise(q), region, language, run: (api) => explorer.exploreKeyword(api, { q: normalise(q), region, language }) });
});

exports.trending = handler(async (req, res) => {
    const { region, category } = parse(trendingSchema, req.query);
    return answer(req, res, { kind: 'trending', q: category ? `trending:${category}` : 'trending', region, language: '--', run: (api) => explorer.trending(api, { region, category }) });
});

const waitlistSchema = z.object({
    email: z.string().trim().toLowerCase().email().max(254),
    plan: z.enum(['creator', 'agency', 'api']),
    consent: z.literal(true),
});

/** Always answers the same way, so nobody can find out who else is on the list. */
exports.waitlist = handler(async (req, res) => {
    const data = parse(waitlistSchema, req.body);
    await db.MediaResearchWaitlist.findOrCreate({ where: { email: data.email }, defaults: { email: data.email, plan: data.plan } });
    return sendSuccess(req, res, { joined: true }, 201);
});

exports.allowFresh = allowFresh;
exports.normalise = normalise;
