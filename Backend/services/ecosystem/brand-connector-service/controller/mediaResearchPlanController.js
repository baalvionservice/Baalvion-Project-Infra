'use strict';
// Plans: what a user's plan allows, upgrading through Razorpay, the webhook that confirms it, and staff controls (set a plan, suspend).
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const plans = require('../service/researchPlans');
const billing = require('../service/researchBilling');
const bill = require('./mediaResearchBillingController');
const audit = require('../service/audit');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value); if (!p.success) throw invalid(p); return p.data; };
const monthStart = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); };

const usageOf = async (userId) => ({
    saved: await db.MediaResearchSaved.count({ where: { user_id: userId } }),
    tracked: await db.MediaResearchUserTrack.count({ where: { user_id: userId } }),
    connected: await db.MediaResearchConnection.count({ where: { user_id: userId } }),
    deals: await db.MediaResearchDeal.count({ where: { user_id: userId } }),
    rank_tracks: await db.MediaResearchRankTrack.count({ where: { user_id: userId } }),
    risk_checks: await db.MediaResearchRiskReport.count({ where: { user_id: userId, created_at: { [Op.gte]: monthStart() } } }),
    ai_credits: Number((await db.MediaResearchAiUsage.sum('credits', { where: { user_id: userId, ok: true, created_at: { [Op.gte]: monthStart() } } })) || 0),
});

exports.plan = handler(async (req, res) => {
    const userId = me(req);
    await require('../service/researchGrowth').settleReferral(userId).catch(() => null);
    const p = await plans.planFor(userId);
    return sendSuccess(req, res, {
        plan: p.id, name: p.name, period_end: p.period_end, access: require('./mediaResearchGrowthController').accessInfo(p),
        limits: { saved: p.saved, deals: p.businessDeals, tracked: p.tracked, connected: p.connect, ai_credits: p.aiCredits, risk_checks: p.riskChecks, rank_tracks: require('../service/researchRank').limitFor(p) },
        usage: await usageOf(userId), can_upgrade: (await billing.enabled()) || require('../service/researchPass').offered().length > 0, billing: await bill.summary(userId, p), features: await require('../service/researchFeatures').all(),
    });
});

// Checkout, plan changes, cancelling, history and the webhook live in mediaResearchBillingController.
Object.assign(exports, { checkout: bill.checkout, cancel: bill.cancel, webhook: bill.webhook });

// ---- staff: see users, set a plan, suspend ----

exports.users = handler(async (req, res) => {
    const q = String(req.query.q || '').replace(/[^\w.@-]/g, '').slice(0, 64);
    const [rows] = await db.sequelize.query(
        `SELECT u.user_id FROM (
            SELECT user_id FROM brand.media_research_saved UNION SELECT user_id FROM brand.media_research_user_tracks UNION SELECT user_id FROM brand.media_research_connections
            UNION SELECT user_id FROM brand.media_research_ai_usage UNION SELECT user_id FROM brand.media_research_subscriptions UNION SELECT user_id FROM brand.media_research_blocks
         ) u ${q ? 'WHERE u.user_id ILIKE :like' : ''} ORDER BY u.user_id LIMIT 100`, { replacements: { like: `%${q}%` } });
    const out = [];
    for (const { user_id: id } of rows) {
        const p = await plans.planFor(id);
        out.push({ user_id: id, plan: p.id, ...(await usageOf(id)), blocked: Boolean(await db.MediaResearchBlock.findByPk(id)) });
    }
    return sendSuccess(req, res, out);
});

