'use strict';
// Razorpay for event tickets. TICKET_PAYMENTS is the switch: unset or "off" means no online payment;
// "test" accepts only test keys and "live" only live keys, so neither can be used by mistake.
const crypto = require('crypto');
const { AppError } = require('../utils/errors');

const API = 'https://api.razorpay.com/v1';

function config() {
    const mode = String(process.env.TICKET_PAYMENTS || 'off').toLowerCase();
    const keyId = process.env.TICKET_RAZORPAY_KEY_ID || '';
    const keySecret = process.env.TICKET_RAZORPAY_KEY_SECRET || '';
    const webhookSecret = process.env.TICKET_RAZORPAY_WEBHOOK_SECRET || '';
    const enabled = (mode === 'test' || mode === 'live') && keyId.startsWith(`rzp_${mode}_`) && !!keySecret && !!webhookSecret;
    return { enabled, keyId, keySecret, webhookSecret };
}

async function call(method, path, body) {
    const { enabled, keyId, keySecret } = config();
    if (!enabled) throw new AppError('PAYMENTS_OFF', 'Online payment is not available.', 503);
    let res;
    let data;
    try {
        res = await fetch(`${API}${path}`, {
            method,
            headers: { authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`, 'content-type': 'application/json' },
            body: body && JSON.stringify(body),
            signal: AbortSignal.timeout(20000),
        });
        data = await res.json();
    } catch {
        throw new AppError('PAYMENT_PROVIDER_ERROR', 'The payment company could not be reached. Try again shortly.', 502);
    }
    if (!res.ok) {
        console.error(JSON.stringify({ evt: 'ticket.razorpay_error', status: res.status, code: data.error && data.error.code }));
        throw new AppError('PAYMENT_PROVIDER_ERROR', 'The payment company refused the request.', 502);
    }
    return data;
}

const matches = (secret, value, signature) => {
    const a = Buffer.from(crypto.createHmac('sha256', secret).update(value).digest('hex'));
    const b = Buffer.from(String(signature || ''));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
};

module.exports = {
    config,
    createOrder: ({ amount, receipt }) => call('POST', '/orders', { amount, currency: 'USD', receipt, payment_capture: 1 }),
    getPayment: (id) => call('GET', `/payments/${encodeURIComponent(id)}`),
    refund: (paymentId, amount) => call('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, { amount }),
    checkoutSignatureValid: (orderId, paymentId, signature) => config().enabled && matches(config().keySecret, `${orderId}|${paymentId}`, signature),
    webhookSignatureValid: (rawBody, signature) => config().enabled && matches(config().webhookSecret, rawBody, signature),
};
