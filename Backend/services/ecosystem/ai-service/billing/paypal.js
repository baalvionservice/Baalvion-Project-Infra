'use strict';
// PayPal Orders v2: create an order, the buyer approves on PayPal, we capture on the server. Only
// PayPal's own reply, or a webhook it confirms is genuine, counts as paid. Follows the client
// already used by order-service. Sandbox unless PAYPAL_MODE=live.
const config = require('../config/appConfig');

const cfg = () => config.paypal;
const isConfigured = () => Boolean(cfg().clientId && cfg().clientSecret);
const base = () => cfg().apiBase || (cfg().mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');

class PayPalError extends Error {
    constructor(message, status, issue) {
        super(message);
        this.status = status;
        this.issue = issue;
    }
}

let token = null;
async function accessToken() {
    if (token && token.key === `${base()}|${cfg().clientId}` && token.until > Date.now()) return token.value;
    const res = await fetch(`${base()}/v1/oauth2/token`, {
        method: 'POST',
        headers: { authorization: `Basic ${Buffer.from(`${cfg().clientId}:${cfg().clientSecret}`).toString('base64')}`, 'content-type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=client_credentials',
        signal: AbortSignal.timeout(20_000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.access_token) throw new PayPalError(`PayPal did not accept the keys (${res.status})`, res.status);
    token = { value: body.access_token, key: `${base()}|${cfg().clientId}`, until: Date.now() + (Number(body.expires_in) || 300) * 1000 - 60_000 };
    return token.value;
}

async function call(method, path, { body, requestId } = {}) {
    if (!isConfigured()) throw new PayPalError('PayPal keys are not set', 0, 'NOT_CONFIGURED');
    const res = await fetch(`${base()}${path}`, {
        method,
        headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json', prefer: 'return=representation', ...(requestId ? { 'paypal-request-id': requestId.slice(0, 108) } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new PayPalError(`PayPal request failed (${res.status})`, res.status, json?.details?.[0]?.issue || json?.name);
    return json;
}

const toValue = (minor) => (Number(minor) / 100).toFixed(2);
const toMinor = (value) => Math.round(Number(value) * 100);

// The first capture of an order, in the shape the wallet code expects.
function captureOf(order) {
    const unit = order?.purchase_units?.[0] || {};
    const c = unit.payments?.captures?.[0];
    if (!c) return { status: order?.status === 'APPROVED' ? 'approved' : 'pending' };
    return {
        status: c.status === 'COMPLETED' ? 'captured' : ['DECLINED', 'FAILED'].includes(c.status) ? 'failed' : 'pending',
        id: c.id, amount: toMinor(c.amount?.value), currency: c.amount?.currency_code, customId: c.custom_id || unit.custom_id || null,
    };
}

async function createOrder({ paymentId, amountMinor, currency, description, returnUrl, cancelUrl }) {
    const order = await call('POST', '/v2/checkout/orders', {
        requestId: `ai-order-${paymentId}`,
        body: {
            intent: 'CAPTURE',
            purchase_units: [{ reference_id: paymentId, custom_id: paymentId, description: description.slice(0, 127), amount: { currency_code: currency, value: toValue(amountMinor) } }],
            payment_source: { paypal: { experience_context: { user_action: 'PAY_NOW', shipping_preference: 'NO_SHIPPING', brand_name: 'Baalvion AI', return_url: returnUrl, cancel_url: cancelUrl } } },
        },
    });
    const approve = (order.links || []).find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href;
    if (!order.id || !approve) throw new PayPalError('PayPal gave no approval link', 502);
    return { id: order.id, approvalUrl: approve };
}

const getOrder = (id) => call('GET', `/v2/checkout/orders/${encodeURIComponent(id)}`);

async function capture(orderId) {
    try {
        return captureOf(await call('POST', `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, { body: {}, requestId: `ai-capture-${orderId}` }));
    } catch (err) {
        if (err.issue === 'ORDER_ALREADY_CAPTURED') return captureOf(await getOrder(orderId));
        if (err.issue === 'ORDER_NOT_APPROVED') return { status: 'not_approved' };
        throw err;
    }
}

const refund = ({ captureId, amountMinor, currency, requestId }) => call('POST', `/v2/payments/captures/${encodeURIComponent(captureId)}/refund`, {
    requestId, body: { amount: { currency_code: currency, value: toValue(amountMinor) } },
});

// PayPal signs with certificates, so it is asked to confirm each delivery. Fails closed.
async function verifyWebhook(headers, event) {
    if (!isConfigured() || !cfg().webhookId) return false;
    const names = ['paypal-auth-algo', 'paypal-cert-url', 'paypal-transmission-id', 'paypal-transmission-sig', 'paypal-transmission-time'];
    if (names.some((n) => !headers[n])) return false;
    try {
        const r = await call('POST', '/v1/notifications/verify-webhook-signature', {
            body: {
                auth_algo: headers['paypal-auth-algo'], cert_url: headers['paypal-cert-url'], transmission_id: headers['paypal-transmission-id'],
                transmission_sig: headers['paypal-transmission-sig'], transmission_time: headers['paypal-transmission-time'], webhook_id: cfg().webhookId, webhook_event: event,
            },
        });
        return r.verification_status === 'SUCCESS';
    } catch {
        return false;
    }
}

const ping = () => accessToken();

module.exports = { isConfigured, createOrder, getOrder, capture, captureOf, refund, verifyWebhook, ping, toMinor, toValue, PayPalError, mode: () => cfg().mode };