/** One screen for the team: is it healthy, who is using it, what is it costing. Counts only; no personal details. */
exports.health = handler(async (req, res) => {
    const since = new Date(Date.now() - 86_400_000);
    const count = (m, where) => db[m].count(where ? { where } : undefined);
    const sum = async (field, where) => Number((await db.MediaResearchAiUsage.sum(field, { where })) || 0);
    const month = { created_at: { [Op.gte]: monthStart() } };
    const [subs] = await db.sequelize.query("SELECT plan, count(*)::int AS n FROM brand.media_research_subscriptions WHERE status IN ('active', 'past_due') GROUP BY plan");
    // Job health: are scheduled refreshes actually landing? Overdue = no new snapshot in 36 hours (a daily job missed at least one run).
    const [[jobRow]] = await db.sequelize.query(`SELECT
        (SELECT count(*)::int FROM brand.media_research_channels) AS channels,
        (SELECT count(*)::int FROM brand.media_research_channels c WHERE NOT EXISTS (SELECT 1 FROM brand.media_research_snapshots s WHERE s.channel_id = c.id AND s.taken_at > now() - interval '36 hours')) AS channels_overdue,
        (SELECT max(taken_at) FROM brand.media_research_snapshots) AS newest_snapshot_at,
        (SELECT count(*)::int FROM brand.media_research_connections WHERE last_synced_at IS NULL OR last_synced_at < now() - interval '48 hours') AS connections_overdue`);
    const [payRows] = await db.sequelize.query('SELECT status, count(*)::int AS n FROM brand.media_research_subscription_payments WHERE occurred_at >= :since GROUP BY status', { replacements: { since } });
    const metrics = require('../service/researchMetrics');
    return sendSuccess(req, res, {
        quota: await require('../service/research').quotaStatus(db),
        jobs: { auto_refresh_on: process.env.RESEARCH_AUTO === 'true', ...jobRow },
        payments_24h: { by_status: Object.fromEntries(payRows.map((r) => [r.status, r.n])), past_due_subscriptions: await count('MediaResearchSubscription', { status: 'past_due' }) },
        errors: { scope: 'this process only, since it started', last_15_min: metrics.summary(15), last_60_min: metrics.summary(60) },
        people: { saved_keywords: await count('MediaResearchSaved'), tracked_links: await count('MediaResearchUserTrack'), connected_channels: await count('MediaResearchConnection'), suspended: await count('MediaResearchBlock') },
        last_24h: { fresh_searches: await count('MediaResearchExplore', { explored_at: { [Op.gte]: since } }), ai_calls: await count('MediaResearchAiUsage', { created_at: { [Op.gte]: since } }), ai_failures: await count('MediaResearchAiUsage', { created_at: { [Op.gte]: since }, ok: false }) },
        ai_this_month: { credits: await sum('credits', { ...month, ok: true }), cost_usd: Math.round((await sum('cost_usd', { ...month, ok: true })) * 10000) / 10000 },
        paid_plans: subs, waitlist: await count('MediaResearchWaitlist'),
        services: { youtube: require('../service/research').enabled(), payments: await billing.enabled(), ai: await require('../service/aiText').enabled(), google_connect: require('../service/googleChannels').enabled() },
    });
});

const userParam = z.string().trim().min(1).max(64).regex(/^[\w.@-]+$/);
exports.setPlan = handler(async (req, res) => {
    const userId = parse(userParam, req.params.userId);
    const ids = await plans.planIds();
    const { plan, note } = parse(z.object({ plan: z.string().refine((v) => ids.includes(v), 'Unknown plan'), note: z.string().trim().max(200).optional() }), req.body);
    const before = await plans.planFor(userId);
    if (plan === 'free') await db.MediaResearchSubscription.upsert({ user_id: userId, plan: 'free', status: 'ended', provider: 'admin', provider_ref: null, current_period_end: null, cancel_at_period_end: false, pending_plan: null, pending_price_id: null });
    else await db.MediaResearchSubscription.upsert({ user_id: userId, plan, status: 'active', provider: 'admin', provider_ref: null, current_period_end: null, cancel_at_period_end: false, pending_plan: null, pending_price_id: null });
    await audit.record(req, { action: 'research.plan_set', targetType: 'research_user', targetId: userId, before: { plan: before.id }, after: { plan }, note: note || null });
    return sendSuccess(req, res, { user_id: userId, plan });
});

exports.block = handler(async (req, res) => {
    const userId = parse(userParam, req.params.userId);
    const { reason } = parse(z.object({ reason: z.string().trim().min(3).max(300) }), req.body);
    await db.MediaResearchBlock.upsert({ user_id: userId, reason, created_by: me(req) });
    await audit.record(req, { action: 'research.user_suspended', targetType: 'research_user', targetId: userId, after: { reason } });
    return sendSuccess(req, res, { blocked: true });
});
exports.unblock = handler(async (req, res) => {
    const userId = parse(userParam, req.params.userId);
    await db.MediaResearchBlock.destroy({ where: { user_id: userId } });
    await audit.record(req, { action: 'research.user_reinstated', targetType: 'research_user', targetId: userId });
    return sendSuccess(req, res, { blocked: false });
});

/** For the account router: a suspended account cannot use research features. */
exports.suspendedCheck = async (req, res, next) => {
    try {
        if (await db.MediaResearchBlock.findByPk(String(req.auth.userId))) return next(new AppError('ACCOUNT_SUSPENDED', 'This account is suspended. Please contact support.', 403));
        return next();
    } catch (err) { return next(err); }
};
