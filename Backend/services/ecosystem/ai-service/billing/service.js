'use strict';
const db = require('../db/pool');
const razorpay = require('./razorpay');
const wallet = require('../service/wallet');
const audit = require('../service/audit');
const users = require('../service/users');
const { badRequest, notFound, conflict, unavailable } = require('../utils/errors');

const PERIOD = { month: 'monthly', year: 'yearly' };

// The customer is charged what the Razorpay plan says, not what our page says, so the two must agree.
const planMatches = (plan, remote) => remote?.period === PERIOD[plan.billing_interval] && Number(remote.interval) === 1
    && Number(remote.item?.amount) === Number(plan.price_minor) && remote.item?.currency === plan.currency.trim();

const requireRazorpay = () => {
    if (!razorpay.isConfigured()) throw unavailable('Payments are not switched on yet.', 'PAYMENTS_NOT_CONFIGURED');
};

async function catalogue() {
    const [{ rows: plans }, { rows: packs }] = await Promise.all([
        db.query('SELECT code, name, price_minor, currency, billing_interval, monthly_credits, features, razorpay_plan_id IS NOT NULL AS purchasable FROM plans WHERE active AND is_public ORDER BY sort_order'),
        db.query('SELECT code, name, credits, price_minor, currency, usd_price_minor, valid_days FROM credit_packs WHERE active ORDER BY sort_order'),
    ]);
    return {
        paymentsEnabled: razorpay.isConfigured(),
        developerApiOpen: (await require('../service/settings').get('developer_api_open')) === true,
        plans: plans.map((p) => ({
            code: p.code, name: p.name, priceMinor: p.price_minor, currency: p.currency, interval: p.billing_interval,
            monthlyCredits: p.monthly_credits, features: p.features, purchasable: p.purchasable && razorpay.isConfigured(),
        })),
        internationalEnabled: require('./paypal').isConfigured(),
        packs: packs.map((p) => ({ code: p.code, name: p.name, credits: p.credits, priceMinor: p.price_minor, currency: p.currency, usdPriceMinor: p.usd_price_minor, validDays: p.valid_days })),
    };
}

// ---- credit packs ----------------------------------------------------------------------

async function startPackCheckout(actor, packCode) {
    requireRazorpay();
    const { rows: [pack] } = await db.query('SELECT * FROM credit_packs WHERE code = $1 AND active', [packCode]);
    if (!pack) throw notFound('That credit pack is not available.');
    const { rows: [payment] } = await db.query(
        `INSERT INTO payments (user_id, provider, purpose, reference, amount_minor, currency, status, quoted_credits, quoted_valid_days)
         VALUES ($1, 'razorpay', 'credit_pack', $2, $3, $4, 'created', $5, $6) RETURNING id`,
        [actor.userId, pack.code, pack.price_minor, pack.currency, pack.credits, pack.valid_days],
    );
    const order = await razorpay.createOrder({
        amountMinor: Number(pack.price_minor), currency: pack.currency, receipt: payment.id.replace(/-/g, '').slice(0, 40),
        notes: { payment_id: payment.id, user_id: actor.userId, pack: pack.code },
    });
    await db.query('UPDATE payments SET provider_order_id = $2, updated_at = now() WHERE id = $1', [payment.id, order.id]);
    return { paymentId: payment.id, keyId: razorpay.keyId(), orderId: order.id, amountMinor: Number(pack.price_minor), currency: pack.currency, description: pack.name };
}

