'use strict';
// Plans: what a user's plan allows, upgrading through Razorpay, the webhook that confirms it, and staff controls (set a plan, suspend).
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const plans = require('../service/researchPlans');
const billing = require('../service/researchBilling');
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
    ai_credits: Number((await db.MediaResearchAiUsage.sum('credits', { where: { user_id: userId, ok: true, created_at: { [Op.gte]: monthStart() } } })) || 0),
});

exports.plan = handler(async (req, res) => {
    const userId = me(req);
    const p = await plans.planFor(userId);
    const sub = await db.MediaResearchSubscription.findByPk(userId);
    return sendSuccess(req, res, {
        plan: p.id, name: p.name, period_end: p.period_end,
        limits: { saved: p.saved, tracked: p.tracked, connected: p.connect, ai_credits: p.aiCredits },
        usage: await usageOf(userId), can_upgrade: await billing.enabled(), cancelling: Boolean(sub && sub.provider === 'razorpay' && sub.status === 'cancelling'),
    });
});

exports.checkout = handler(async (req, res) => {
    if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first.', 403);
    const { plan } = parse(z.object({ plan: z.enum(['creator', 'agency']) }), req.body);
    if (!(await billing.enabled())) throw new AppError('UNAVAILABLE', 'Paid plans are not switched on yet', 503);
    const current = await plans.planFor(me(req));
    if (current.id === plan) throw new AppError('CONFLICT', `You are already on the ${current.name} plan.`, 409);
    const sub = await billing.createSubscription({ planKey: plan, userId: me(req) });
    // The plan only changes when Razorpay confirms the payment by webhook; this row just links the subscription to the user.
    await db.MediaResearchSubscription.upsert({ user_id: me(req), plan: current.id === 'free' ? 'free' : current.id, status: current.id === 'free' ? 'pending' : 'active', provider: 'razorpay', provider_ref: sub.id, current_period_end: current.period_end || null });
    return sendSuccess(req, res, { url: sub.short_url, subscription: sub.id });
});

exports.cancel = handler(async (req, res) => {
    const sub = await db.MediaResearchSubscription.findByPk(me(req));
    if (!sub || sub.provider !== 'razorpay' || !sub.provider_ref || !['active'].includes(sub.status)) throw new AppError('NOT_FOUND', 'You have no paid subscription to cancel.', 404);
    await billing.cancelAtPeriodEnd(sub.provider_ref);
    // The plan stays until the period ends; the webhook ends it then.
    await sub.update({ status: 'active' });
    return sendSuccess(req, res, { cancelling: true, period_end: sub.current_period_end });
});

/** Razorpay's webhook. The signature covers the exact bytes, so the raw body is used. Valid events are applied once. */
exports.webhook = async (req, res) => {
    try {
        const raw = req.rawBody;
        if (!raw || !(await billing.verifyWebhook(raw, req.headers['x-razorpay-signature']))) return res.status(400).json({ success: false, error: { code: 'BAD_SIGNATURE', message: 'Signature not valid' } });
        const event = JSON.parse(raw.toString('utf8'));
        const eventId = String(req.headers['x-razorpay-event-id'] || '').slice(0, 80);
        if (eventId) {
            const [, fresh] = await db.MediaResearchBillingEvent.findOrCreate({ where: { event_id: eventId }, defaults: { event_id: eventId, type: String(event.event).slice(0, 60) } });
            if (!fresh) return res.json({ success: true, duplicate: true });
        }
        const entity = event.payload?.subscription?.entity;
        if (entity?.id) {
            let sub = await db.MediaResearchSubscription.findOne({ where: { provider_ref: entity.id } });
            const userId = sub?.user_id || entity.notes?.user_id;
            const planKey = entity.notes?.plan || sub?.plan;
            if (userId) {
                const base = { user_id: String(userId), provider: 'razorpay', provider_ref: entity.id };
                if (['subscription.activated', 'subscription.charged'].includes(event.event) && plans.PAID[planKey]) {
                    await db.MediaResearchSubscription.upsert({ ...base, plan: planKey, status: 'active', current_period_end: entity.current_end ? new Date(entity.current_end * 1000) : null });
                } else if (['subscription.cancelled', 'subscription.completed', 'subscription.halted', 'subscription.expired'].includes(event.event)) {
                    await db.MediaResearchSubscription.upsert({ ...base, plan: sub?.plan || planKey || 'free', status: 'ended', current_period_end: sub?.current_period_end || null });
                }
            }
        }
        return res.json({ success: true });
    } catch (err) {
        console.error('[BaalvionMedia] billing webhook:', err.message);
        // A failure on our side asks Razorpay to send it again.
        return res.status(500).json({ success: false });
    }
};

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
    const [subs] = await db.sequelize.query("SELECT plan, count(*)::int AS n FROM brand.media_research_subscriptions WHERE status = 'active' GROUP BY plan");
    return sendSuccess(req, res, {
        quota: await require('../service/research').quotaStatus(db),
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
    const { plan, note } = parse(z.object({ plan: z.enum(plans.PLAN_IDS), note: z.string().trim().max(200).optional() }), req.body);
    const before = await plans.planFor(userId);
    if (plan === 'free') await db.MediaResearchSubscription.upsert({ user_id: userId, plan: 'free', status: 'ended', provider: 'admin', provider_ref: null, current_period_end: null });
    else await db.MediaResearchSubscription.upsert({ user_id: userId, plan, status: 'active', provider: 'admin', provider_ref: null, current_period_end: null });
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
