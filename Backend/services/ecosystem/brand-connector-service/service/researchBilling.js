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
const keys = async (fetcher = fetch) => {
    const c = cfg();
    if (c.cmsUrl && c.internalSecret) {
        try {
            const res = await fetcher(`${c.cmsUrl}/api/v1/internal/integrations/${encodeURIComponent(c.slug)}?category=payment&provider=razorpay`, { headers: { 'x-internal-secret': c.internalSecret, 'x-internal-service': 'brand-connector-service' }, signal: AbortSignal.timeout(5000) });
            if (res.ok) {
                const e = ((await res.json().catch(() => ({}))).data || []).find((x) => String(x.provider).toLowerCase() === 'razorpay' && x.enabled && x.status === 'configured');
                if (e && e.secrets && e.secrets.keyId && e.secrets.keySecret) return { keyId: e.secrets.keyId, keySecret: e.secrets.keySecret, webhookSecret: e.secrets.webhookSecret || c.webhookSecret };
            }
        } catch { /* vault down: use settings */ }
    }
    return { keyId: c.keyId, keySecret: c.keySecret, webhookSecret: c.webhookSecret };
};

const enabled = async () => { const k = await keys(); const c = cfg(); return Boolean(k.keyId && k.keySecret && c.planIds.creator && c.planIds.agency); };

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

const createSubscription = ({ planKey, userId }) => {
    const planId = cfg().planIds[planKey];
    if (!planId) throw new AppError('UNAVAILABLE', 'That plan is not available yet', 503);
    return call('POST', '/subscriptions', { plan_id: planId, total_count: 120, customer_notify: 1, notes: { user_id: String(userId), plan: planKey, site: 'research' } });
};
const cancelAtPeriodEnd = (subscriptionId) => call('POST', `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, { cancel_at_cycle_end: 1 });

const verifyWebhook = async (raw, signature) => {
    const k = await keys();
    if (!k.webhookSecret || !signature) return false;
    const a = Buffer.from(crypto.createHmac('sha256', k.webhookSecret).update(raw).digest('hex'));
    const b = Buffer.from(String(signature));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
};

module.exports = { enabled, createSubscription, cancelAtPeriodEnd, verifyWebhook, cfg };
