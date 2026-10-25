'use strict';
/**
 * Consumer gateway checkout for GTI orders (Razorpay / Stripe / PayU / bank). A direct,
 * shopper-facing settlement rail alongside the escrow/internal saga. Every DB op runs inside a
 * tenant-GUC transaction, so RLS scopes the order + payment to the authenticated buyer's tenant.
 * Capture is provider-authoritative (Razorpay HMAC / Stripe session / PayU reverse-hash) — a client
 * can never self-mark an order paid.
 */
const { z } = require('zod');
const db = require('../models');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');
const { auditPayment } = require('../utils/audit');
const { getProvider, payuVerifyReturn, payuParseReturn, listConfiguredGateways } = require('../integrations/payment/consumerProvider');
const { runWithTenant } = require('@baalvion/tenancy');
const { Money } = require('@baalvion/money');
const paypal = require('../integrations/payment/paypal');

const tenantOf = (req) => (req.auth && (req.auth.tenantId || req.auth.orgId)) || null;
const STOREFRONT = (process.env.STOREFRONT_URL || 'http://localhost:9003').replace(/\/+$/, '');
const GATEWAYS = ['razorpay', 'stripe', 'payu', 'cashfree', 'paypal', 'bank'];

const intentSchema = z.object({ gateway: z.enum(GATEWAYS) });
const captureSchema = z.object({
    intentId: z.string().min(1).max(200),
    gateway: z.enum(GATEWAYS).optional(),
    verification: z.object({
        razorpay_payment_id: z.string().min(1).max(200),
        razorpay_order_id: z.string().min(1).max(200),
        razorpay_signature: z.string().min(1).max(512),
    }).optional(),
});

// POST /orders/:id/payment-intent — create a gateway payment intent for THIS order.
async function createPaymentIntent(req, res, next) {
    try {
        const body = intentSchema.parse(req.body || {});
        const tenantId = tenantOf(req);
        const result = await db.sequelize.transaction(async (t) => {
            // Tenant-scoped lookup (defence-in-depth atop RLS) — never resolve another tenant's order.
            const order = await db.Order.findOne({ where: { id: req.params.id, tenant_id: tenantId }, transaction: t });
            if (!order) throw new AppError('NOT_FOUND', 'Order not found', 404);
            if (order.payment_status === 'confirmed') throw new AppError('CONFLICT', 'Order is already paid', 409);
            const provider = getProvider(body.gateway);
            let intent;
            try {
                intent = await provider.createPaymentIntent({
                    orderId: order.id,
                    amount: Number(order.total_value),
                    currencyCode: order.currency,
                    country: order.destination_country,
                });
            } catch (e) {
                // declined / unconfigured gateway / provider down — a payment error, not a server fault.
                throw new AppError('PAYMENT_ERROR', 'Could not initialise payment with the provider', 402);
            }
            // Idempotent insert WITHOUT findOrCreate: the service's patched sequelize.transaction only
            // supports the managed (callback) form, and findOrCreate's internal savepoint uses the
            // unmanaged form — which would crash. A fresh intent_id is unique per call anyway.
            const existing = await db.OrderPayment.findOne({ where: { order_id: order.id, intent_id: intent.intentId }, transaction: t });
            if (!existing) {
                await db.OrderPayment.create({
                    order_id: order.id, tenant_id: tenantId, gateway: body.gateway, provider: provider.name,
                    intent_id: intent.intentId, amount: order.total_value, currency: order.currency,
                    status: 'pending', metadata: { gateway: body.gateway },
                }, { transaction: t });
            }
            return {
                intentId: intent.intentId,
                status: intent.status,
                ...(intent.keyId ? { keyId: intent.keyId, amount: intent.amount, currency: intent.currency } : {}),
                ...(intent.instructions ? { instructions: intent.instructions } : {}),
                ...(intent.redirectUrl ? { redirectUrl: intent.redirectUrl } : {}),
                ...(intent.clientSecret ? { clientSecret: intent.clientSecret } : {}),
                ...(intent.publishableKey ? { publishableKey: intent.publishableKey } : {}),
                ...(intent.formPost ? { formPost: intent.formPost } : {}),
                ...(intent.sessionId ? { sessionId: intent.sessionId, mode: intent.mode, amount: intent.amount, currency: intent.currency } : {}),
            };
        });
        auditPayment(req, 'order.payment_intent', { orderId: req.params.id, gateway: body.gateway, intentId: result.intentId });
        return sendSuccess(req, res, result, 201);
    } catch (err) { return next(err); }
}