// The one place a pack payment turns into credits. Called from the checkout callback and the
// webhook; whichever arrives second finds the payment already captured and does nothing.
async function fulfilPackPayment(orderId, providerPayment, provider = 'razorpay') {
    const outcome = await db.tx(async (c) => {
        const { rows: [p] } = await c.query('SELECT * FROM payments WHERE provider = $1 AND provider_order_id = $2 FOR UPDATE', [provider, orderId]);
        if (!p) throw notFound('Unknown order.');
        if (p.status === 'captured' || p.status === 'refunded' || p.status === 'partially_refunded') return { payment: p, alreadyFulfilled: true };
        if (Number(providerPayment.amount) !== Number(p.amount_minor) || providerPayment.currency !== p.currency.trim()) {
            await c.query("UPDATE payments SET status = 'failed', failure_reason = 'amount mismatch', updated_at = now() WHERE id = $1", [p.id]);
            await audit.log(c, { action: 'payment.amount_mismatch', targetType: 'payment', targetId: p.id, details: { expected: p.amount_minor, got: providerPayment.amount } });
            // Thrown after the commit, or the record of it would be rolled back with it.
            return { mismatch: true };
        }
        const { rows: [current] } = await c.query('SELECT credits, valid_days, name FROM credit_packs WHERE code = $1', [p.reference]);
        // Orders opened before quotes were recorded fall back to the pack as it is now.
        const pack = p.quoted_credits ? { name: current.name, credits: p.quoted_credits, valid_days: p.quoted_valid_days } : current;
        const expiresAt = pack.valid_days ? new Date(Date.now() + pack.valid_days * 86_400_000) : null;
        await wallet.grant(c, {
            userId: p.user_id, credits: pack.credits, source: 'purchase', expiresAt,
            originRef: `payment:${p.id}`, reason: `Purchased ${pack.name}`,
        });
        const { rows: [updated] } = await c.query(
            `UPDATE payments SET status = 'captured', provider_payment_id = $2, credits_granted = $3, updated_at = now() WHERE id = $1 RETURNING *`,
            [p.id, providerPayment.id, pack.credits],
        );
        await c.query("INSERT INTO notifications (user_id, kind, title, body, link) VALUES ($1, 'billing.credits_added', $2, NULL, '/dashboard/credits')",
            [p.user_id, `${pack.credits.toLocaleString('en-IN')} credits added`]);
        return { payment: updated, alreadyFulfilled: false };
    });
    if (outcome.mismatch) throw conflict('The payment amount does not match the order.', 'AMOUNT_MISMATCH');
    return outcome;
}

async function confirmPackCheckout(actor, { orderId, paymentId, signature }) {
    requireRazorpay();
    const { rows: [p] } = await db.query("SELECT user_id FROM payments WHERE provider = 'razorpay' AND provider_order_id = $1", [orderId]);
    if (!p || p.user_id !== actor.userId) throw notFound('Unknown order.');
    if (!razorpay.verifyPaymentSignature(orderId, paymentId, signature)) throw badRequest('Payment signature did not verify.');
    // The signature proves the browser saw a payment; the API call proves it settled.
    let payment = await razorpay.fetchPayment(paymentId);
    if (payment.order_id !== orderId) throw badRequest('Payment does not belong to this order.');
    if (payment.status === 'authorized') payment = await razorpay.capturePayment(paymentId, payment.amount, payment.currency);
    if (payment.status !== 'captured') throw conflict(`Payment is ${payment.status}, not captured.`, 'PAYMENT_NOT_CAPTURED');
    const r = await fulfilPackPayment(orderId, payment);
    return { status: r.payment.status, creditsGranted: r.payment.credits_granted };
}

// ---- subscriptions ---------------------------------------------------------------------

