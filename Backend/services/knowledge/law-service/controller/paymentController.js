'use strict';
const { Op } = require('sequelize');
const db = require('../models');
const { sendSuccess, sendPaginated } = require('../utils/response');
const { AppError } = require('../utils/errors');
const { ensureClient } = require('../utils/provision');
const razorpay = require('../service/razorpay');
const payu = require('../service/payu');
const cashfree = require('../service/cashfree');
const paypal = require('../service/paypal');
const { Money } = require('@baalvion/money');
const mailer = require('../service/mailer');
const ledger = require('../service/ledger');
const paymentSpine = require('../service/paymentSpine');

// Single "payment settled" side-effect hook (called from create/verify/webhook):
// confirm the booking, credit the lawyer's earnings ledger, email a receipt.
// All side-effects are best-effort and must never fail the payment itself.
const settleBooking = async (payment, context = {}) => {
    if (payment.status !== 'succeeded') return;
    if (payment.booking_id) {
        await db.Booking.update({ status: 'confirmed' }, { where: { id: payment.booking_id } });
    }
    // Credit lawyer earnings (net of platform fee). Idempotent per payment.
    await ledger.creditFromPayment(payment).catch(() => {});
    // Report onto the cross-estate payment spine. Best-effort like the rest of this hook — it
    // never throws, so a reporting problem cannot fail a payment that already succeeded.
    await paymentSpine.reportBookingPayment(payment, context);
    // Email receipt to the client.
    try {
        const client = await db.Client.findByPk(payment.client_id, { attributes: ['name', 'email'] });
        if (client && client.email) {
            mailer.sendTemplate('paymentReceipt', client.email, {
                name: client.name, amount: payment.amount, currency: payment.currency,
                reference: payment.provider_tx_id || `PAY-${payment.id}`,
                description: payment.booking_id ? `Booking #${payment.booking_id}` : 'Legal services',
            }).catch(() => {});
        }
    } catch (_) { /* receipt is best-effort */ }
};

const paypalReturnUrl = () => process.env.PAYPAL_RETURN_URL
    || (process.env.NODE_ENV === 'production' ? 'https://api.baalvion.com/api/v1/knowledge/law/v1/payments/paypal/return' : 'http://localhost:3012/api/v1/payments/paypal/return');
const lawSiteUrl = () => (process.env.LAW_SITE_URL || 'https://lawelitenetwork.com').replace(/\/+$/, '');

const listPayments = async (req, res, next) => {
    try {
        const { page = 1, status } = req.query;
        // Cap pagination limit to prevent large data dumps.
        const limit = Math.min(Number(req.query.limit) || 20, 100);
        const where = {};
        if (status) where.status = status;

        if (!req.user.isAdmin) {
            const client = await db.Client.findOne({ where: { user_id: String(req.user.id) } });
            const lawyer = await db.Lawyer.findOne({ where: { user_id: String(req.user.id) } });
            const conditions = [];
            if (client) conditions.push({ client_id: client.id });
            if (lawyer) conditions.push({ lawyer_id: lawyer.id });
            if (conditions.length === 0) return sendPaginated(req, res, { items: [], pagination: { total: 0, page: 1, limit, totalPages: 0 } });
            if (conditions.length === 1) Object.assign(where, conditions[0]);
            else where[Op.or] = conditions;
        }

        const offset = (Number(page) - 1) * limit;
        const { count, rows } = await db.Payment.findAndCountAll({
            where,
            include: [
                { model: db.Client, as: 'client', attributes: ['id', 'name', 'email'] },
                { model: db.Lawyer, as: 'lawyer', attributes: ['id', 'name', 'email'], required: false },
            ],
            order: [['created_at', 'DESC']],
            limit,
            offset,
        });
        return sendPaginated(req, res, {
            items: rows,
            pagination: { total: count, page: Number(page), limit, totalPages: Math.ceil(count / limit) },
        });
    } catch (err) { return next(err); }
};

