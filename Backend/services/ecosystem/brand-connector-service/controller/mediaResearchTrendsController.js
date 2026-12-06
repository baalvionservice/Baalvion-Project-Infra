'use strict';
// 12-month trend graphs. Paid data, so: paid plans only, a saved copy is read before anything is bought, one request per keyword set at a time,
// and a per-person and a whole-site daily limit. Nothing is bought unless the person presses the button.
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const trends = require('../service/researchTrends');
const plans = require('../service/researchPlans');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid } = require('../utils/handler');

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
const limits = () => ({
    days: num(process.env.RESEARCH_TRENDS_DAYS, 7),
    perUser: num(process.env.RESEARCH_TRENDS_PER_USER_DAY, 15),
    perSite: num(process.env.RESEARCH_TRENDS_SITE_DAY, 100),
});

const schema = z.object({
    keywords: z.array(z.string().trim().min(2).max(60).regex(/^[^<>]*$/)).min(1).max(trends.MAX_KEYWORDS),
    region: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US'),
    language: z.string().trim().toLowerCase().regex(/^[a-z]{2,3}$/).default('en'),
    only_saved: z.boolean().default(false),
});

const dayStart = () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d; };

const view = (row, cached) => ({
    cached, age_minutes: Math.round((Date.now() - row.explored_at.getTime()) / 60_000), taken_at: row.explored_at.toISOString(),
    keywords: row.result.keywords, series: row.result.series,
    source: 'Google Trends for YouTube searches, through DataForSEO',
    note: 'Relative interest from 0 to 100 over the last 12 months, where 100 is the busiest week of the busiest keyword shown. It is not the number of searches and it does not predict future views.',
});

const findSaved = (where, days) => db.MediaResearchExplore.findOne({ where: { ...where, explored_at: { [Op.gte]: new Date(Date.now() - days * 86_400_000) } }, order: [['explored_at', 'DESC']] });

exports.get = handler(async (req, res) => {
    const p = schema.safeParse(req.body);
    if (!p.success) throw invalid(p);
    const { keywords: asked, region, language, only_saved: onlySaved } = p.data;
    if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first.', 403);
    const userId = String(req.auth.userId);
    const plan = await plans.planFor(userId);
    if (plan.id === 'free' || plan.via) throw new AppError('PLAN_REQUIRED', '12-month trends are part of paid plans. Nothing was charged.', 403);
    const keywords = [...new Set(asked.map(trends.normalise))];
    const q = trends.cacheKey(keywords);
    if (q.length > 100) throw new AppError('VALIDATION_ERROR', 'Those keywords are too long to compare together.', 400);
    if (!trends.locationFor(region)) throw new AppError('VALIDATION_ERROR', 'Trend data is not available for that country.', 400);
    const where = { kind: 'trend', q, region, language };
    const { days, perUser, perSite } = limits();

    const saved = await findSaved(where, days);
    if (saved) return sendSuccess(req, res, view(saved, true));
    if (onlySaved) return sendSuccess(req, res, { saved: false, available: trends.enabled() });
    if (!trends.enabled()) throw new AppError('UNAVAILABLE', 'Trend data is not connected yet', 503);

    // One buyer at a time per keyword set: two people pressing together buy it once.
    const row = await db.sequelize.transaction(async (transaction) => {
        await db.sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:k))', { replacements: { k: `research-trend:${region}:${language}:${q}` }, transaction });
        const again = await findSaved(where, days);
        if (again) return { row: again, cached: true };
        const since = { [Op.gte]: dayStart() };
        if ((await db.MediaResearchExplore.count({ where: { kind: 'trend', created_by: `user:${userId}`, created_at: since }, transaction })) >= perUser) {
            throw new AppError('LIMIT', `You have fetched ${perUser} new trends today. Saved ones still open. Try again tomorrow.`, 429);
        }
        if ((await db.MediaResearchExplore.count({ where: { kind: 'trend', created_at: since }, transaction })) >= perSite) {
            throw new AppError('BUSY', 'New trend lookups are paused for today. Saved ones still open. Please try again tomorrow.', 503);
        }
        const out = await trends.fetchTrends({ keywords, region, language });
        const created = await db.MediaResearchExplore.create({
            kind: 'trend', q, region, language, explored_at: new Date(), score: null, created_by: `user:${userId}`,
            result: { keywords, series: out.series, cost_usd: out.cost_usd },
        }, { transaction });
        return { row: created, cached: false };
    });
    return sendSuccess(req, res, view(row.row, row.cached));
});
