'use strict';
/**
 * Cashfree webhook — the authoritative trigger for Cashfree payments.
 *
 * Cashfree is an order + payment-session + hosted-redirect flow. After payment it (a) browser-
 * redirects the shopper to the order's return_url (the SPA landing) and (b) sends a server-to-server
 * webhook here. This endpoint is the S2S sink: it verifies Cashfree's signature
 * `base64(HMAC-SHA256(x-webhook-timestamp + rawBody, clientSecret))` against the `x-webhook-signature`
 * header, then maps the payment to the tenant via the (signed) customer_email → user → org and
 * activates the subscription or PAYG credit idempotently. Returns 200 JSON (Cashfree expects 2xx).
 *
 * Mounted in index.js with express.raw BEFORE the JSON parser (the signature is over the raw bytes).
 */
const crypto = require('crypto');
const billingService = require('../service/billingService');
const store = require('../service/platformStore');
const logger = require('../service/logger');

const cmsVault = require('../service/cmsVault');
const dedup = require('../service/webhookDedup');
// Cashfree's webhook secret IS the client secret. Vault (central admin panel) first; env fallback.
const CASHFREE_SECRET_ENV = process.env.PROXY_CASHFREE_CLIENT_SECRET || process.env.CASHFREE_CLIENT_SECRET || '';
// Replay freshness window. The signature covers (timestamp+body) so a captured payload is replayable
// verbatim; rejecting a stale x-webhook-timestamp bounds that window (the DB dedup is the second guard).
// Clamp to [60, 600]s so a misconfigured/hostile env var can't widen the replay window to
// effectively unbounded (or disable it). 5 min is the default; the DB dedup is the second guard.
const TOLERANCE_SECONDS = Math.min(Math.max(Number(process.env.CASHFREE_TOLERANCE_SECONDS) || 300, 60), 600);
// Idempotency + replay protection is now DURABLE + instance-shared via
// public.payment_webhook_events keyed on the signature-verified Cashfree payment id. The
// signature covers (timestamp+body) but is replayable verbatim, so this DB dedup is the replay guard.

function timingSafeEqual(a, b) {
    const ba = Buffer.from(String(a || ''));
    const bb = Buffer.from(String(b || ''));
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
}