// Step 1: create the payment + a gateway order/checkout to open. `provider` selects which PSP —
// razorpay (default), payu, or cashfree — each resolving its own keys from the CMS vault.
const createPayment = async (req, res, next) => {
    try {
        const { booking_id, lawyer_id, amount, currency = 'INR', provider: requestedProvider } = req.body;
        const client = await ensureClient(req);
        if (!client) return next(new AppError('UNAUTHORIZED', 'Authentication required', 401));

        let resolvedLawyer = lawyer_id ? Number(lawyer_id) : null;
        if (!resolvedLawyer && booking_id) {
            const bk = await db.Booking.findByPk(Number(booking_id), { attributes: ['lawyer_id'] });
            if (bk) resolvedLawyer = bk.lawyer_id;
        }

        const payment = await db.Payment.create({
            booking_id: booking_id ? Number(booking_id) : null,
            client_id: client.id,
            lawyer_id: resolvedLawyer,
            amount: Number(amount),
            currency,
            status: 'pending',
            provider: requestedProvider || 'card',
        });

        const gateway = ['payu', 'cashfree', 'paypal'].includes(requestedProvider) ? requestedProvider : 'razorpay';

        if (gateway === 'paypal') {
            // PayPal Orders v2 redirect flow: hand back PayPal's approval URL; the buyer returns to
            // /payments/paypal/return, which captures server-side and checks amount + currency.
            if (!(await paypal.isConfigured())) {
                await payment.update({ status: 'failed' });
                return next(new AppError('PAYMENT_GATEWAY_UNAVAILABLE', 'PayPal is not configured', 503));
            }
            let order;
            try {
                order = await paypal.createOrder({
                    orderId: `pay_${payment.id}`, amount: String(payment.amount), currencyCode: payment.currency,
                    returnUrl: paypalReturnUrl(), cancelUrl: `${paypalReturnUrl()}/cancel`, brandName: 'Law Elite Network',
                });
            } catch (e) {
                await payment.update({ status: 'failed' });
                // An unsupported currency (e.g. INR) is the caller's to fix; anything else is a gateway fault.
                if (/cannot settle currency/.test(String(e && e.message))) {
                    return next(new AppError('CURRENCY_NOT_SUPPORTED', `PayPal cannot be used for ${payment.currency} payments`, 400));
                }
                return next(new AppError('PAYMENT_GATEWAY_ERROR', 'Could not start the PayPal payment', 502));
            }
            await payment.update({ provider: 'paypal', provider_tx_id: order.paypalOrderId });
            return sendSuccess(req, res, { ...payment.toJSON(), gateway: 'paypal', paypal: { orderId: order.paypalOrderId, approvalUrl: order.approvalUrl, mode: order.mode } }, 201);
        }

        if (gateway === 'payu' && await payu.isConfigured()) {
            const order = await payu.createOrder({
                amount: payment.amount, currency: payment.currency, receipt: `pay_${payment.id}`,
                customerEmail: client.email, customerName: client.name,
            });
            await payment.update({ provider: 'payu', provider_tx_id: order.txnid });
            return sendSuccess(req, res, { ...payment.toJSON(), gateway: 'payu', payu: order }, 201);
        }

        if (gateway === 'cashfree' && await cashfree.isConfigured()) {
            const order = await cashfree.createOrder({
                amount: payment.amount, currency: payment.currency, receipt: `pay_${payment.id}`, customerEmail: client.email,
            });
            await payment.update({ provider: 'cashfree', provider_tx_id: order.orderId });
            return sendSuccess(req, res, { ...payment.toJSON(), gateway: 'cashfree', cashfree: order }, 201);
        }

        if (await razorpay.isConfigured()) {
            // Real gateway: open Razorpay Checkout on the client with this order (all payment
            // modes — cards, UPI, netbanking, wallets, bank transfer). Settled on verify/webhook.
            const order = await razorpay.createOrder({
                amount: payment.amount,
                currency: payment.currency,
                receipt: `pay_${payment.id}`,
                notes: { payment_id: String(payment.id), booking_id: String(booking_id || '') },
            });
            await payment.update({ provider: 'razorpay', provider_tx_id: order.id });
            return sendSuccess(req, res, {
                ...payment.toJSON(),
                gateway: 'razorpay',
                razorpay: { orderId: order.id, keyId: await razorpay.keyId(), amount: order.amount, currency: order.currency },
            }, 201);
        }

        // No gateway configured -> fail closed. Never fabricate a settlement; the payment row stays
        // recorded (as failed) for audit and the caller gets a clear "gateway unavailable" error.
        await payment.update({ status: 'failed' });
        return next(new AppError('PAYMENT_GATEWAY_UNAVAILABLE', 'Payment gateway is not configured', 503));
    } catch (err) { return next(err); }
};