async function startSubscription(actor, planCode) {
    requireRazorpay();
    const { rows: [plan] } = await db.query('SELECT * FROM plans WHERE code = $1 AND active', [planCode]);
    if (!plan || plan.billing_interval === 'none') throw notFound('That plan cannot be subscribed to online.');
    if (!plan.razorpay_plan_id) throw unavailable('This plan is not connected to Razorpay yet.', 'PLAN_NOT_CONNECTED');
    const live = await users.activeSubscription(db, actor.userId);
    if (live) {
        throw conflict(live.cancel_at_period_end
            ? 'Your current plan is cancelled but still running. You can choose another after it ends.'
            : 'You already have an active subscription. Cancel it before choosing another plan.', 'ALREADY_SUBSCRIBED');
    }
    const remote = await razorpay.fetchPlan(plan.razorpay_plan_id);
    if (!planMatches(plan, remote)) throw unavailable('This plan cannot be bought right now. We have been told.', 'PLAN_PRICE_MISMATCH');
    await endStalled(actor.userId);

    // Clear an abandoned checkout so the one-live-subscription index does not block a retry.
    await db.query("UPDATE subscriptions SET status = 'expired', updated_at = now() WHERE user_id = $1 AND status = 'created'", [actor.userId]);
    const sub = await razorpay.createSubscription({
        planId: plan.razorpay_plan_id,
        totalCount: plan.billing_interval === 'year' ? 10 : 120,
        notes: { user_id: actor.userId, plan: plan.code },
    });
    try {
        await db.query(
            `INSERT INTO subscriptions (user_id, plan_code, provider, provider_subscription_id, status) VALUES ($1, $2, 'razorpay', $3, 'created')`,
            [actor.userId, plan.code, sub.id],
        );
    } catch (err) {
        // A second checkout opened at the same moment. Nothing is charged for the unused one.
        if (err.code === '23505') throw conflict('A checkout is already open. Finish it, or try again in a moment.', 'CHECKOUT_OPEN');
        throw err;
    }
    return { keyId: razorpay.keyId(), subscriptionId: sub.id, planName: plan.name };
}

const fromEpoch = (s) => (s ? new Date(Number(s) * 1000) : null);
const ENDED = ['cancelled', 'completed', 'expired'];
// Razorpay's "paused" is our "halted": no money is being taken.
const localStatus = (entity) => ({ ...entity, status: entity.status === 'paused' ? 'halted' : entity.status });

// A subscription that stopped taking payments can come back to life at Razorpay. It is ended
// before a new one starts, or the customer could be charged for both.
async function endStalled(userId) {
    const { rows } = await db.query("SELECT provider_subscription_id AS id FROM subscriptions WHERE user_id = $1 AND status = 'halted' AND provider = 'razorpay'", [userId]);
    for (const { id } of rows) {
        let entity;
        try {
            entity = await razorpay.cancelSubscription(id, false);
        } catch (err) {
            entity = await razorpay.fetchSubscription(id);
            if (!ENDED.includes(entity.status)) throw err;
        }
        await db.tx((c) => applySubscriptionState(c, localStatus(entity)));
    }
}

// `eventAt` is when Razorpay raised the event. A call we make ourselves reads current state and
// passes none.
async function applySubscriptionState(c, entity, eventAt = null) {
    const { rows: [sub] } = await c.query(
        `UPDATE subscriptions SET status = $2, current_period_start = COALESCE($3, current_period_start),
            current_period_end = COALESCE($4, current_period_end), last_event_at = COALESCE($5, last_event_at), updated_at = now()
         WHERE provider = 'razorpay' AND provider_subscription_id = $1 AND ($5::timestamptz IS NULL OR last_event_at IS NULL OR last_event_at <= $5)
         RETURNING *`,
        [entity.id, entity.status, fromEpoch(entity.current_start), fromEpoch(entity.current_end), eventAt],
    );
    if (sub) return sub;
    const { rows: [current] } = await c.query("SELECT * FROM subscriptions WHERE provider = 'razorpay' AND provider_subscription_id = $1", [entity.id]);
    return current || null;
}

