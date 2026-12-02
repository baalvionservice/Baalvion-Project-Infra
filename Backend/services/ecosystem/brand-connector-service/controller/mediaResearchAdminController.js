'use strict';
// The research control center's read models and feature switches. Plans, prices, coupons, trial and referral settings, suspensions and
// manual plan changes already have staff endpoints (billing, growth and plan controllers); this adds what an operator needs to SEE:
// overview, channel connections, fraud signals, AI usage, provider status, activity, one person's account, and the feature switches.
// Counts and operational facts only: no tokens, no keywords, no channel analytics, no message or file contents.
const { z } = require('zod');
const db = require('../models');
const plans = require('../service/researchPlans');
const features = require('../service/researchFeatures');
const billing = require('../service/researchBilling');
const audit = require('../service/audit');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value); if (!p.success) throw invalid(p); return p.data; };
const rows = async (sql, replacements = {}) => (await db.sequelize.query(sql, { replacements }))[0];
const days = (req, d = 30) => Math.min(90, Math.max(1, Number(req.query.days) || d));
const since = (n) => new Date(Date.now() - n * 86_400_000);
const num = (v) => Number(v) || 0;

exports.overview = handler(async (req, res) => {
    const n = days(req);
    const from = since(n);
    const [people] = await rows(`SELECT count(*)::int AS n FROM (SELECT user_id FROM brand.media_research_saved UNION SELECT user_id FROM brand.media_research_user_tracks UNION SELECT user_id FROM brand.media_research_connections
        UNION SELECT user_id FROM brand.media_research_ai_usage UNION SELECT user_id FROM brand.media_research_subscriptions UNION SELECT user_id FROM brand.media_research_trial_claims) u`);
    const [planMix, trials, subs, revenue, conn] = await Promise.all([
        rows("SELECT plan, status, count(*)::int AS n FROM brand.media_research_subscriptions WHERE status IN ('active', 'past_due') GROUP BY plan, status ORDER BY plan"),
        rows('SELECT outcome, count(*)::int AS n FROM brand.media_research_trial_claims WHERE created_at >= :from GROUP BY outcome ORDER BY outcome', { from }),
        rows("SELECT status, count(*)::int AS n FROM brand.media_research_subscriptions WHERE provider = 'razorpay' GROUP BY status ORDER BY status"),
        rows("SELECT currency, count(*)::int AS payments, COALESCE(sum(amount_minor), 0)::bigint AS minor FROM brand.media_research_subscription_payments WHERE status = 'captured' AND occurred_at >= :from GROUP BY currency ORDER BY currency", { from }),
        rows('SELECT count(*)::int AS channels, count(DISTINCT user_id)::int AS people FROM brand.media_research_connections'),
    ]);
    const free = await db.MediaResearchGrant.count({ where: { ends_at: { [require('sequelize').Op.gt]: new Date() } } });
    return sendSuccess(req, res, {
        window_days: n, people_seen: people.n, on_paid_plans: planMix, subscriptions_by_status: subs, trials_started: trials, active_free_grants: free,
        revenue_by_currency: revenue.map((r) => ({ ...r, minor: num(r.minor) })), connections: conn[0],
        note: 'Revenue is the payments Baalvion recorded from the payment service, per currency, never added across currencies.',
    });
});

exports.channels = handler(async (req, res) => {
    const [t] = await rows('SELECT count(*)::int AS channels, count(DISTINCT user_id)::int AS people, count(*) FILTER (WHERE monetary)::int AS with_revenue_access FROM brand.media_research_connections');
    const age = await rows(`SELECT CASE WHEN last_synced_at IS NULL THEN 'never' WHEN last_synced_at > now() - interval '1 day' THEN 'under_1_day' WHEN last_synced_at > now() - interval '7 days' THEN '1_to_7_days' ELSE 'over_7_days' END AS freshness, count(*)::int AS n
        FROM brand.media_research_connections GROUP BY 1 ORDER BY 1`);
    const notes = await rows(`SELECT last_sync_note AS note, count(*)::int AS n FROM brand.media_research_connections WHERE last_sync_note IS NOT NULL AND last_sync_note <> '' GROUP BY 1 ORDER BY n DESC LIMIT 10`);
    const stale = await rows(`SELECT id, user_id, title, last_synced_at, last_sync_note FROM brand.media_research_connections WHERE last_synced_at IS NULL OR last_synced_at < now() - interval '3 days' ORDER BY last_synced_at NULLS FIRST LIMIT 25`);
    return sendSuccess(req, res, { totals: t, freshness: age, sync_notes: notes, needs_attention: stale, note: 'Only connection status is shown. Tokens and channel analytics are never visible here.' });
});

