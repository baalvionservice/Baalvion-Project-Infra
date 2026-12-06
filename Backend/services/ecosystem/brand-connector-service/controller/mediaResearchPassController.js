'use strict';
// Paying once for a month or a year of a plan with PayU or Cashfree (rupees). The plan changes only when the payment service reports the
// charge as captured, for the same amount and our own order reference. The browser coming back from the gateway changes nothing by itself.
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const catalog = require('../service/researchCatalog');
const pass = require('../service/researchPass');
const region = require('../service/researchRegion');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value); if (!p.success) throw invalid(p); return p.data; };
const CURRENCY = 'INR';
const ORDERS_PER_HOUR = 6;
const RECHECK_FOR = 3 * 86_400_000;

const orderRef = (order) => `research-pass-${order.id}`;

/** The one-time pass in force on a subscription row, if any. */
const livePass = (sub, now = Date.now()) => (sub && pass.PROVIDERS.includes(sub.provider) && sub.status === 'active' && sub.current_period_end && new Date(sub.current_period_end).getTime() > now ? sub : null);
const liveRenewing = (sub) => Boolean(sub && sub.provider === 'razorpay' && ['active', 'past_due'].includes(sub.status) && sub.provider_ref);

const view = (o) => ({ id: o.id, status: o.status, provider: o.provider, plan: o.plan_id, interval: o.interval, currency: o.currency, amount_minor: o.amount_minor, period_end: o.period_end });

const details = z.object({
    plan: z.string().trim().min(1).max(20),
    interval: z.enum(catalog.INTERVALS),
    provider: z.enum(pass.PROVIDERS),
    name: z.string().trim().min(2).max(60).regex(/^[\p{L}\p{M} .'-]+$/u),
    email: z.string().trim().toLowerCase().email().max(120),
    phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number'),
}).strict();

exports.checkout = handler(async (req, res) => {
    if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first.', 403);
    const d = parse(details, req.body);
    if (!pass.offered().includes(d.provider)) throw new AppError('UNAVAILABLE', 'That way of paying is not switched on yet. You have not been charged.', 503);
    if (!region.allowed(CURRENCY, await region.countryOfRequest(req))) throw new AppError('CURRENCY_NOT_AVAILABLE', 'Rupee payments are for customers in India.', 400);
    const userId = me(req);
    const sub = await db.MediaResearchSubscription.findByPk(userId);
    if (liveRenewing(sub)) throw new AppError('CONFLICT', 'You already have a subscription that renews. Cancel it and let it end before paying this way.', 409);
    const running = livePass(sub);
    if (running && running.plan !== d.plan) throw new AppError('CONFLICT', 'You have already paid for another plan. You can switch when that period ends.', 409);
    const { plans } = await catalog.load();
    if (!plans[d.plan] || !plans[d.plan].active) throw new AppError('VALIDATION_ERROR', 'That plan is not available.', 400);
    const [price] = await catalog.prices({ plan_id: d.plan, interval: d.interval, currency: CURRENCY, active: true });
    if (!price) throw new AppError('UNAVAILABLE', 'This plan has no rupee price for that period yet.', 503);
    const recent = await db.MediaResearchPassOrder.count({ where: { user_id: userId, created_at: { [Op.gte]: new Date(Date.now() - 3_600_000) } } });
    if (recent >= ORDERS_PER_HOUR) throw new AppError('RATE_LIMITED', 'Too many payment attempts. Please wait an hour.', 429);

    const order = await db.MediaResearchPassOrder.create({ user_id: userId, provider: d.provider, plan_id: d.plan, interval: d.interval, currency: CURRENCY, amount_minor: price.amount_minor, price_id: price.id, status: 'created' });
    let started;
    try {
        started = await pass.start({ provider: d.provider, orderRef: orderRef(order), amountMinor: price.amount_minor, currency: CURRENCY, customer: { name: d.name, email: d.email, phone: d.phone, id: `research_${order.id}` } });
    } catch (err) {
        await order.update({ status: 'failed', note: 'could not start' });
        throw err;
    }
    await order.update({ gateway_id: started.id, provider_ref: String(started.providerRef || '').slice(0, 80) });
    return sendSuccess(req, res, { order: order.id, ...started.next });
});

/** Gives the plan for a captured charge, once. Money that cannot be applied safely is kept for staff to look at, never silently dropped. */
const grant = (orderId, now = Date.now()) => db.sequelize.transaction(async (transaction) => {
    const order = await db.MediaResearchPassOrder.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!order || ['paid', 'review'].includes(order.status)) return order;
    await db.sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:k))', { replacements: { k: `research-sub:${order.user_id}` }, transaction });
    const sub = await db.MediaResearchSubscription.findByPk(order.user_id, { transaction });
    const running = livePass(sub, now);
    await db.MediaResearchSubPayment.findOrCreate({
        where: { provider_payment_id: `${order.provider}:${order.gateway_id}` },
        defaults: { user_id: order.user_id, provider_payment_id: `${order.provider}:${order.gateway_id}`, provider_ref: order.provider_ref, invoice_ref: orderRef(order), status: 'captured', amount_minor: order.amount_minor, currency: order.currency, plan: order.plan_id, interval: order.interval, occurred_at: new Date(now) },
        transaction,
    });
    if (liveRenewing(sub) || (running && running.plan !== order.plan_id)) {
        console.error(`[research] pass order ${order.id} was paid while another plan is running: refund or apply by hand`);
        return order.update({ status: 'review', paid_at: new Date(now), note: 'paid while another plan was running' }, { transaction });
    }
    // Paying again before the end adds to what is left.
    const end = pass.periodEnd(running ? new Date(running.current_period_end) : new Date(now), order.interval);
    await db.MediaResearchSubscription.upsert({
        user_id: order.user_id, plan: order.plan_id, status: 'active', provider: order.provider, provider_ref: order.gateway_id, current_period_end: end,
        interval: order.interval, currency: order.currency, amount_minor: order.amount_minor, price_id: order.price_id,
        cancel_at_period_end: true, pending_plan: null, pending_price_id: null, coupon_id: null, last_failed_at: null, failure_reason: null,
    }, { transaction });
    return order.update({ status: 'paid', paid_at: new Date(now), period_end: end, note: null }, { transaction });
});