// POST /orders/:id/payment-capture — provider-authoritative capture (Razorpay/Stripe; bank stays pending).
async function capturePayment(req, res, next) {
    try {
        const body = captureSchema.parse(req.body || {});
        const tenantId = tenantOf(req);
        const out = await db.sequelize.transaction(async (t) => {
            const order = await db.Order.findOne({ where: { id: req.params.id, tenant_id: tenantId }, transaction: t, lock: t.LOCK.UPDATE });
            if (!order) throw new AppError('NOT_FOUND', 'Order not found', 404);
            const payment = await db.OrderPayment.findOne({ where: { order_id: order.id, intent_id: body.intentId }, transaction: t });
            if (!payment) throw new AppError('CONFLICT', 'No matching payment intent for this order', 409);
            if (order.payment_status === 'confirmed') return { order, replay: true };
            const gateway = body.gateway || payment.gateway;
            const result = await getProvider(gateway).confirmPayment({ intentId: body.intentId, orderId: order.id, verification: body.verification });
            if (result.status === 'pending') {
                // bank transfer / manual settlement — order stays awaiting funds, NOT failed.
                return { order, pending: true, reason: result.reason };
            }
            if (result.status === 'captured') {
                await payment.update({ status: 'captured', paid_at: new Date(), metadata: { ...(payment.metadata || {}), transactionId: result.transactionId } }, { transaction: t });
                order.payment_status = 'confirmed';
                if (order.status === 'placed' || order.status === 'draft') order.status = 'payment_confirmed';
                await order.save({ transaction: t });
                return { order, captured: true };
            }
            await payment.update({ status: 'failed', metadata: { ...(payment.metadata || {}), reason: result.reason } }, { transaction: t });
            order.payment_status = 'failed';
            await order.save({ transaction: t });
            return { order, failed: true, reason: result.reason };
        });
        if (out.failed) {
            auditPayment(req, 'order.payment_failed', { orderId: req.params.id, intentId: body.intentId, reason: out.reason });
            throw new AppError('PAYMENT_FAILED', `Payment failed: ${out.reason || 'declined'}`, 402);
        }
        auditPayment(req, out.pending ? 'order.payment_pending' : 'order.payment_captured', { orderId: req.params.id, intentId: body.intentId });
        return sendSuccess(req, res, out.order.toJSON());
    } catch (err) { return next(err); }
}

// POST /v1/webhooks/payu — PayU form-POST return. PayU posts the result (form-encoded) here after
// its hosted page. We verify the SHA-512 REVERSE hash (the provider's auth — NOT user auth), settle
// the order CROSS-TENANT under bypass (the same trusted-writer pattern as the razorpay webhook), then
// 303-redirect the browser back to the order. Idempotent + order-row locked.
async function payuReturn(req, res) {
    const body = req.body || {};
    const bounce = (flag, orderId) => res.redirect(303, orderId ? `${STOREFRONT}/orders/${orderId}?payu=${flag}` : `${STOREFRONT}/orders?payu=${flag}`);
    if (!(await payuVerifyReturn(body))) return bounce('failed');
    const parsed = payuParseReturn(body);
    if (!parsed.txnid) return bounce('failed');
    try {
        const out = await runWithTenant({ tenantId: null, bypass: true }, () =>
            db.sequelize.transaction(async (t) => {
                const payment = await db.OrderPayment.findOne({ where: { intent_id: parsed.txnid }, transaction: t });
                if (!payment) return { ok: false };
                const order = await db.Order.findByPk(payment.order_id, { transaction: t, lock: t.LOCK.UPDATE });
                if (!order) return { ok: false };
                if (order.payment_status === 'confirmed') return { ok: true, orderId: order.id, settled: 'paid' };
                // Defence-in-depth atop the reverse-hash: settled amount MUST match the order total.
                if (Math.abs(parseFloat(parsed.amount) - Number(order.total_value)) > 0.01) {
                    return { ok: true, orderId: order.id, settled: 'failed' };
                }
                if (parsed.status === 'captured') {
                    await payment.update({ status: 'captured', paid_at: new Date(), metadata: { ...(payment.metadata || {}), transactionId: parsed.mihpayid, capturedVia: 'payu_return' } }, { transaction: t });
                    order.payment_status = 'confirmed';
                    if (order.status === 'placed' || order.status === 'draft') order.status = 'payment_confirmed';
                    await order.save({ transaction: t });
                    return { ok: true, orderId: order.id, settled: 'paid' };
                }
                await payment.update({ status: 'failed', metadata: { ...(payment.metadata || {}), reason: `payu_${String(body.status || 'failed')}` } }, { transaction: t });
                order.payment_status = 'failed';
                await order.save({ transaction: t });
                return { ok: true, orderId: order.id, settled: 'failed' };
            }));
        if (!out.ok) return bounce('failed');
        return bounce(out.settled === 'paid' ? 'success' : 'failed', out.orderId);
    } catch (e) {
        return bounce('failed');
    }
}