exports.fraud = handler(async (req, res) => {
    const n = days(req);
    const from = since(n);
    const [trials, referrals, networks, referrers, failedPay, codes, suspended] = await Promise.all([
        rows('SELECT outcome, count(*)::int AS n FROM brand.media_research_trial_claims WHERE created_at >= :from GROUP BY outcome ORDER BY n DESC', { from }),
        rows("SELECT status, COALESCE(reason, '') AS reason, count(*)::int AS n FROM brand.media_research_referrals WHERE created_at >= :from GROUP BY status, reason ORDER BY n DESC", { from }),
        rows("SELECT left(ip_hash, 8) AS network, count(*)::int AS trial_accounts, count(*) FILTER (WHERE outcome = 'network_limit')::int AS refused FROM brand.media_research_trial_claims WHERE ip_hash IS NOT NULL AND created_at >= :from GROUP BY ip_hash HAVING count(*) >= 3 ORDER BY trial_accounts DESC LIMIT 20", { from }),
        rows("SELECT referrer_id, count(*)::int AS referrals, count(*) FILTER (WHERE status = 'rewarded')::int AS rewarded, count(*) FILTER (WHERE status = 'rejected')::int AS rejected FROM brand.media_research_referrals WHERE created_at >= :from GROUP BY referrer_id HAVING count(*) >= 3 ORDER BY referrals DESC LIMIT 20", { from }),
        rows("SELECT user_id, count(*)::int AS failed FROM brand.media_research_subscription_payments WHERE status = 'failed' AND occurred_at >= :from GROUP BY user_id HAVING count(*) >= 2 ORDER BY failed DESC LIMIT 20", { from }),
        rows('SELECT c.code, c.kind, c.redeemed, c.max_redemptions, count(r.id) FILTER (WHERE r.created_at >= :from)::int AS recent FROM brand.media_research_coupons c LEFT JOIN brand.media_research_coupon_redemptions r ON r.coupon_id = c.id GROUP BY c.id ORDER BY recent DESC LIMIT 10', { from }),
        db.MediaResearchBlock.count(),
    ]);
    return sendSuccess(req, res, {
        window_days: n, trial_outcomes: trials, referral_outcomes: referrals, networks_with_many_trials: networks, heavy_referrers: referrers,
        repeated_payment_failures: failedPay, busiest_codes: codes, suspended_accounts: suspended,
        note: 'These are signals for a person to review, not proof. Networks are shown as a short hash prefix, never an IP address. Act through suspend, coupon and settings controls.',
    });
});

exports.ai = handler(async (req, res) => {
    const n = days(req, 30);
    const from = since(n);
    const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
    const [byFeature, daily, top, failures] = await Promise.all([
        rows(`SELECT feature, count(*)::int AS calls, count(*) FILTER (WHERE NOT ok)::int AS failures, COALESCE(sum(credits) FILTER (WHERE ok), 0)::int AS credits, COALESCE(sum(cost_usd) FILTER (WHERE ok), 0)::float AS cost_usd
            FROM brand.media_research_ai_usage WHERE created_at >= :from GROUP BY feature ORDER BY calls DESC`, { from }),
        rows(`SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day, count(*)::int AS calls, count(*) FILTER (WHERE NOT ok)::int AS failures, COALESCE(sum(credits) FILTER (WHERE ok), 0)::int AS credits
            FROM brand.media_research_ai_usage WHERE created_at >= :from GROUP BY 1 ORDER BY 1`, { from }),
        rows(`SELECT user_id, COALESCE(sum(credits), 0)::int AS credits, count(*)::int AS calls FROM brand.media_research_ai_usage WHERE ok AND created_at >= :month GROUP BY user_id ORDER BY credits DESC LIMIT 10`, { month: monthStart }),
        rows(`SELECT COALESCE(note, '') AS reason, count(*)::int AS n FROM brand.media_research_ai_usage WHERE NOT ok AND created_at >= :from GROUP BY 1 ORDER BY n DESC LIMIT 10`, { from }),
    ]);
    return sendSuccess(req, res, {
        window_days: n, by_feature: byFeature, daily, top_users_this_month: top, failure_reasons: failures,
        cost_note: 'Cost is what Baalvion recorded for successful calls, in US dollars. A failed call costs the user no credits.',
        enabled: await require('../service/aiText').enabled(),
    });
});