// Step 2: verify the Razorpay Checkout callback signature and settle (or simulated settle).
const verifyPayment = async (req, res, next) => {
    try {
        const payment = await db.Payment.findByPk(req.params.id);
        if (!payment) return next(new AppError('NOT_FOUND', 'Payment not found', 404));
        if (!req.user.isAdmin) {
            const client = await db.Client.findOne({ where: { user_id: String(req.user.id) } });
            if (!client || payment.client_id !== client.id) return next(new AppError('FORBIDDEN', 'Not authorised', 403));
        }

        // razorpay_order_id is deliberately ignored: orderId is always the server's OWN record
        // (payment.provider_tx_id, stamped in createPayment) — never client-suppliable. Accepting
        // a client-chosen orderId would let an attacker replay a genuinely-valid signature from a
        // different (e.g. cheaper) transaction they legitimately paid, to mark THIS payment row
        // succeeded (a signature-replay/payment-confusion vulnerability, not merely theoretical:
        // the HMAC only proves paymentId belongs to orderId, not that THIS payment authorized it).
        const { razorpay_payment_id, razorpay_signature } = req.body || {};
        // When the gateway is configured, signature verification is mandatory — the branch is
        // chosen by the server-side gateway state, NOT by whether the client supplied a signature.
        // verifyPaymentSignature is the SOLE gate and validates every field (type + presence)
        // internally before the cryptographic comparison — called unconditionally here so no
        // user-controlled boolean ever decides whether that check runs.
        if (await razorpay.isConfigured()) {
            const ok = await razorpay.verifyPaymentSignature({
                orderId: payment.provider_tx_id,
                paymentId: razorpay_payment_id,
                signature: razorpay_signature,
            }) === true;
            if (!ok) {
                await payment.update({ status: 'failed' });
                return next(new AppError('PAYMENT_VERIFICATION_FAILED', 'Payment signature verification failed', 400));
            }
            await payment.update({ status: 'succeeded', provider_tx_id: razorpay_payment_id || payment.provider_tx_id });
        } else {
            // No gateway configured -> fail closed. Never settle without a verified gateway callback.
            await payment.update({ status: 'failed' });
            return next(new AppError('PAYMENT_GATEWAY_UNAVAILABLE', 'Payment gateway is not configured', 503));
        }
        await settleBooking(payment);
        return sendSuccess(req, res, payment);
    } catch (err) { return next(err); }
};

