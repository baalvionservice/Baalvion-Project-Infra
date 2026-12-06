'use strict';
// Razorpay subscriptions for the paid research plans. Keys come from the central vault (admin.baalvion.com, site "research") or the
// server's settings. Hosted payment pages are used (short_url), so the site never loads Razorpay's scripts. Nothing here logs a secret.
const crypto = require('crypto');
const { AppError } = require('../utils/errors');

const cfg = (env = process.env) => ({
    keyId: env.RAZORPAY_KEY_ID || '', keySecret: env.RAZORPAY_KEY_SECRET || '', webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || '',
    apiBase: (env.RAZORPAY_API_BASE || 'https://api.razorpay.com/v1').replace(/\/$/, ''),
    planIds: { creator: env.RESEARCH_RAZORPAY_PLAN_CREATOR || '', agency: env.RESEARCH_RAZORPAY_PLAN_AGENCY || '' },
    cmsUrl: (env.CMS_INTERNAL_URL || env.CMS_BASE_URL || '').replace(/\/+$/, ''), internalSecret: env.INTERNAL_SERVICE_SECRET || '',
    slug: env.PAYMENT_SITE_SLUG || 'research',
});

/** Keys: central vault first (fail-open), then settings. */
const keysWithSource = async (fetcher = fetch) => {
    const c = cfg();
    if (c.cmsUrl && c.internalSecret) {
        try {
            const res = await fetcher(`${c.cmsUrl}/api/v1/internal/integrations/${encodeURIComponent(c.slug)}?category=payment&provider=razorpay`, { headers: { 'x-internal-secret': c.internalSecret, 'x-internal-service': 'brand-connector-service' }, signal: AbortSignal.timeout(5000) });
            if (res.ok) {
                const e = ((await res.json().catch(() => ({}))).data || []).find((x) => String(x.provider).toLowerCase() === 'razorpay' && x.enabled && x.status === 'configured');
                if (e && e.secrets && e.secrets.keyId && e.secrets.keySecret) return { keyId: e.secrets.keyId, keySecret: e.secrets.keySecret, webhookSecret: e.secrets.webhookSecret || c.webhookSecret, source: 'vault' };
            }
        } catch { /* vault down: use settings */ }
    }
    return { keyId: c.keyId, keySecret: c.keySecret, webhookSecret: c.webhookSecret, source: c.keyId && c.keySecret ? 'settings' : 'none' };
};
const keys = async (fetcher = fetch) => { const { source, ...k } = await keysWithSource(fetcher); return k; };
/** Where the payment keys come from right now: 'vault', 'settings' or 'none'. Never the keys themselves. */
const keySource = async (fetcher = fetch) => (await keysWithSource(fetcher)).source;

/** Keys are present (the vault or settings). Says nothing about whether any plan is for sale. */
const configured = async () => { const k = await keys(); return Boolean(k.keyId && k.keySecret); };
/** Payments are on when keys exist and at least one plan can be bought: a price synced to Razorpay, or the older fixed plan ids. */
const enabled = async () => {
    if (!(await configured())) return false;
    const c = cfg();
    if (c.planIds.creator && c.planIds.agency) return true;
    return (await require('../models').MediaResearchPlanPrice.count({ where: { active: true, provider_plan_id: { [require('sequelize').Op.ne]: null } } })) > 0;
};

const call = async (method, path, body) => {
    const k = await keys();
    if (!k.keyId || !k.keySecret) throw new AppError('UNAVAILABLE', 'Payments are not switched on yet', 503);
    const res = await fetch(`${cfg().apiBase}${path}`, {
        method, headers: { Authorization: `Basic ${Buffer.from(`${k.keyId}:${k.keySecret}`).toString('base64')}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15_000),
    }).catch(() => { throw new AppError('BAD_GATEWAY', 'Could not reach the payment service. Please try again.', 502); });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new AppError('BAD_GATEWAY', json?.error?.description || `The payment service refused the request (${res.status}).`, 502);
    return json;
};

/** Subscription on a provider plan. An offer id applies a discount code; notes carry who it is for, but the webhook trusts our own row first. */
const createSubscription = ({ providerPlanId, userId, planKey, interval = 'month', offerId = null }) => {
    if (!providerPlanId) throw new AppError('UNAVAILABLE', 'That plan is not available yet', 503);
    return call('POST', '/subscriptions', {
        plan_id: providerPlanId, total_count: interval === 'year' ? 10 : 120, customer_notify: 1,
        ...(offerId ? { offer_id: offerId } : {}), notes: { user_id: String(userId), plan: planKey, interval, site: 'research' },
    });
};
/** Razorpay plans cannot be edited, so each (plan, interval, currency, amount) is its own provider plan. */
const createProviderPlan = ({ name, interval, currency, amountMinor }) => call('POST', '/plans', {
    period: interval === 'year' ? 'yearly' : 'monthly', interval: 1, item: { name: String(name).slice(0, 100), amount: amountMinor, currency, description: 'Baalvion research plan' },
});
/** Move a live subscription to another provider plan: now (upgrade) or at the end of the paid period (downgrade). */
const changePlan = (subscriptionId, providerPlanId, when) => call('PATCH', `/subscriptions/${encodeURIComponent(subscriptionId)}`, { plan_id: providerPlanId, schedule_change_at: when === 'now' ? 'now' : 'cycle_end', customer_notify: 1 });
/** The fixed plan ids older deployments were set up with (monthly, INR as set at Razorpay). */
const legacyPlanId = (planKey) => cfg().planIds[planKey] || '';
const cancelAtPeriodEnd = (subscriptionId) => call('POST', `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, { cancel_at_cycle_end: 1 });

const verifyWebhook = async (raw, signature) => {
    const k = await keys();
    if (!k.webhookSecret || !signature) return false;
    const a = Buffer.from(crypto.createHmac('sha256', k.webhookSecret).update(raw).digest('hex'));
    const b = Buffer.from(String(signature));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
};

module.exports = { enabled, configured, keySource, createSubscription, createProviderPlan, changePlan, legacyPlanId, cancelAtPeriodEnd, verifyWebhook, cfg };