// GET /v1/webhooks/paypal/return?token=<paypal order id> — the buyer is back from PayPal. The token is
// only a lookup key: we capture server-side, require PayPal's captured amount + currency to equal the
// order total, settle CROSS-TENANT under bypass (trusted writer, as for PayU), then 303 to the order.
async function paypalReturn(req, res) {
    const bounce = (flag, orderId) => res.redirect(303, orderId ? `${STOREFRONT}/orders/${orderId}?paypal=${flag}` : `${STOREFRONT}/orders?paypal=${flag}`);
    const token = String((req.query && req.query.token) || '');
    if (!token) return bounce('failed');
    try {
        const found = await runWithTenant({ tenantId: null, bypass: true }, async () => {
            const payment = await db.OrderPayment.findOne({ where: { intent_id: token, provider: 'paypal' } });
            return payment ? { orderId: payment.order_id } : null;
        });
        if (!found) return bounce('failed');
        let cap;
        try { cap = await paypal.captureOrder(token); } catch { return bounce('pending', found.orderId); }
        if (cap.status === 'not_approved' || cap.status === 'pending') return bounce('pending', found.orderId);
        const out = await runWithTenant({ tenantId: null, bypass: true }, () =>
            db.sequelize.transaction(async (t) => {
                const payment = await db.OrderPayment.findOne({ where: { order_id: found.orderId, intent_id: token }, transaction: t });
                const order = await db.Order.findByPk(found.orderId, { transaction: t, lock: t.LOCK.UPDATE });
                if (!payment || !order) return { settled: 'failed' };
                if (order.payment_status === 'confirmed') return { settled: 'paid', orderId: order.id };
                if (cap.status === 'failed') {
                    await payment.update({ status: 'failed', metadata: { ...(payment.metadata || {}), reason: 'paypal_capture_failed' } }, { transaction: t });
                    order.payment_status = 'failed';
                    await order.save({ transaction: t });
                    return { settled: 'failed', orderId: order.id };
                }
                let match = false;
                try { match = Money.fromDecimal(cap.value, cap.currency).equals(Money.fromDatabaseValue(order.total_value, order.currency)); } catch { match = false; }
                if (!match) {
                    console.error(JSON.stringify({ evt: 'paypal_return_amount_mismatch', orderId: order.id, seen: `${cap.value} ${cap.currency}`, expected: `${order.total_value} ${order.currency}` }));
                    return { settled: 'failed', orderId: order.id };
                }
                await payment.update({ status: 'captured', paid_at: new Date(), metadata: { ...(payment.metadata || {}), transactionId: cap.captureId, capturedVia: 'paypal_return' } }, { transaction: t });
                order.payment_status = 'confirmed';
                if (order.status === 'placed' || order.status === 'draft') order.status = 'payment_confirmed';
                await order.save({ transaction: t });
                return { settled: 'paid', orderId: order.id };
            }));
        return bounce(out.settled === 'paid' ? 'success' : 'failed', out.orderId || found.orderId);
    } catch (e) {
        return bounce('failed');
    }
}

// POST /v1/webhooks/paypal — async backstop (buyer never returned). Verified through PayPal's own
// verify-webhook-signature endpoint; only PAYMENT.CAPTURE.COMPLETED with a matching amount settles.
async function paypalWebhook(req, res, next) {
    try {
        const event = req.body || {};
        if (!(await paypal.verifyWebhook({ headers: req.headers, event }))) return res.status(400).json({ error: 'invalid webhook signature' });
        const resource = event.resource || {};
        const orderRef = resource.supplementary_data && resource.supplementary_data.related_ids && resource.supplementary_data.related_ids.order_id;
        if (event.event_type !== 'PAYMENT.CAPTURE.COMPLETED' || !orderRef || !resource.amount) return res.status(200).json({ received: true });
        await runWithTenant({ tenantId: null, bypass: true }, () =>
            db.sequelize.transaction(async (t) => {
                const payment = await db.OrderPayment.findOne({ where: { intent_id: orderRef, provider: 'paypal' }, transaction: t });
                if (!payment) return;
                const order = await db.Order.findByPk(payment.order_id, { transaction: t, lock: t.LOCK.UPDATE });
                if (!order || order.payment_status === 'confirmed') return;
                let match = false;
                try { match = Money.fromDecimal(resource.amount.value, resource.amount.currency_code).equals(Money.fromDatabaseValue(order.total_value, order.currency)); } catch { match = false; }
                if (!match) { console.error(JSON.stringify({ evt: 'paypal_webhook_amount_mismatch', orderId: order.id })); return; }
                await payment.update({ status: 'captured', paid_at: new Date(), metadata: { ...(payment.metadata || {}), transactionId: resource.id, capturedVia: 'paypal_webhook' } }, { transaction: t });
                order.payment_status = 'confirmed';
                if (order.status === 'placed' || order.status === 'draft') order.status = 'payment_confirmed';
                await order.save({ transaction: t });
            }));
        return res.status(200).json({ received: true });
    } catch (err) { return next(err); }
}

// GET /orders/payment-gateways — which consumer gateways are configured (chargeable) right now, plus
// the card-capable default. Drives the storefront so it only offers gateways that can actually charge.
async function listGateways(req, res, next) {
    try {
        const gateways = await listConfiguredGateways();
        // "Pay by card" default = the first configured card-capable gateway (everything except bank).
        const preferred = gateways.find((g) => g !== 'bank') || null;
        return sendSuccess(req, res, { gateways, preferred });
    } catch (err) { return next(err); }
}

module.exports = { createPaymentIntent, capturePayment, payuReturn, paypalReturn, paypalWebhook, listGateways };