// Grants one billing period of credits. Keyed on the provider payment id so a redelivered
// `subscription.charged` cannot pay out twice.
async function grantPeriod(c, sub, providerPayment) {
    const { rows: [plan] } = await c.query('SELECT name, monthly_credits, price_minor, currency FROM plans WHERE code = $1', [sub.plan_code]);
    await c.query(
        `INSERT INTO payments (user_id, provider, purpose, reference, provider_payment_id, amount_minor, currency, status, credits_granted)
         VALUES ($1, 'razorpay', 'subscription', $2, $3, $4, $5, 'captured', $6) ON CONFLICT (provider, provider_payment_id) DO NOTHING`,
        [sub.user_id, sub.id, providerPayment.id, providerPayment.amount, providerPayment.currency, plan.monthly_credits],
    );
    if (plan.monthly_credits <= 0) return;
    // Subscription credits last until the period ends (plus a day's grace for renewal lag).
    const end = sub.current_period_end ? new Date(new Date(sub.current_period_end).getTime() + 86_400_000) : new Date(Date.now() + 32 * 86_400_000);
    await wallet.grant(c, {
        userId: sub.user_id, credits: plan.monthly_credits, source: 'subscription', expiresAt: end,
        originRef: `sub:${sub.id}:${providerPayment.id}`, reason: `${plan.name} plan credits`,
    });
}

async function confirmSubscription(actor, { subscriptionId, paymentId, signature }) {
    requireRazorpay();
    const { rows: [own] } = await db.query("SELECT user_id FROM subscriptions WHERE provider = 'razorpay' AND provider_subscription_id = $1", [subscriptionId]);
    if (!own || own.user_id !== actor.userId) throw notFound('Unknown subscription.');
    if (!razorpay.verifySubscriptionSignature(paymentId, subscriptionId, signature)) throw badRequest('Payment signature did not verify.');
    const [entity, payment] = await Promise.all([razorpay.fetchSubscription(subscriptionId), razorpay.fetchPayment(paymentId)]);
    return db.tx(async (c) => {
        const sub = await applySubscriptionState(c, entity);
        if (payment.status === 'captured' && ['active', 'authenticated'].includes(entity.status)) await grantPeriod(c, sub, payment);
        return { status: sub.status };
    });
}

async function cancelSubscription(actor) {
    requireRazorpay();
    const sub = await users.activeSubscription(db, actor.userId);
    if (!sub) throw notFound('You have no active subscription.');
    const entity = await razorpay.cancelSubscription(sub.provider_subscription_id, true);
    await db.tx(async (c) => {
        await c.query('UPDATE subscriptions SET cancel_at_period_end = true, updated_at = now() WHERE id = $1', [sub.id]);
        if (entity?.status) await applySubscriptionState(c, entity);
        await audit.log(c, { actorId: actor.userId, action: 'subscription.cancel', targetType: 'subscription', targetId: sub.id });
    });
    return { cancelAtPeriodEnd: true, currentPeriodEnd: sub.current_period_end };
}

// ---- catching up ---------------------------------------------------------------------------
// Notifications can be lost, and a customer can close the tab before checkout returns. The money
// is taken all the same, so the worker asks Razorpay directly.

// Capture if needed, then grant. fulfilPackPayment makes a second call harmless.
async function settleOrder(orderId, items) {
    let payment = items.find((p) => p.status === 'captured');
    if (!payment) {
        const waiting = items.find((p) => p.status === 'authorized');
        if (!waiting) return false;
        payment = await razorpay.capturePayment(waiting.id, waiting.amount, waiting.currency);
    }
    if (payment.status !== 'captured') return false;
    return !(await fulfilPackPayment(orderId, payment)).alreadyFulfilled;
}

// Gaps between looks grow with age (half the record's age, at most six hours), for three days.
const DUE = `created_at > now() - interval '3 days' AND created_at < now() - interval '2 minutes'
    AND (updated_at <= created_at OR updated_at < now() - LEAST(interval '6 hours', (now() - created_at) / 2))`;

