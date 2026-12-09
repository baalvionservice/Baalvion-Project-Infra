'use strict';
/** Reports confirmed payments to the cross-site panel in admin. Off unless PAYMENT_SPINE=true. */
const SITE_ID = 'rankdesk';
const RAILS = { razorpay: 'razorpay', payu: 'payu', cashfree: 'cashfree', paypal: 'paypal' };

const isEnabled = () => process.env.PAYMENT_SPINE === 'true';

let built;
function spine() {
    if (!built) {
        const { createPaymentSpine } = require('@baalvion/payment-consistency');
        const { pool } = require('../db');
        // An unknown provider gets no rail, and the record is refused rather than filed wrongly.
        built = createPaymentSpine({ pool, siteId: SITE_ID, railFor: (p) => RAILS[p] });
    }
    return built;
}

async function report(order, email) {
    if (!isEnabled()) return;
    await spine().recordCapture({
        paymentId: String(order.id),
        provider: order.provider,
        transactionId: String(order.providerRef || order.id),
        amountMinor: String(order.chargeMinor),
        currency: order.chargeCurrency,
        tenantId: SITE_ID,
        orderRef: `rankdesk:${order.plan}:${order.workspaceId}`,
        customer: { email: email || null, emailVerified: Boolean(email), siteCustomerId: String(order.workspaceId) },
    });
}

function startRelay() {
    if (!isEnabled()) return null;
    const { createPaymentOutboxRelay } = require('@baalvion/payment-consistency');
    const Redis = require('ioredis');
    const redis = new Redis(process.env.REDIS_URL || 'redis://redis:6379', { lazyConnect: true, maxRetriesPerRequest: null });
    const { pool } = require('../db');
    const log = (level) => (o, m) => console[level](`[seo] payment relay: ${m}`);
    const relay = createPaymentOutboxRelay({ pool, redis, logger: { error: log('error'), warn: log('warn'), info: log('log'), debug: () => {} } });
    relay.start();
    return relay;
}

module.exports = { SITE_ID, isEnabled, report, startRelay };
