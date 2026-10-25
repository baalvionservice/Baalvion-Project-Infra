'use strict';
// PayPal self-serve billing for baalvion-intelligence (signal). Plans are priced in USD, which PayPal
// settles natively. Same plan table, launch offer and CMS-vault-first credential resolution as the
// Razorpay / PayU / Cashfree paths. Orders carry their fulfilment key in custom_id
// (orgId|planSlug|discounted|amountMinor), which PayPal returns untouched on the capture.
const redis = require('../config/redis');
const logger = require('../utils/logger');
const { AppError } = require('../utils/errors');
const cmsVault = require('../service/cmsVault');
const { createClient, buildCreds } = require('../service/paypalClient');
const { PLANS, launchOfferRemaining, claimLaunchOfferSlot, upgradeOrgKeys } = require('./razorpayBillingService');

async function resolveCreds() {
    const vault = await cmsVault.getPaymentCreds('paypal').catch(() => null);
    if (vault && vault.secrets.clientId && vault.secrets.clientSecret) {
        return buildCreds({
            clientId: vault.secrets.clientId, clientSecret: vault.secrets.clientSecret,
            webhookId: vault.secrets.webhookId || vault.config.webhookId, baseUrl: vault.config.baseUrl, mode: vault.mode, fromVault: true,
        });
    }
    return buildCreds({
        clientId: process.env.SIGNAL_PAYPAL_CLIENT_ID || process.env.PAYPAL_CLIENT_ID,
        clientSecret: process.env.SIGNAL_PAYPAL_CLIENT_SECRET || process.env.PAYPAL_CLIENT_SECRET,
        webhookId: process.env.SIGNAL_PAYPAL_WEBHOOK_ID || process.env.PAYPAL_WEBHOOK_ID,
        baseUrl: process.env.SIGNAL_PAYPAL_BASE_URL || process.env.PAYPAL_BASE_URL,
    });
}

const paypal = createClient(resolveCreds);
const returnUrl = () => process.env.PAYPAL_RETURN_URL || 'https://developer-api.baalvion.com/v1/billing/paypal-return';
const redirectUrl = () => process.env.PAYPAL_REDIRECT_URL || 'https://signal.baalvion.com/dashboard/billing';

async function createPaypalCheckoutOrder({ orgId, planSlug }) {
    const plan = PLANS[planSlug];
    if (!plan) throw new AppError('PLAN_NOT_FOUND', `Unknown plan "${planSlug}"`, 404);
    try { await resolveCreds(); } catch { throw new AppError('BILLING_NOT_CONFIGURED', 'Billing is not configured yet', 503); }

    const offerAvailable = (await launchOfferRemaining()) > 0;
    const amountMinor = offerAvailable ? Math.round(plan.amount * 0.5) : plan.amount;
    let order;
    try {
        order = await paypal.createOrder({
            orderId: `${orgId}|${planSlug}|${offerAvailable ? 1 : 0}|${amountMinor}`,
            amount: (amountMinor / 100).toFixed(2), currencyCode: 'USD',
            returnUrl: returnUrl(), cancelUrl: `${returnUrl()}/cancel`, brandName: 'Baalvion Intelligence',
        });
    } catch (e) {
        logger.warn({ msg: e.message }, '[paypal-billing] order creation failed');
        throw new AppError('PAYMENT_UPSTREAM', 'PayPal order creation failed', 502);
    }
    return {
        provider: 'paypal', orderId: order.paypalOrderId, approvalUrl: order.approvalUrl, mode: order.mode,
        amount: amountMinor, currency: 'USD', planSlug, discounted: offerAvailable,
    };
}

// Apply a verified capture exactly once: PayPal can deliver the same capture via the buyer's return
// AND the webhook, and the launch-offer slot is not idempotent, so a Redis NX key gates fulfilment.
async function fulfilCapture(cap) {
    const [orgId, planSlug, discounted, amountMinor] = String(cap.customId || '').split('|');
    if (!orgId || !planSlug || !PLANS[planSlug]) {
        logger.warn({ captureId: cap.captureId }, '[paypal-billing] capture missing a valid fulfilment key');
        return { handled: false };
    }
    // The amount we quoted is in custom_id (set server-side, returned untouched by PayPal); the capture
    // must equal it exactly in USD or nothing is granted.
    const expected = Number(amountMinor);
    const seen = Math.round(Number(cap.value) * 100);
    if (cap.currency !== 'USD' || !Number.isInteger(expected) || seen !== expected) {
        logger.error({ captureId: cap.captureId, seen, expected, currency: cap.currency }, '[paypal-billing] amount mismatch — not fulfilling');
        return { handled: false };
    }
    const c = redis.getClient();
    if (c) {
        const first = await c.set(`billing:paypal:fulfilled:${cap.captureId}`, '1', 'EX', 60 * 60 * 24 * 90, 'NX');
        if (first !== 'OK') return { handled: true, replay: true };
    }
    await upgradeOrgKeys(orgId, planSlug);
    if (discounted === '1') await claimLaunchOfferSlot();
    await require('./paymentSpine').reportPlanPayment(
        { id: cap.captureId, amount: seen, currency: 'USD', notes: { orgId, planSlug } },
        { orgId, planSlug, provider: 'paypal' },
    ).catch((err) => logger.warn({ msg: err.message }, '[paypal-billing] spine report failed'));
    return { handled: true };
}

// The buyer is back from PayPal (?token=<order id>). Capture server-side, then fulfil.
async function handlePaypalReturn(token) {
    if (!token || !/^[A-Za-z0-9_-]{5,64}$/.test(token)) return { ok: false };
    let cap;
    try { cap = await paypal.captureOrder(token); } catch { return { ok: false }; }
    if (cap.status === 'not_approved' || cap.status === 'pending') return { ok: false, pending: true };
    if (cap.status !== 'captured') return { ok: false };
    const out = await fulfilCapture(cap);
    return { ok: out.handled === true };
}

// Signature-verified webhook (async backstop for a buyer who never returns).
async function handlePaypalWebhook({ headers, event }) {
    if (!(await paypal.verifyWebhook({ headers, event }))) throw new AppError('UNAUTHORIZED', 'Invalid PayPal signature', 401);
    if (event.event_type !== 'PAYMENT.CAPTURE.COMPLETED') return { handled: false };
    const r = event.resource || {};
    return fulfilCapture({
        status: 'captured', captureId: r.id, value: r.amount && r.amount.value,
        currency: r.amount && r.amount.currency_code, customId: r.custom_id,
    });
}

module.exports = { createPaypalCheckoutOrder, handlePaypalReturn, handlePaypalWebhook, paypal };
