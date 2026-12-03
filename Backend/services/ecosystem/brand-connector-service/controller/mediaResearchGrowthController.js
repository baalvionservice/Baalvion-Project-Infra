'use strict';
// Free Pro days: referral link and dashboard, coupon redemption, the user's access history, and the staff screens for coupons, referrals and settings.
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const growth = require('../service/researchGrowth');
const plans = require('../service/researchPlans');
const audit = require('../service/audit');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value); if (!p.success) throw invalid(p); return p.data; };
const verified = (req) => { if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first.', 403); };
const siteBase = () => (process.env.RESEARCH_SITE_URL || 'https://research.baalvion.com').replace(/\/$/, '');

/** Middleware: begin the welcome trial the first time a verified person is seen. */
exports.trial = async (req, res, next) => { await growth.ensureTrial(req); next(); };

/** What the plan page needs about free days: where the access comes from, when it ends, and what changes after. */
exports.accessInfo = (plan, now = Date.now()) => {
    if (!plan.via) return null;
    const ends = new Date(plan.period_end).getTime();
    return { source: plan.via, ends_at: plan.period_end, remaining_ms: Math.max(0, ends - now), expiring_soon: ends - now < 2 * growth.DAY, after: 'free',
        limits_after: (() => { const f = plans.free(); return { saved: f.saved, tracked: f.tracked, connected: f.connect, ai_credits: f.aiCredits }; })() };
};

exports.grants = handler(async (req, res) => {
    const rows = await db.MediaResearchGrant.findAll({ where: { user_id: me(req) }, order: [['starts_at', 'DESC']], limit: 100 });
    return sendSuccess(req, res, rows.map((g) => ({ id: g.id, source: g.source, days: g.days, requested_days: g.requested_days, starts_at: g.starts_at, ends_at: g.ends_at, note: g.note })));
});

exports.referrals = handler(async (req, res) => {
    verified(req);
    const userId = me(req);
    const code = await growth.codeFor(userId);
    await growth.settlePendingFor(userId);
    const s = await growth.settings();
    const rows = await db.MediaResearchReferral.findAll({ where: { referrer_id: userId }, order: [['created_at', 'DESC']], limit: 100 });
    // The referrer sees only a status, never who the person is.
    const list = rows.map((r) => ({ id: r.id, status: r.status === 'rejected' ? 'not_counted' : r.status, joined_at: r.created_at, rewarded_at: r.rewarded_at }));
    const rewarded = rows.filter((r) => r.status === 'rewarded').length;
    return sendSuccess(req, res, {
        code, link: `${siteBase()}/signup?ref=${code}`, reward_days: s.referral_reward_days, max_rewards: s.referral_max_rewards,
        rewards_left: Math.max(0, s.referral_max_rewards - rewarded), counts: { pending: rows.filter((r) => r.status === 'pending').length, rewarded },
        items: list,
    });
});

exports.claim = handler(async (req, res) => {
    verified(req);
    const { code } = parse(z.object({ code: z.string().trim().min(4).max(12).regex(/^[A-Za-z0-9]+$/) }), req.body);
    return sendSuccess(req, res, await growth.claimReferral({ userId: me(req), rawCode: code, ip: req.ip }));
});

exports.redeem = handler(async (req, res) => {
    verified(req);
    const { code } = parse(z.object({ code: z.string().trim().min(3).max(40) }), req.body);
    const plan = await plans.planFor(me(req));
    const grant = await growth.redeemCoupon({ userId: me(req), rawCode: code, plan });
    return sendSuccess(req, res, { days: grant.days, ends_at: grant.ends_at });
});

// ---- staff ----

const couponView = (c) => ({
    id: c.id, code: c.code, kind: c.kind, value: c.value, currency: c.currency, audience: c.audience, campaign: c.campaign, influencer: c.influencer,
    max_redemptions: c.max_redemptions, redeemed: c.redeemed, expires_at: c.expires_at, active: c.active, provider_offer_id: c.provider_offer_id, created_at: c.created_at,
});
const couponSchema = z.object({
    code: z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/),
    kind: z.enum(growth.COUPON_KINDS),
    value: z.number().int().positive().max(100_000),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
    audience: z.enum(['anyone', 'new_users']).default('anyone'),
    campaign: z.string().trim().max(80).optional(),
    influencer: z.string().trim().max(80).optional(),
    max_redemptions: z.number().int().positive().max(1_000_000).optional(),
    expires_at: z.string().datetime().optional(),
}).superRefine((c, ctx) => {
    if (c.kind === 'percent' && c.value > 100) ctx.addIssue({ code: 'custom', path: ['value'], message: 'A percentage cannot be over 100' });
    if (c.kind === 'free_days' && c.value > 90) ctx.addIssue({ code: 'custom', path: ['value'], message: 'Free days cannot be over 90' });
    if (c.kind === 'fixed' && !c.currency) ctx.addIssue({ code: 'custom', path: ['currency'], message: 'A fixed discount needs a currency' });
});

