'use strict';
// Selling credit packs in US dollars through PayPal. Subscriptions remain rupee-only (Razorpay).
const db = require('../db/pool');
const config = require('../config/appConfig');
const paypal = require('./paypal');
const billing = require('./service');
const audit = require('../service/audit');
const { badRequest, notFound, conflict, unavailable } = require('../utils/errors');

const CURRENCY = 'USD';
const back = (query) => `${config.siteUrl.replace(/\/$/, '')}/dashboard/billing?${query}`;

async function start(actor, packCode) {
    if (!paypal.isConfigured()) throw unavailable('International payments are not switched on yet.', 'PAYMENTS_NOT_CONFIGURED');
    const { rows: [pack] } = await db.query('SELECT * FROM credit_packs WHERE code = $1 AND active AND usd_price_minor IS NOT NULL', [packCode]);
    if (!pack) throw notFound('That credit pack is not sold in US dollars.');
    const { rows: [payment] } = await db.query(
        `INSERT INTO payments (user_id, provider, purpose, reference, amount_minor, currency, status, quoted_credits, quoted_valid_days)
         VALUES ($1, 'paypal', 'credit_pack', $2, $3, $4, 'created', $5, $6) RETURNING id`,
        [actor.userId, pack.code, pack.usd_price_minor, CURRENCY, pack.credits, pack.valid_days],
    );
    const order = await paypal.createOrder({
        paymentId: payment.id, amountMinor: pack.usd_price_minor, currency: CURRENCY, description: `Baalvion AI ${pack.name}`,
        returnUrl: back('paypal=return'), cancelUrl: back('paypal=cancel'),
    });
    await db.query('UPDATE payments SET provider_order_id = $2, updated_at = now() WHERE id = $1', [payment.id, order.id]);
    return { paymentId: payment.id, approvalUrl: order.approvalUrl };
}

// Grants only when the captured money matches what was quoted for this very payment.
async function settle(orderId, captured) {
    const { rows: [p] } = await db.query("SELECT id FROM payments WHERE provider = 'paypal' AND provider_order_id = $1", [orderId]);
    if (!p) throw notFound('Unknown order.');
    if (captured.customId && captured.customId !== p.id) {
        await audit.log(db, { action: 'payment.reference_mismatch', targetType: 'payment', targetId: p.id, details: { orderId, got: captured.customId } });
        throw conflict('The payment does not belong to this order.', 'AMOUNT_MISMATCH');
    }
    return billing.fulfilPackPayment(orderId, captured, 'paypal');
}

// Called when the buyer comes back from PayPal.
async function confirm(actor, orderId) {
    const { rows: [p] } = await db.query("SELECT user_id, status, credits_granted FROM payments WHERE provider = 'paypal' AND provider_order_id = $1", [orderId]);
    if (!p || p.user_id !== actor.userId) throw notFound('Unknown order.');
    if (p.status === 'captured') return { status: 'captured', creditsGranted: p.credits_granted };
    const result = await paypal.capture(orderId);
    if (result.status === 'not_approved') throw badRequest('The payment was not approved at PayPal.');
    if (result.status !== 'captured') throw conflict('PayPal has not completed this payment yet. Credits arrive as soon as it does.', 'PAYMENT_NOT_CAPTURED');
    const r = await settle(orderId, result);
    return { status: r.payment.status, creditsGranted: r.payment.credits_granted };
}

async function handleWebhook(event) {
    const { rowCount } = await db.query("INSERT INTO webhook_events (provider, event_id, event_type) VALUES ('paypal', $1, $2) ON CONFLICT DO NOTHING", [event.id, event.event_type]);
    if (!rowCount) {
        const { rows: [seen] } = await db.query("SELECT processed_at FROM webhook_events WHERE provider = 'paypal' AND event_id = $1", [event.id]);
        if (seen?.processed_at) return;
    }
    const r = event.resource || {};
    if (event.event_type === 'CHECKOUT.ORDER.APPROVED') {
        const { rows: [p] } = await db.query("SELECT 1 FROM payments WHERE provider = 'paypal' AND provider_order_id = $1 AND status = 'created'", [r.id]);
        if (p) {
            const result = await paypal.capture(r.id);
            if (result.status === 'captured') await settle(r.id, result);
        }
    } else if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
        const orderId = r.supplementary_data?.related_ids?.order_id;
        if (orderId) {
            // Read back from PayPal rather than trusting the figures in the message.
            const order = await paypal.getOrder(orderId);
            const result = paypal.captureOf(order);
            if (result.status === 'captured') await settle(orderId, result).catch((err) => { if (err.code !== 'NOT_FOUND') throw err; });
        }
    } else if (event.event_type === 'PAYMENT.CAPTURE.REFUNDED' || event.event_type === 'PAYMENT.CAPTURE.REVERSED') {
        const captureId = event.event_type === 'PAYMENT.CAPTURE.REVERSED' ? r.id : (r.links || []).find((l) => l.rel === 'up')?.href?.split('/').pop();
        if (captureId && r.amount?.value) await billing.applyRefund(captureId, paypal.toMinor(r.amount.value), `paypal:${r.id}`, null, 'paypal');
    }
    await db.query("UPDATE webhook_events SET processed_at = now(), error = NULL WHERE provider = 'paypal' AND event_id = $1", [event.id]);
}

// For buyers who approved and closed the tab.
async function reconcile({ limit = 20 } = {}) {
    const done = { fulfilled: 0, errors: 0 };
    if (!paypal.isConfigured()) return done;
    const { rows } = await db.query(
        `SELECT id, provider_order_id AS order_id FROM payments WHERE provider = 'paypal' AND status = 'created' AND provider_order_id IS NOT NULL
           AND created_at > now() - interval '3 days' AND created_at < now() - interval '2 minutes' AND (updated_at <= created_at OR updated_at < now() - interval '30 minutes')
         ORDER BY updated_at LIMIT $1`,
        [limit],
    );
    for (const p of rows) {
        try {
            await db.query('UPDATE payments SET updated_at = now() WHERE id = $1', [p.id]);
            let result = paypal.captureOf(await paypal.getOrder(p.order_id));
            if (result.status === 'approved') result = await paypal.capture(p.order_id);
            if (result.status === 'captured' && !(await settle(p.order_id, result)).alreadyFulfilled) done.fulfilled += 1;
        } catch (err) {
            done.errors += 1;
            console.error('[ai] paypal catch-up failed', p.order_id, err.message);
        }
    }
    return done;
}

module.exports = { start, confirm, handleWebhook, reconcile, CURRENCY };