exports.providers = handler(async (req, res) => {
    const day = since(1);
    const [aiFail, aiAll, events, lastEvent, syncNotes, failedPayments] = await Promise.all([
        db.MediaResearchAiUsage.count({ where: { ok: false, created_at: { [require('sequelize').Op.gte]: day } } }),
        db.MediaResearchAiUsage.count({ where: { created_at: { [require('sequelize').Op.gte]: day } } }),
        rows('SELECT type, count(*)::int AS n FROM brand.media_research_billing_events WHERE created_at >= :day GROUP BY type ORDER BY n DESC', { day }),
        rows('SELECT type, created_at FROM brand.media_research_billing_events ORDER BY created_at DESC LIMIT 1'),
        db.MediaResearchConnection.count({ where: { last_sync_note: { [require('sequelize').Op.and]: [{ [require('sequelize').Op.ne]: null }, { [require('sequelize').Op.ne]: '' }] } } }),
        db.MediaResearchSubPayment.count({ where: { status: 'failed', occurred_at: { [require('sequelize').Op.gte]: since(7) } } }),
    ]);
    const quota = await require('../service/research').quotaStatus(db);
    return sendSuccess(req, res, {
        youtube: { configured: require('../service/research').enabled(), quota },
        ai: { configured: await require('../service/aiText').enabled(), calls_24h: aiAll, failures_24h: aiFail, failure_rate: aiAll ? Math.round((aiFail / aiAll) * 1000) / 10 : null },
        payments: { keys_present: await billing.configured(), plans_for_sale: await billing.enabled(), webhook_events_24h: events, last_webhook: lastEvent[0] || null, failed_payments_7d: failedPayments },
        google_connect: { configured: require('../service/googleChannels').enabled(), channels_with_sync_notes: syncNotes },
        note: 'Configured means credentials are present, not that the provider is currently reachable. Failure counts come from calls Baalvion actually made.',
    });
});

exports.activity = handler(async (req, res) => {
    const n = days(req, 14);
    const from = since(n);
    const parts = [
        ['saved_keywords', 'brand.media_research_saved', 'created_at'], ['ai_calls', 'brand.media_research_ai_usage', 'created_at'], ['content_checks', 'brand.media_research_risk_reports', 'created_at'],
        ['deals', 'brand.media_research_deals', 'created_at'], ['tracked_channels', 'brand.media_research_user_tracks', 'created_at'], ['new_accounts_seen', 'brand.media_research_trial_claims', 'created_at'],
    ];
    const series = {};
    for (const [name, table, col] of parts) series[name] = await rows(`SELECT to_char(date_trunc('day', ${col}), 'YYYY-MM-DD') AS day, count(*)::int AS n FROM ${table} WHERE ${col} >= :from GROUP BY 1 ORDER BY 1`, { from });
    const active = async (d) => (await rows(`SELECT count(DISTINCT user_id)::int AS n FROM (
        SELECT user_id FROM brand.media_research_saved WHERE created_at >= :f UNION ALL SELECT user_id FROM brand.media_research_ai_usage WHERE created_at >= :f
        UNION ALL SELECT user_id FROM brand.media_research_risk_reports WHERE created_at >= :f UNION ALL SELECT user_id FROM brand.media_research_deals WHERE created_at >= :f) a`, { f: since(d) }))[0].n;
    return sendSuccess(req, res, { window_days: n, active_people_7d: await active(7), active_people_30d: await active(30), daily: series, note: 'A person counts as active if they saved a keyword, used AI, ran a content check or logged a deal. Searching without an account is not counted.' });
});