async function catchUpSubscription(row) {
    const entity = localStatus(await razorpay.fetchSubscription(row.id));
    const paidInvoices = (await razorpay.fetchInvoices(row.id)).filter((i) => i.status === 'paid' && i.payment_id)
        .sort((a, b) => Number(b.billing_start || b.paid_at || 0) - Number(a.billing_start || a.paid_at || 0));
    const payment = paidInvoices.length ? await razorpay.fetchPayment(paidInvoices[0].payment_id) : null;
    return db.tx(async (c) => {
        const sub = await applySubscriptionState(c, entity);
        if (!sub || payment?.status !== 'captured') return false;
        const { rowCount } = await c.query("SELECT 1 FROM payments WHERE provider = 'razorpay' AND provider_payment_id = $1", [payment.id]);
        if (rowCount) return false;
        await grantPeriod(c, sub, payment);
        return true;
    });
}

async function reconcile({ limit = 20 } = {}) {
    const done = { fulfilled: 0, renewed: 0, errors: 0 };
    if (!razorpay.isConfigured()) return done;
    const { rows: orders } = await db.query(
        `SELECT id, provider_order_id AS order_id FROM payments
         WHERE provider = 'razorpay' AND purpose = 'credit_pack' AND status IN ('created', 'failed') AND provider_order_id IS NOT NULL
           AND failure_reason IS DISTINCT FROM 'amount mismatch' AND ${DUE}
         ORDER BY updated_at LIMIT $1`,
        [limit],
    );
    for (const o of orders) {
        try {
            await db.query('UPDATE payments SET updated_at = now() WHERE id = $1', [o.id]);
            if (await settleOrder(o.order_id, await razorpay.fetchOrderPayments(o.order_id))) done.fulfilled += 1;
        } catch (err) {
            done.errors += 1;
            console.error('[ai] payment catch-up failed', o.order_id, err.message);
        }
    }
    // New subscriptions still waiting, and running ones whose paid period has run out.
    const { rows: subs } = await db.query(
        `SELECT id AS row_id, provider_subscription_id AS id FROM subscriptions
         WHERE provider = 'razorpay' AND ((status IN ('created', 'authenticated') AND ${DUE})
            OR (status IN ('active', 'pending') AND (current_period_end IS NULL OR current_period_end < now())
                AND created_at < now() - interval '2 minutes' AND updated_at < now() - interval '1 hour'))
         ORDER BY updated_at LIMIT $1`,
        [limit],
    );
    for (const s of subs) {
        try {
            await db.query('UPDATE subscriptions SET updated_at = now() WHERE id = $1', [s.row_id]);
            if (await catchUpSubscription(s)) done.renewed += 1;
        } catch (err) {
            done.errors += 1;
            console.error('[ai] subscription catch-up failed', s.id, err.message);
        }
    }
    return done;
}

// ---- webhooks --------------------------------------------------------------------------

async function handleWebhook(eventId, event) {
    const { rowCount } = await db.query(
        "INSERT INTO webhook_events (provider, event_id, event_type) VALUES ('razorpay', $1, $2) ON CONFLICT DO NOTHING",
        [eventId, event.event],
    );
    if (!rowCount) {
        const { rows: [prev] } = await db.query("SELECT processed_at FROM webhook_events WHERE provider = 'razorpay' AND event_id = $1", [eventId]);
        if (prev?.processed_at) return { duplicate: true };
    }
    try {
        await dispatch(event);
        await db.query("UPDATE webhook_events SET processed_at = now(), error = NULL WHERE provider = 'razorpay' AND event_id = $1", [eventId]);
        return { duplicate: false };
    } catch (err) {
        await db.query("UPDATE webhook_events SET error = $2 WHERE provider = 'razorpay' AND event_id = $1", [eventId, String(err.message).slice(0, 500)]);
        throw err;
    }
}