/** Asks the payment service what became of an order and applies it. */
const settle = async (order) => {
    if (!order.gateway_id || ['paid', 'review'].includes(order.status)) return order;
    const charge = await pass.read(order.gateway_id);
    const same = charge.provider === order.provider && charge.orderRef === orderRef(order) && Number(charge.amount) === order.amount_minor && String(charge.currency).toUpperCase() === order.currency;
    if (!same) {
        console.error(`[research] pass order ${order.id} does not match the charge the payment service reports`);
        return order;
    }
    if (charge.status === 'CAPTURED') return grant(order.id);
    if (charge.status === 'FAILED' && order.status === 'created') return order.update({ status: 'failed', note: 'declined' });
    return order;
};

exports.order = handler(async (req, res) => {
    const order = await db.MediaResearchPassOrder.findOne({ where: { id: idOf(req), user_id: me(req) } });
    if (!order) throw notFound('Order');
    // The saved state is still a true answer if the payment service cannot be reached just now.
    const now = await settle(order).catch((err) => { console.error('[research] pass check:', err.message); return order; });
    return sendSuccess(req, res, view(now));
});

/** People who paid and closed the tab: recent unfinished orders are checked again. A declined attempt can still succeed on the gateway's page. */
exports.recheck = async () => {
    if (!pass.offered().length) return 0;
    const open = await db.MediaResearchPassOrder.findAll({
        where: { status: ['created', 'failed'], gateway_id: { [Op.ne]: null }, created_at: { [Op.gte]: new Date(Date.now() - RECHECK_FOR) } },
        order: [['created_at', 'DESC']], limit: 100,
    });
    let paid = 0;
    for (const order of open) {
        try { if ((await settle(order)).status === 'paid') paid += 1; } catch (err) { console.error('[research] pass recheck:', err.message); }
    }
    return paid;
};

exports.livePass = livePass;
exports.exportRows = (userId) => db.MediaResearchPassOrder.findAll({ where: { user_id: userId }, attributes: ['id', 'provider', 'plan_id', 'interval', 'currency', 'amount_minor', 'status', 'paid_at', 'period_end', 'created_at'], raw: true });