async function cashfreeWebhook(req, res) {
    // Tracks a FRESH idempotency claim so the catch can release it on apply-failure (else the orphaned
    // claim dedups Cashfree's retry → payment captured, never fulfilled). See internalFulfillController.
    let claimedId = null;
    try {
        const CASHFREE_SECRET = (await cmsVault.getSecret('cashfree', 'clientSecret')) || CASHFREE_SECRET_ENV;
        if (!CASHFREE_SECRET) {
            logger.error('[cashfree-webhook] no Cashfree client secret (vault or env)');
            return res.status(503).json({ error: { code: 'CASHFREE_NOT_CONFIGURED', message: 'Cashfree not configured' } });
        }
        const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
        const signature = req.headers['x-webhook-signature'];
        const timestamp = req.headers['x-webhook-timestamp'];
        if (!signature || !timestamp) {
            return res.status(400).json({ error: { code: 'NO_SIGNATURE', message: 'missing signature/timestamp' } });
        }
        // base64(HMAC-SHA256(timestamp + rawBody, clientSecret)) — Cashfree's documented scheme.
        const expected = crypto.createHmac('sha256', CASHFREE_SECRET).update(String(timestamp) + raw.toString('utf8')).digest('base64');
        if (!timingSafeEqual(signature, expected)) {
            logger.warn('[cashfree-webhook] signature verification failed');
            return res.status(400).json({ error: { code: 'BAD_SIGNATURE', message: 'signature verification failed' } });
        }
        // Freshness: x-webhook-timestamp is epoch seconds and is covered by the signature, but a signed
        // body can be replayed verbatim — reject anything outside the tolerance window (mirrors Stripe).
        const skew = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
        if (!Number.isFinite(skew) || skew > TOLERANCE_SECONDS) {
            logger.warn('[cashfree-webhook] timestamp outside tolerance');
            return res.status(400).json({ error: { code: 'STALE', message: 'timestamp outside tolerance' } });
        }

        let event;
        try { event = JSON.parse(raw.toString('utf8')); } catch {
            return res.status(400).json({ error: { code: 'BAD_PAYLOAD', message: 'invalid JSON' } });
        }

        const type = String(event.type || '');
        if (!type.toUpperCase().startsWith('PAYMENT_SUCCESS')) {
            return res.status(200).json({ received: true, ignored: type || 'unknown' });
        }
        const data = event.data || {};
        const order = data.order || {};
        const payment = data.payment || {};
        const cust = data.customer_details || {};
        const eventId = payment.cf_payment_id || payment.payment_id || order.order_id || null;

        const email = cust.customer_email ? String(cust.customer_email).toLowerCase() : '';
        if (!email) {
            logger.warn('[cashfree-webhook] no customer_email in event — cannot map to a tenant');
            return res.status(200).json({ received: true, ignored: 'no-email' });
        }
        const user = await store.findUserByEmail(email);
        if (!user || !user.orgId) {
            logger.warn('[cashfree-webhook] no user/org for the payer email');
            return res.status(200).json({ received: true, ignored: 'unknown-user' });
        }
        const auth = { orgId: user.orgId, userId: user.id };
        const amountMajor = Number(order.order_amount);
        if (!(amountMajor > 0)) return res.status(200).json({ received: true, ignored: 'no-amount' });

        const sub = await billingService.getSubscription(auth);
        const planSlug = sub && sub.planSlug ? sub.planSlug : null;
        const ref = `cashfree:${eventId}`;
        const currency = order.order_currency ? String(order.order_currency).toUpperCase() : null;

        // Durable idempotency + replay gate: atomically claim this signature-verified payment id.
        // A replay / concurrent / post-restart redelivery loses the INSERT race and no-ops. Throws
        // on DB error → outer catch → 5xx, so a money mutation never proceeds unguarded.
        if (eventId) {
            const claim = await dedup.claimEvent('cashfree', eventId, { eventType: type, orgId: auth.orgId, amount: amountMajor, currency });
            if (!claim.fresh) {
                return res.status(200).json({ received: true, idempotent: true });
            }
            claimedId = eventId;
        }

        if (planSlug === 'pay-as-you-go') {
            const bal = await billingService.purchaseCredit(auth, amountMajor, { ref, currency });
            if (eventId) await dedup.markApplied('cashfree', eventId, { status: 'applied', orgId: auth.orgId, amount: amountMajor, currency });
            logger.info(`[cashfree-webhook] credited org=${auth.orgId} amount=${amountMajor} event=${eventId}`);
            return res.status(200).json({ received: true, credited: true, balanceInr: bal && bal.balanceInr });
        }
        if (!planSlug) {
            logger.warn('[cashfree-webhook] payer has no subscription to activate');
            return res.status(200).json({ received: true, ignored: 'no-subscription' });
        }
        const activated = await billingService.activateSubscription(auth, planSlug, { amount: amountMajor, paymentRef: ref });
        if (eventId) await dedup.markApplied('cashfree', eventId, { status: 'applied', orgId: auth.orgId, amount: amountMajor, currency });
        logger.info(`[cashfree-webhook] activated org=${auth.orgId} plan=${planSlug} event=${eventId}`);
        return res.status(200).json({ received: true, activated: true, status: activated && activated.status });
    } catch (e) {
        // Release the (unapplied) claim so Cashfree's retry can re-fulfill. releaseEvent only deletes rows
        // still applied=FALSE, so it can never undo a completed activation. 500 → Cashfree retries.
        if (claimedId) { try { await dedup.releaseEvent('cashfree', claimedId); } catch (_) { /* best-effort */ } }
        logger.error('[cashfree-webhook] handler error:', e.message);
        return res.status(500).json({ error: { code: 'WEBHOOK_ERROR', message: 'internal error' } });
    }
}

module.exports = { cashfreeWebhook };
