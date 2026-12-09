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

const CACHE_HOURS = { keyword: 24, shorts: 24, trending: 1 };
// Fresh (uncached) explorations one address may start, so one visitor cannot spend the day's public share.
const FRESH_PER_HOUR = 6;
const fresh = new Map();

const parse = (schema, value) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw invalid(parsed);
    return parsed.data;
};

/** True and counted if this address may start another fresh exploration this hour. */
const allowFresh = (ip, now = Date.now(), limit = FRESH_PER_HOUR) => {
    const recent = (fresh.get(ip) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= limit) { fresh.set(ip, recent); return false; }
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

// With no quota extension, new lookups run out on busy days. An older saved answer, clearly labelled, is better than an error.
const STALE_DAYS = 7;
const staleFor = async ({ kind, q, region, language }) => {
    const kept = await db.MediaResearchExplore.findOne({
        where: { kind, q, region, language, explored_at: { [Op.gte]: new Date(Date.now() - STALE_DAYS * 86_400_000) } }, order: [['explored_at', 'DESC']],
    });
    return kept ? { cached: true, stale: true, age_minutes: Math.round((Date.now() - kept.explored_at.getTime()) / 60_000), result: kept.result } : null;
};

/**
 * The saved answer if there is a recent one, otherwise a fresh one from YouTube using the public share of the daily allowance.
 * `limitKey` is who is counted for the per-hour limit on fresh searches (an address, or a signed-in user with a higher limit).
 * Shared by the public website and by signed-in accounts. Returns { cached, age_minutes, result }.
 */
const obtain = async ({ kind, q, region, language, run, limitKey, limit, createdBy = 'public' }) => {
    const since = new Date(Date.now() - CACHE_HOURS[kind] * 3_600_000);
    const kept = await db.MediaResearchExplore.findOne({ where: { kind, q, region, language, explored_at: { [Op.gte]: since } }, order: [['explored_at', 'DESC']] });
    if (kept) return { cached: true, age_minutes: Math.round((Date.now() - kept.explored_at.getTime()) / 60_000), result: kept.result };
    if (!research.enabled()) throw new AppError('UNAVAILABLE', 'Research is not switched on yet', 503);
    if (!allowFresh(limitKey, Date.now(), limit)) {
        const older = await staleFor({ kind, q, region, language });
        if (older) return older;
        throw new AppError('RATE_LIMITED', 'You have searched a lot of new keywords this hour. Please try again a little later.', 429);
    }
    let result;
    try {
        result = await run(research.makeApi(db, { scope: 'public' }));
    } catch (err) {
        if (err.code === 'QUOTA') {
            const older = await staleFor({ kind, q, region, language });
            if (older) return older;
            throw busy();
        }
        throw err;
    }
    await db.MediaResearchExplore.create({ kind, q, region, language, explored_at: new Date(result.taken_at), score: result.score ?? null, result, created_by: createdBy });
    return { cached: false, stale: false, age_minutes: 0, result };
};

const answer = async (req, res, { kind, q, region, language, run }) => {
    const { cached, stale = false, age_minutes: age, result } = await obtain({ kind, q, region, language, run, limitKey: req.ip });
    return sendSuccess(req, res, { cached, stale, age_minutes: age, ...result });
};

/** A keyword exploration for a signed-in user: same saved answers, a higher limit on fresh searches. */
exports.exploreKeywordFor = async ({ q, region, language, userId }) => obtain({
    kind: 'keyword', q: normalise(q), region, language, limitKey: `user:${userId}`, limit: (await require('../service/researchPlans').planFor(userId)).freshPerHour, createdBy: `user:${userId}`,
    run: (api) => explorer.exploreKeyword(api, { q: normalise(q), region, language }),
});
/** The saved keyword answer without ever spending YouTube units (used when saving). Null if none is saved. */
/** Shorts research for a keyword: its own saved answers (kind "shorts"), the same limits as a keyword search. */
exports.shorts = handler(async (req, res) => {
    const { q, region, language } = parse(exploreSchema, req.query);
    return answer(req, res, { kind: 'shorts', q: normalise(q), region, language, run: (api) => explorer.exploreShorts(api, { q: normalise(q), region, language }) });
});

exports.savedAnswerFor = async ({ q, region, language }) => {
    const kept = await db.MediaResearchExplore.findOne({
        where: { kind: 'keyword', q: normalise(q), region, language, explored_at: { [Op.gte]: new Date(Date.now() - CACHE_HOURS.keyword * 3_600_000) } }, order: [['explored_at', 'DESC']],
    });
    return kept ? { cached: true, age_minutes: Math.round((Date.now() - kept.explored_at.getTime()) / 60_000), result: kept.result } : null;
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
    plan: z.enum(['creator', 'premium', 'agency', 'api']),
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
