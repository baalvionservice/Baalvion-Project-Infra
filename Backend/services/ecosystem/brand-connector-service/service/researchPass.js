'use strict';
// One-time plan payments through PayU or Cashfree: a month or a year of a plan in rupees, paid once, never renewed by itself.
// The central payment service (payment-service) holds the gateway adapters, reads the keys from the vault (admin.baalvion.com, site
// "research") and verifies the gateways' signed webhooks. This service only asks it to start a charge and what became of it.
// Nothing here logs a key, a name, an email address or a phone number.
const { AppError } = require('../utils/errors');

const PROVIDERS = ['payu', 'cashfree'];

const cfg = (env = process.env) => ({
    serviceUrl: (env.RESEARCH_PAYMENT_SERVICE_URL || '').replace(/\/+$/, ''),
    secret: env.INTERNAL_SERVICE_SECRET || '',
    slug: env.PAYMENT_SITE_SLUG || 'research',
    // Which gateways are offered. Empty until their keys are in the vault in live mode.
    providers: String(env.RESEARCH_PASS_PROVIDERS || '').split(',').map((s) => s.trim().toLowerCase()).filter((s) => PROVIDERS.includes(s)),
    payuUrl: env.RESEARCH_PAYU_URL || 'https://secure.payu.in/_payment',
    siteUrl: (env.RESEARCH_SITE_URL || 'https://research.baalvion.com').replace(/\/+$/, ''),
    // The public address of the payment service, where Cashfree reports the result.
    publicUrl: (env.RESEARCH_PAYMENT_PUBLIC_URL || 'https://api.baalvion.com').replace(/\/+$/, ''),
});

const offered = (env) => { const c = cfg(env); return c.serviceUrl && c.secret ? c.providers : []; };

const off = () => new AppError('UNAVAILABLE', 'That way of paying is not switched on yet. You have not been charged.', 503);
const down = () => new AppError('BAD_GATEWAY', 'Could not reach the payment service. Please try again.', 502);

const call = async (path, { method = 'GET', headers = {}, body, fetcher = fetch } = {}) => {
    const c = cfg();
    let res;
    try {
        res = await fetcher(`${c.serviceUrl}/v1/gateway/payments${path}?site=${encodeURIComponent(c.slug)}`, {
            method, redirect: 'error', signal: AbortSignal.timeout(20_000),
            headers: { 'x-internal-secret': c.secret, 'x-internal-service': 'brand-connector-service', ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
            ...(body ? { body: JSON.stringify(body) } : {}),
        });
    } catch { throw down(); }
    const json = await res.json().catch(() => null);
    if (!res.ok || !json) {
        console.error(`[research] payment service refused a ${method}: ${res.status}`);
        throw res.status === 422 ? off() : down();
    }
    return json.data && json.id === undefined ? json.data : json;
};

/**
 * Starts a charge and says how the browser continues to the gateway.
 * A gateway whose keys are not in live mode only pretends to charge, so that is refused: nobody is sent to a payment that cannot happen.
 */
const start = async ({ provider, orderRef, amountMinor, currency, customer, fetcher }) => {
    if (!offered().includes(provider)) throw off();
    const c = cfg();
    const back = `${c.siteUrl}/pay/return?order=${orderRef.split('-').pop()}`;
    const charge = await call('', {
        method: 'POST', fetcher, headers: { 'idempotency-key': orderRef },
        body: {
            provider, amount: amountMinor, currency, method: 'UPI', orderRef,
            customer: { firstname: customer.name, email: customer.email, contact: customer.phone, phone: customer.phone, customer_id: customer.id },
            metadata: provider === 'cashfree' ? { returnUrl: back, notifyUrl: `${c.publicUrl}/v1/gateway/webhooks/cashfree?site=${c.slug}` } : {},
        },
    });
    const p = charge.clientParams || {};
    if (!charge.id || String(charge.providerRef || '').includes('_mock_')) {
        console.error(`[research] ${provider} keys are not in live mode in the vault, so no real payment can be taken`);
        throw off();
    }
    if (provider === 'payu') {
        if (!p.key || !p.txnid || !p.hash) throw down();
        return { id: String(charge.id), providerRef: charge.providerRef, next: { payu: { action: c.payuUrl, fields: { key: p.key, txnid: p.txnid, amount: p.amount, productinfo: p.productinfo, firstname: p.firstname, email: p.email, hash: p.hash, phone: customer.phone, surl: back, furl: back } } } };
    }
    if (!p.paymentSessionId) throw down();
    return { id: String(charge.id), providerRef: charge.providerRef, next: { cashfree: { session: p.paymentSessionId, mode: p.mode === 'sandbox' ? 'sandbox' : 'production' } } };
};

const read = (gatewayId, fetcher) => call(`/${encodeURIComponent(gatewayId)}`, { fetcher });

/** The end of a period that starts at `from`: the same day next month or next year, or the month's last day when there is no such day. */
const periodEnd = (from, interval) => {
    const d = new Date(from);
    const day = d.getUTCDate();
    d.setUTCDate(1);
    if (interval === 'year') d.setUTCFullYear(d.getUTCFullYear() + 1); else d.setUTCMonth(d.getUTCMonth() + 1);
    d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
    return d;
};

module.exports = { PROVIDERS, cfg, offered, start, read, periodEnd };