async function dispatch(event) {
    const payment = event.payload?.payment?.entity;
    const subscription = event.payload?.subscription?.entity;
    const refund = event.payload?.refund?.entity;

    switch (event.event) {
        case 'payment.captured':
        case 'order.paid': {
            if (!payment?.order_id) return;
            const { rows: [p] } = await db.query("SELECT purpose FROM payments WHERE provider = 'razorpay' AND provider_order_id = $1", [payment.order_id]);
            if (p?.purpose === 'credit_pack') await fulfilPackPayment(payment.order_id, payment);
            return;
        }
        // Only matters if automatic capture is off in the Razorpay dashboard.
        case 'payment.authorized': {
            if (!payment?.order_id) return;
            const { rows: [p] } = await db.query("SELECT purpose FROM payments WHERE provider = 'razorpay' AND provider_order_id = $1", [payment.order_id]);
            if (p?.purpose === 'credit_pack') await settleOrder(payment.order_id, [await razorpay.fetchPayment(payment.id)]);
            return;
        }
        case 'payment.dispute.created': {
            const d = event.payload?.dispute?.entity;
            if (d) await audit.log(db, { action: 'payment.dispute_opened', targetType: 'dispute', targetId: d.id, details: { paymentId: d.payment_id, amountMinor: d.amount, reason: d.reason_code } });
            return;
        }
        // The bank has taken the money back, so unspent credits it bought go too.
        case 'payment.dispute.lost': {
            const d = event.payload?.dispute?.entity;
            if (d?.payment_id) await applyRefund(d.payment_id, Number(d.amount), `dispute:${d.id}`);
            return;
        }
        case 'payment.failed': {
            if (!payment?.order_id) return;
            await db.query(
                "UPDATE payments SET status = 'failed', failure_reason = $2, updated_at = now() WHERE provider = 'razorpay' AND provider_order_id = $1 AND status = 'created'",
                [payment.order_id, payment.error_description || payment.error_code || 'failed'],
            );
            return;
        }
        case 'subscription.authenticated':
        case 'subscription.activated':
        case 'subscription.pending':
        case 'subscription.halted':
        case 'subscription.cancelled':
        case 'subscription.completed':
        case 'subscription.paused':
        case 'subscription.resumed': {
            if (!subscription) return;
            await db.tx((c) => applySubscriptionState(c, localStatus(subscription), fromEpoch(event.created_at)));
            return;
        }
        case 'subscription.charged': {
            if (!subscription || !payment) return;
            await db.tx(async (c) => {
                // A late charge still grants the period it paid for.
                const sub = await applySubscriptionState(c, subscription, fromEpoch(event.created_at));
                if (sub) await grantPeriod(c, sub, payment);
            });
            return;
        }
        case 'refund.processed': {
            if (!refund?.payment_id) return;
            await applyRefund(refund.payment_id, Number(refund.amount), `refund:${refund.id}`);
            return;
        }
        default:
    }
}

// Credits that came with a refunded payment are taken back in proportion, up to what is unspent.
async function applyRefund(providerPaymentId, refundMinor, refundRef, actorId = null, provider = 'razorpay') {
    return db.tx(async (c) => {
        const { rows: [p] } = await c.query('SELECT * FROM payments WHERE provider = $1 AND provider_payment_id = $2 FOR UPDATE', [provider, providerPaymentId]);
        if (!p) return { applied: false };
        const seen = await c.query('SELECT 1 FROM audit_logs WHERE action = $1 AND target_id = $2', ['payment.refund_applied', refundRef]);
        if (seen.rows.length) return { applied: false, duplicate: true };
        const refunded = Math.min(Number(p.amount_minor), Number(p.refunded_minor) + refundMinor);
        const status = refunded >= Number(p.amount_minor) ? 'refunded' : 'partially_refunded';
        await c.query('UPDATE payments SET refunded_minor = $2, status = $3, updated_at = now() WHERE id = $1', [p.id, refunded, status]);
        const credits = p.amount_minor > 0 ? Math.ceil((p.credits_granted * refundMinor) / Number(p.amount_minor)) : 0;
        const originRef = p.purpose === 'credit_pack' ? `payment:${p.id}` : `sub:${p.reference}:${p.provider_payment_id}`;
        const r = credits > 0 ? await wallet.revokeBucket(c, { userId: p.user_id, originRef, reason: 'Payment refunded', actorId, maxCredits: credits }) : { revoked: 0 };
        await audit.log(c, { actorId, action: 'payment.refund_applied', targetType: 'refund', targetId: refundRef, details: { paymentId: p.id, refundMinor, creditsRevoked: r.revoked } });
        return { applied: true, creditsRevoked: r.revoked };
    });
}