// Razorpay webhook (raw body registered in index.js before the JSON parser).
const webhookHandler = async (req, res) => {
    try {
        const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
        const signature = req.headers['x-razorpay-signature'];
        // When the gateway is configured, RAZORPAY_WEBHOOK_SECRET MUST be set.
        // A missing secret is a misconfiguration — reject all webhook calls to prevent
        // an unauthenticated attacker from triggering payment settlement.
        if (await razorpay.isConfigured()) {
            const webhookSecret = await razorpay.resolveWebhookSecret();
            if (!webhookSecret) {
                return res.status(500).json({ error: 'webhook secret not configured' });
            }
            if (!(await razorpay.verifyWebhookSignature(raw, signature))) {
                return res.status(400).json({ error: 'invalid signature' });
            }
        } else {
            // No gateway configured -> reject. There is no unauthenticated settlement path.
            return res.status(503).json({ error: 'payment gateway not configured' });
        }
        const event = JSON.parse(raw.toString('utf8') || '{}');
        const type = event.event;
        const entity = event.payload && (event.payload.payment ? event.payload.payment.entity : (event.payload.order ? event.payload.order.entity : null));

        if (type === 'payment.captured' || type === 'order.paid') {
            const pid = entity && entity.notes && entity.notes.payment_id;
            const orderId = entity && (entity.order_id || entity.id);
            const payment = pid
                ? await db.Payment.findByPk(Number(pid))
                : (orderId ? await db.Payment.findOne({ where: { provider_tx_id: orderId } }) : null);
            if (payment) {
                await payment.update({ status: 'succeeded' });
                // Razorpay reports its cut on the PAYMENT entity as `fee` (GST-inclusive, minor
                // units). It is absent on an authorization — pass it through as absent rather
                // than zero, because "no fee" and "fee unknown" are different on a revenue report.
                await settleBooking(payment, {
                    feeMinor: entity && entity.fee != null ? Number(entity.fee) : undefined,
                    email: (entity && entity.email) || null,
                    provider: 'razorpay',
                });
            }
        } else if (type === 'payment.failed') {
            const orderId = entity && entity.order_id;
            if (orderId) await db.Payment.update({ status: 'failed' }, { where: { provider_tx_id: orderId } });
        }
        return res.json({ received: true });
    } catch (e) {
        // Never reflect the raw exception message back to the caller (avoids XSS / info leak).
        return res.status(400).json({ error: 'webhook processing failed' });
    }
};

// PayU has no signature header — it form-POSTs the settlement result back, verified by the
// REVERSE SHA-512 hash over the posted fields (see service/payu.js verifyReturn).
const payuWebhookHandler = async (req, res) => {
    try {
        const body = req.body || {};
        const ok = await payu.verifyReturn(body);
        if (!ok) return res.status(401).json({ error: 'invalid signature' });
        const paid = String(body.status || '').toLowerCase() === 'success';
        const payment = body.txnid ? await db.Payment.findOne({ where: { provider_tx_id: body.txnid } }) : null;
        if (payment) {
            await payment.update({ status: paid ? 'succeeded' : 'failed' });
            if (paid) await settleBooking(payment, { provider: 'payu' });
        }
        return res.json({ received: true });
    } catch (e) {
        return res.status(400).json({ error: 'webhook processing failed' });
    }
};

// Cashfree webhook: raw body registered before the JSON parser, signature verified via HMAC.
const cashfreeWebhookHandler = async (req, res) => {
    try {
        const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
        const signature = req.headers['x-webhook-signature'];
        const timestamp = req.headers['x-webhook-timestamp'];
        if (!(await cashfree.verifyWebhookSignature(raw, signature, timestamp))) {
            return res.status(401).json({ error: 'invalid signature' });
        }
        const evt = JSON.parse(raw.toString('utf8'));
        const type = String(evt.type || '');
        const paid = type.toUpperCase().startsWith('PAYMENT_SUCCESS');
        const order = (evt.data && evt.data.order) || {};
        const payment = order.order_id ? await db.Payment.findOne({ where: { provider_tx_id: order.order_id } }) : null;
        if (payment) {
            await payment.update({ status: paid ? 'succeeded' : 'failed' });
            if (paid) await settleBooking(payment, { provider: 'cashfree' });
        }
        return res.json({ received: true });
    } catch (e) {
        return res.status(400).json({ error: 'webhook processing failed' });
    }
};