const userParam = z.string().trim().min(1).max(64).regex(/^[\w.@-]+$/);
/** One person's account as support sees it. Plan, billing, free days, referrals and limits; never their keywords, files, projects or channel analytics. */
exports.user = handler(async (req, res) => {
    const userId = parse(userParam, req.params.userId);
    const [plan, sub, grants, pays, refs, conns, ai, block, rewards] = await Promise.all([
        plans.planFor(userId), db.MediaResearchSubscription.findByPk(userId),
        db.MediaResearchGrant.findAll({ where: { user_id: userId }, order: [['starts_at', 'DESC']], limit: 20 }),
        db.MediaResearchSubPayment.findAll({ where: { user_id: userId }, order: [['occurred_at', 'DESC']], limit: 10 }),
        rows("SELECT status, count(*)::int AS n FROM brand.media_research_referrals WHERE referrer_id = :u GROUP BY status", { u: userId }),
        db.MediaResearchConnection.count({ where: { user_id: userId } }),
        rows("SELECT COALESCE(sum(credits), 0)::int AS credits FROM brand.media_research_ai_usage WHERE ok AND user_id = :u AND created_at >= date_trunc('month', now())", { u: userId }),
        db.MediaResearchBlock.findByPk(userId),
        db.MediaResearchTrialClaim.findByPk(userId),
    ]);
    if (!sub && !grants.length && !block && !conns && !rewards && !pays.length && !(await db.MediaResearchSaved.count({ where: { user_id: userId } }))) throw notFound('Person');
    return sendSuccess(req, res, {
        user_id: userId, plan: plan.id, plan_name: plan.name, via: plan.via, period_end: plan.period_end,
        subscription: sub ? { plan: sub.plan, status: sub.status, provider: sub.provider, interval: sub.interval, currency: sub.currency, amount_minor: sub.amount_minor, cancelling: sub.cancel_at_period_end, last_failed_at: sub.last_failed_at, failure_reason: sub.failure_reason } : null,
        free_access: grants.map((g) => ({ source: g.source, days: g.days, starts_at: g.starts_at, ends_at: g.ends_at, note: g.note })),
        payments: pays.map((p) => ({ status: p.status, amount_minor: Number(p.amount_minor), currency: p.currency, plan: p.plan, interval: p.interval, failure_reason: p.failure_reason, at: p.occurred_at })),
        referrals_made: refs, connected_channels: conns, ai_credits_this_month: ai[0].credits, trial: rewards ? { outcome: rewards.outcome, at: rewards.created_at } : null,
        suspended: block ? { reason: block.reason, since: block.created_at } : null,
        note: 'This view never shows a person\'s keywords, projects, files, deals or channel analytics.',
    });
});

exports.features = handler(async (req, res) => {
    const state = await features.all();
    return sendSuccess(req, res, Object.entries(features.FEATURES).map(([key, label]) => ({ key, label, on: state[key] })));
});
exports.setFeatures = handler(async (req, res) => {
    const shape = Object.fromEntries(Object.keys(features.FEATURES).map((k) => [k, z.boolean().optional()]));
    const d = parse(z.object({ ...shape, note: z.string().trim().max(200).optional() }).strict(), req.body);
    const { note, ...flags } = d;
    if (!Object.keys(flags).length) throw new AppError('VALIDATION_ERROR', 'Say which feature to switch on or off.', 400);
    const before = await features.all();
    const row = await db.MediaResearchSetting.findByPk('features');
    const next = { ...(row && row.value && typeof row.value === 'object' ? row.value : {}), ...flags };
    await db.MediaResearchSetting.upsert({ key: 'features', value: next, updated_by: me(req) });
    features.invalidate();
    await audit.record(req, { action: 'research.features_changed', targetType: 'research_features', targetId: 'features', before, after: await features.all(), note: note || null });
    return sendSuccess(req, res, Object.entries(features.FEATURES).map(([key, label]) => ({ key, label, on: next[key] !== false })));
});