// One refund at a time per payment: two clicks would otherwise both read the same refundable
// balance and both send money back.
async function adminRefund(actorId, paymentId, amountMinor, reason) {
    const { rows: [target] } = await db.query('SELECT provider FROM payments WHERE id = $1', [paymentId]);
    if (target?.provider === 'paypal') {
        if (!require('./paypal').isConfigured()) throw unavailable('PayPal is not switched on.', 'PAYMENTS_NOT_CONFIGURED');
    } else requireRazorpay();
    const lockName = `ai-refund:${paymentId}`;
    const client = await db.pool.connect();
    try {
        const { rows: [l] } = await client.query('SELECT pg_try_advisory_lock(hashtext($1)) AS ok', [lockName]);
        if (!l.ok) throw conflict('A refund for this payment is already being processed.', 'REFUND_IN_PROGRESS');
        try {
            return await refundLocked(actorId, paymentId, amountMinor, reason);
        } finally {
            await client.query('SELECT pg_advisory_unlock(hashtext($1))', [lockName]);
        }
    } finally {
        client.release();
    }
}

async function refundLocked(actorId, paymentId, amountMinor, reason) {
    const { rows: [p] } = await db.query('SELECT * FROM payments WHERE id = $1', [paymentId]);
    if (!p || p.status === 'created' || p.status === 'failed') throw notFound('No captured payment with that id.');
    const remaining = Number(p.amount_minor) - Number(p.refunded_minor);
    const amount = amountMinor ?? remaining;
    if (!Number.isInteger(amount) || amount <= 0 || amount > remaining) throw badRequest(`Refund must be between 1 and ${remaining}.`);
    if (p.provider === 'paypal') {
        const paypal = require('./paypal');
        // The same refund asked twice carries the same request id, so PayPal does it once.
        const r = await paypal.refund({ captureId: p.provider_payment_id, amountMinor: amount, currency: p.currency.trim(), requestId: `ai-refund-${p.id}-${p.refunded_minor}-${amount}` });
        return applyRefund(p.provider_payment_id, amount, `paypal:${r.id}`, actorId, 'paypal');
    }
    const refund = await razorpay.refundPayment(p.provider_payment_id, amount, { reason: String(reason).slice(0, 200), by: actorId });
    // Applied now rather than waiting for refund.processed; the webhook then finds it done.
    return applyRefund(p.provider_payment_id, amount, `refund:${refund.id}`, actorId);
}

async function history(userId) {
    const { rows } = await db.query(
        `SELECT id, purpose, reference, amount_minor, currency, status, refunded_minor, credits_granted, created_at
         FROM payments WHERE user_id = $1 AND status <> 'created' ORDER BY created_at DESC LIMIT 100`,
        [userId],
    );
    return rows.map((r) => ({
        id: r.id, purpose: r.purpose, reference: r.reference, amountMinor: r.amount_minor, currency: r.currency.trim(),
        status: r.status, refundedMinor: r.refunded_minor, creditsGranted: r.credits_granted, createdAt: r.created_at,
    }));
}

module.exports = {
    catalogue, startPackCheckout, confirmPackCheckout, fulfilPackPayment, startSubscription, confirmSubscription,
    cancelSubscription, handleWebhook, applyRefund, adminRefund, history, reconcile, planMatches, PERIOD,
};