exports.staffCoupons = handler(async (req, res) => {
    const rows = await db.MediaResearchCoupon.findAll({ order: [['created_at', 'DESC']], limit: 200 });
    return sendSuccess(req, res, rows.map(couponView));
});
exports.staffCreateCoupon = handler(async (req, res) => {
    const d = parse(couponSchema, req.body);
    const code = growth.normaliseCode(d.code);
    if (await db.MediaResearchCoupon.findOne({ where: { code } })) throw new AppError('CONFLICT', 'A coupon with this code already exists.', 409);
    const c = await db.MediaResearchCoupon.create({ ...d, code, expires_at: d.expires_at || null, created_by: me(req) });
    await audit.record(req, { action: 'research.coupon_created', targetType: 'research_coupon', targetId: String(c.id), after: couponView(c) });
    return sendSuccess(req, res, couponView(c), 201);
});
exports.staffSetCoupon = handler(async (req, res) => {
    const { active } = parse(z.object({ active: z.boolean() }), req.body);
    const c = await db.MediaResearchCoupon.findByPk(idOf(req));
    if (!c) throw notFound('Coupon');
    await c.update({ active });
    await audit.record(req, { action: active ? 'research.coupon_enabled' : 'research.coupon_disabled', targetType: 'research_coupon', targetId: String(c.id) });
    return sendSuccess(req, res, couponView(c));
});
/** Who used a code, and totals: the coupon's analytics. */
exports.staffCouponUse = handler(async (req, res) => {
    const c = await db.MediaResearchCoupon.findByPk(idOf(req));
    if (!c) throw notFound('Coupon');
    const rows = await db.MediaResearchCouponRedemption.findAll({ where: { coupon_id: c.id }, order: [['created_at', 'DESC']], limit: 500 });
    const upgraded = rows.length ? await db.MediaResearchSubscription.count({ where: { user_id: { [Op.in]: rows.map((r) => r.user_id) }, status: 'active' } }) : 0;
    return sendSuccess(req, res, {
        coupon: couponView(c), redemptions: rows.length, remaining: c.max_redemptions == null ? null : Math.max(0, c.max_redemptions - c.redeemed),
        later_on_paid_plan: upgraded, items: rows.map((r) => ({ user_id: r.user_id, at: r.created_at, grant_id: r.grant_id })),
    });
});

exports.staffReferrals = handler(async (req, res) => {
    const status = ['pending', 'rewarded', 'rejected'].includes(req.query.status) ? req.query.status : undefined;
    const rows = await db.MediaResearchReferral.findAll({ where: status ? { status } : {}, order: [['created_at', 'DESC']], limit: 200 });
    const [tally] = await db.sequelize.query('SELECT status, count(*)::int AS n FROM brand.media_research_referrals GROUP BY status');
    return sendSuccess(req, res, {
        totals: tally,
        items: rows.map((r) => ({ id: r.id, referrer_id: r.referrer_id, referee_id: r.referee_id, status: r.status, reason: r.reason, created_at: r.created_at, rewarded_at: r.rewarded_at })),
    });
});

exports.staffSettings = handler(async (req, res) => sendSuccess(req, res, await growth.settings()));
exports.staffSetSettings = handler(async (req, res) => {
    const int = (max) => z.number().int().min(0).max(max).optional();
    const d = parse(z.object({
        trial_days: int(30), trial_max_per_network: int(1000), referral_reward_days: int(30), referral_max_rewards: int(1000),
        referral_claim_window_days: int(90), referral_max_per_network: int(1000), max_free_horizon_days: int(365), coupon_max_per_user: int(100), billing_grace_days: int(30),
    }).strict(), req.body);
    const before = await growth.settings();
    for (const [key, value] of Object.entries(d)) await db.MediaResearchSetting.upsert({ key, value, updated_by: me(req) });
    require('../service/researchCatalog').invalidate();
    await audit.record(req, { action: 'research.settings_changed', targetType: 'research_settings', targetId: 'growth', before, after: d });
    return sendSuccess(req, res, await growth.settings());
});

/** Staff can give days directly (support cases). Goes in the same ledger, so nothing is hidden. */
exports.staffGrant = handler(async (req, res) => {
    const userId = parse(z.string().trim().min(1).max(64).regex(/^[\w.@-]+$/), req.params.userId);
    const { days, note } = parse(z.object({ days: z.number().int().min(1).max(90), note: z.string().trim().min(3).max(200) }), req.body);
    const g = await growth.addGrant({ userId, source: 'admin', ref: `admin:${Date.now()}:${me(req)}`, days, note });
    if (!g || g.capped) throw new AppError('CAP', 'That person is already at the free-days limit.', 409);
    await audit.record(req, { action: 'research.days_granted', targetType: 'research_user', targetId: userId, after: { days: g.days, note } });
    return sendSuccess(req, res, { days: g.days, ends_at: g.ends_at }, 201);
});