// The buyer is back from PayPal (?token=<order id>). The token is only a lookup key: capture
// server-side, require PayPal's captured amount + currency to equal the recorded payment, then
// settle exactly as the other gateways do and bounce the browser back to the booking.
const paypalReturnHandler = async (req, res) => {
    const bounce = (flag, payment) => res.redirect(303, payment && payment.booking_id
        ? `${lawSiteUrl()}/checkout/${payment.booking_id}?paypal=${flag}`
        : `${lawSiteUrl()}/dashboard?paypal=${flag}`);
    try {
        const token = String((req.query && req.query.token) || '');
        if (!token) return bounce('failed');
        const payment = await db.Payment.findOne({ where: { provider_tx_id: token, provider: 'paypal' } });
        if (!payment) return bounce('failed');
        if (payment.status === 'succeeded') return bounce('success', payment);

        let cap;
        try { cap = await paypal.captureOrder(token); } catch { return bounce('pending', payment); }
        if (cap.status === 'not_approved' || cap.status === 'pending') return bounce('pending', payment);
        if (cap.status !== 'captured') { await payment.update({ status: 'failed' }); return bounce('failed', payment); }

        let match = false;
        try { match = Money.fromDecimal(cap.value, cap.currency).equals(Money.fromDatabaseValue(payment.amount, payment.currency)); } catch { match = false; }
        if (!match) {
            console.error(JSON.stringify({ evt: 'paypal_return_amount_mismatch', paymentId: payment.id, seen: `${cap.value} ${cap.currency}`, expected: `${payment.amount} ${payment.currency}` }));
            return bounce('failed', payment);
        }
        await payment.update({ status: 'succeeded', provider_tx_id: payment.provider_tx_id });
        await settleBooking(payment, { provider: 'paypal' });
        return bounce('success', payment);
    } catch (e) {
        return bounce('failed');
    }
};

// PayPal webhook (raw body registered in index.js before the JSON parser). Verified through PayPal's
// verify-webhook-signature endpoint; only a PAYMENT.CAPTURE.COMPLETED with a matching amount settles.
const paypalWebhookHandler = async (req, res) => {
    try {
        const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
        const event = JSON.parse(raw.toString('utf8') || '{}');
        if (!(await paypal.verifyWebhook({ headers: req.headers, event }))) return res.status(400).json({ error: 'invalid signature' });
        const resource = event.resource || {};
        const orderRef = resource.supplementary_data && resource.supplementary_data.related_ids && resource.supplementary_data.related_ids.order_id;
        if (event.event_type !== 'PAYMENT.CAPTURE.COMPLETED' || !orderRef || !resource.amount) return res.json({ received: true });
        const payment = await db.Payment.findOne({ where: { provider_tx_id: orderRef, provider: 'paypal' } });
        if (payment && payment.status !== 'succeeded') {
            let match = false;
            try { match = Money.fromDecimal(resource.amount.value, resource.amount.currency_code).equals(Money.fromDatabaseValue(payment.amount, payment.currency)); } catch { match = false; }
            if (!match) return res.status(400).json({ error: 'amount mismatch' });
            await payment.update({ status: 'succeeded' });
            await settleBooking(payment, { provider: 'paypal' });
        }
        return res.json({ received: true });
    } catch (e) {
        return res.status(400).json({ error: 'webhook processing failed' });
    }
};

const getPayment = async (req, res, next) => {
    try {
        const payment = await db.Payment.findByPk(req.params.id, {
            include: [
                { model: db.Client, as: 'client', attributes: ['id', 'name', 'email', 'user_id'] },
                { model: db.Lawyer, as: 'lawyer', attributes: ['id', 'name', 'email', 'user_id'], required: false },
            ],
        });
        if (!payment) return next(new AppError('NOT_FOUND', 'Payment not found', 404));
        // IDOR: non-admin callers may only view their own payments (as client or lawyer).
        if (!req.user.isAdmin) {
            const uid = String(req.user.id);
            const isParticipant =
                (payment.client && String(payment.client.user_id) === uid) ||
                (payment.lawyer && String(payment.lawyer.user_id) === uid);
            if (!isParticipant) return next(new AppError('FORBIDDEN', 'Not authorised to view this payment', 403));
        }
        return sendSuccess(req, res, payment);
    } catch (err) { return next(err); }
};

module.exports = { listPayments, createPayment, verifyPayment, webhookHandler, payuWebhookHandler, cashfreeWebhookHandler, paypalReturnHandler, paypalWebhookHandler, getPayment };
