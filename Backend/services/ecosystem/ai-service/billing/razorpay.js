'use strict';
const crypto = require('node:crypto');
const config = require('../config/appConfig');
const vault = require('./vault');

// The keys in use. They start from the server's settings and are replaced by the central vault
// (admin.baalvion.com, Integrations & Keys) when it has an enabled Razorpay entry for this site.
const fromEnv = { ...config.razorpay };
const cfg = { ...fromEnv };
let source = 'env';

/** Reads the vault now. A vault that is down or has no entry leaves the current keys alone (settings are the fallback). */
async function refreshFromVault(fetcher) {
    if (!vault.configured()) return source;
    const v = await vault.paymentCreds('razorpay', fetcher ? { fetcher } : undefined);
    if (v && v.secrets.keyId && v.secrets.keySecret) {
        Object.assign(cfg, { keyId: v.secrets.keyId, keySecret: v.secrets.keySecret, webhookSecret: v.secrets.webhookSecret || fromEnv.webhookSecret });
        source = 'vault';
    } else if (v === null && source === 'vault') {
        // Unknown whether the vault is down or the entry was removed: keep the last good keys rather than stop payments.
    } else {
        Object.assign(cfg, fromEnv);
        source = 'env';
    }
    return source;
}

/** Loads the vault keys now and again every minute, so a rotation in the console takes effect without a redeploy. */
function startVaultRefresh(intervalMs = 60_000) {
    const first = refreshFromVault().catch(() => source);
    if (vault.configured()) setInterval(() => refreshFromVault().catch(() => {}), intervalMs).unref();
    return first;
}
const isConfigured = () => Boolean(cfg.keyId && cfg.keySecret);
const webhooksConfigured = () => Boolean(cfg.webhookSecret);

class RazorpayError extends Error {
    constructor(message, status, code) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

async function call(method, path, body) {
    if (!isConfigured()) throw new RazorpayError('Razorpay keys are not set', 0, 'NOT_CONFIGURED');
    const res = await fetch(`${cfg.apiBase}${path}`, {
        method,
        headers: {
            Authorization: `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64')}`,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15_000),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new RazorpayError(json?.error?.description || `Razorpay ${res.status}`, res.status, json?.error?.code);
    return json;
}

const safeEqualHex = (a, b) => {
    const x = Buffer.from(String(a || ''), 'utf8');
    const y = Buffer.from(String(b || ''), 'utf8');
    return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

module.exports = {
    refreshFromVault,
    startVaultRefresh,
    keySource: () => source,
    isConfigured,
    webhooksConfigured,
    keyId: () => cfg.keyId,
    RazorpayError,
    createOrder: ({ amountMinor, currency, receipt, notes }) => call('POST', '/orders', { amount: amountMinor, currency, receipt, notes }),
    fetchPayment: (id) => call('GET', `/payments/${encodeURIComponent(id)}`),
    capturePayment: (id, amountMinor, currency) => call('POST', `/payments/${encodeURIComponent(id)}/capture`, { amount: amountMinor, currency }),
    refundPayment: (id, amountMinor, notes) => call('POST', `/payments/${encodeURIComponent(id)}/refund`, { amount: amountMinor, notes }),
    createSubscription: ({ planId, totalCount, notes }) => call('POST', '/subscriptions', { plan_id: planId, total_count: totalCount, customer_notify: 1, notes }),
    fetchSubscription: (id) => call('GET', `/subscriptions/${encodeURIComponent(id)}`),
    fetchOrderPayments: async (orderId) => (await call('GET', `/orders/${encodeURIComponent(orderId)}/payments`)).items || [],
    fetchInvoices: async (subscriptionId) => (await call('GET', `/invoices?subscription_id=${encodeURIComponent(subscriptionId)}`)).items || [],
    createPlan: ({ period, name, amountMinor, currency, notes }) => call('POST', '/plans', { period, interval: 1, item: { name, amount: amountMinor, currency }, notes }),
    fetchPlan: (id) => call('GET', `/plans/${encodeURIComponent(id)}`),
    // Reads one record: proves the keys are accepted without changing anything.
    ping: () => call('GET', '/payments?count=1'),
    cancelSubscription: (id, atCycleEnd) => call('POST', `/subscriptions/${encodeURIComponent(id)}/cancel`, { cancel_at_cycle_end: atCycleEnd ? 1 : 0 }),
    verifyPaymentSignature: (orderId, paymentId, signature) => safeEqualHex(hmac(cfg.keySecret, `${orderId}|${paymentId}`), signature),
    verifySubscriptionSignature: (paymentId, subscriptionId, signature) => safeEqualHex(hmac(cfg.keySecret, `${paymentId}|${subscriptionId}`), signature),
    verifyWebhook: (rawBody, signature) => Boolean(cfg.webhookSecret) && safeEqualHex(hmac(cfg.webhookSecret, rawBody), signature),
};
