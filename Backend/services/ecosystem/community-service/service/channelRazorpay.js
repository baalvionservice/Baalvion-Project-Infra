'use strict';
// The Razorpay calls the marketplace needs. CHANNEL_PAYMENTS is the switch: unset or "off" means no
// payments; "test" accepts only test keys and "live" only live keys, so neither can be used by mistake.
const crypto = require('crypto');
const { AppError } = require('../utils/errors');

const API = 'https://api.razorpay.com/v1';

function config() {
    const mode = String(process.env.CHANNEL_PAYMENTS || 'off').toLowerCase();
    const keyId = process.env.CHANNEL_RAZORPAY_KEY_ID || '';
    const keySecret = process.env.CHANNEL_RAZORPAY_KEY_SECRET || '';
    const webhookSecret = process.env.CHANNEL_RAZORPAY_WEBHOOK_SECRET || '';
    const enabled = (mode === 'test' || mode === 'live') && keyId.startsWith(`rzp_${mode}_`) && !!keySecret && !!webhookSecret;
    return { enabled, mode, keyId, keySecret, webhookSecret };
}

function requireEnabled() {
    const c = config();
    if (!c.enabled) throw new AppError('PAYMENTS_OFF', 'Online payment is not available. Use Request to buy.', 503);
    return c;
}

async function call(method, path, body) {
    const { keyId, keySecret } = requireEnabled();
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
        console.error(JSON.stringify({ evt: 'channel.razorpay_error', path: path.split('/')[1], status: res.status, code: data.error && data.error.code }));
        throw new AppError('PAYMENT_PROVIDER_ERROR', 'The payment company refused the request.', 502);
    }
    return data;
}

const sign = (secret, value) => crypto.createHmac('sha256', secret).update(value).digest('hex');
const same = (a, b) => {
    const x = Buffer.from(String(a));
    const y = Buffer.from(String(b));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
};

module.exports = {
    config,
    requireEnabled,
    createOrder: ({ amount, sellerAccount, sellerAmount, receipt }) => call('POST', '/orders', {
        amount, currency: 'INR', receipt, payment_capture: 1,
        transfers: [{ account: sellerAccount, amount: sellerAmount, currency: 'INR', on_hold: 1 }],
    }),
    getPayment: (id) => call('GET', `/payments/${encodeURIComponent(id)}`),
    async releaseTransfer(paymentId) {
        const list = await call('GET', `/payments/${encodeURIComponent(paymentId)}/transfers`);
        const transfer = list.items && list.items[0];
        if (!transfer) throw new AppError('PAYMENT_PROVIDER_ERROR', 'No held transfer was found for this payment.', 502);
        return call('PATCH', `/transfers/${encodeURIComponent(transfer.id)}`, { on_hold: 0 });
    },
    // reverse_all takes the held seller share back together with the refund.
    refund: (paymentId, amount) => call('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, { amount, reverse_all: 1 }),
    checkoutSignatureValid: (orderId, paymentId, signature) => same(sign(requireEnabled().keySecret, `${orderId}|${paymentId}`), signature),
    webhookSignatureValid: (rawBody, signature) => same(sign(requireEnabled().webhookSecret, rawBody), signature),
};
