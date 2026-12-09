'use strict';
// Subscriptions: what can be bought, checkout (monthly or annual, in a currency staff have priced), changing plan, cancelling, payment
// history, the Razorpay webhook, and the staff controls for the catalog and prices. The plan itself only ever changes when Razorpay's
// signed webhook says a payment happened; the browser coming back from the payment page changes nothing.
const { Op } = require('sequelize');
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../models');
const plans = require('../service/researchPlans');
const catalog = require('../service/researchCatalog');
const billing = require('../service/researchBilling');
const growth = require('../service/researchGrowth');
const region = require('../service/researchRegion');
const pass = require('../service/researchPass');
const { livePass } = require('./mediaResearchPassController');
const audit = require('../service/audit');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value); if (!p.success) throw invalid(p); return p.data; };
const LIVE = ['active', 'past_due'];
// Everyone who has paid, whichever way: Razorpay subscriptions and one-time PayU or Cashfree passes.
const PAYERS = ['razorpay', ...pass.PROVIDERS];
const currencyCode = z.string().trim().toUpperCase().regex(catalog.CURRENCY);

// ---- what can be bought ----

exports.offers = handler(async (req, res) => sendSuccess(req, res, { plans: await catalog.offers(), payments_on: await billing.enabled(), pass_providers: pass.offered() }));

/** The one price for a request, or a clear reason there is not one. Plan ids are the catalog's; legacy fixed plan ids are a fallback for older set-ups. */
const pickPrice = async ({ plan, interval, currency, country = null }) => {
    const { plans: all } = await catalog.load();
    const p = all[plan];
    if (!p || !p.active) throw new AppError('VALIDATION_ERROR', 'That plan is not available.', 400);
    const rows = await catalog.prices({ plan_id: plan, interval, active: true });
    const sellable = rows.filter((r) => r.provider_plan_id);
    // Some currencies are sold only in their own country (rupees in India).
    const usable = sellable.filter((r) => region.allowed(r.currency, country));
    if (currency && !region.allowed(currency, country)) throw new AppError('CURRENCY_NOT_AVAILABLE', `${currency} prices are not available in your country. Choose another currency.`, 400);
    if (sellable.length && !usable.length) throw new AppError('CURRENCY_NOT_AVAILABLE', 'This plan is not priced for your country yet.', 400);
    if (!rows.length && interval === 'month' && billing.legacyPlanId(plan) && !currency) return { plan: p, legacy: true, providerPlanId: billing.legacyPlanId(plan) };
    if (!usable.length) throw new AppError('UNAVAILABLE', interval === 'year' ? 'Annual billing is not available for this plan yet.' : 'This plan is not available to buy yet.', 503);
    const row = currency ? usable.find((r) => r.currency === currency) : usable.length === 1 ? usable[0] : null;
    if (!row) throw new AppError('VALIDATION_ERROR', currency ? `This plan is not priced in ${currency}.` : `Choose a currency: ${usable.map((r) => r.currency).join(', ')}.`, 400);
    return { plan: p, price: row, providerPlanId: row.provider_plan_id };
};

const liveSub = async (userId) => {
    const sub = await db.MediaResearchSubscription.findByPk(userId);
    return sub && LIVE.includes(sub.status) && sub.provider === 'razorpay' && sub.provider_ref ? sub : null;
};

const choice = z.object({ plan: z.string().trim().min(1).max(20), interval: z.enum(catalog.INTERVALS).default('month'), currency: currencyCode.optional(), coupon_code: z.string().trim().min(3).max(40).optional() });

exports.checkout = handler(async (req, res) => {
    if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first.', 403);
    const d = parse(choice, req.body);
    if (!(await billing.enabled())) throw new AppError('UNAVAILABLE', 'Paid plans are not switched on yet', 503);
    const userId = me(req);
    if (await liveSub(userId)) throw new AppError('CONFLICT', 'You already have a paid plan. Use "change plan" to move between plans.', 409);
    if (livePass(await db.MediaResearchSubscription.findByPk(userId))) throw new AppError('CONFLICT', 'You have already paid for a period. You can start a renewing subscription when it ends.', 409);
    const target = await pickPrice({ ...d, country: await region.countryOfRequest(req) });
    const coupon = d.coupon_code ? await growth.checkoutCoupon({ userId, rawCode: d.coupon_code }) : null;
    const sub = await billing.createSubscription({ providerPlanId: target.providerPlanId, userId, planKey: target.plan.id, interval: d.interval, offerId: coupon?.provider_offer_id || null });
    // The plan stays as it is until the webhook confirms payment; this row only links the new subscription to the person.
    await db.MediaResearchSubscription.upsert({
        user_id: userId, plan: 'free', status: 'pending', provider: 'razorpay', provider_ref: sub.id, current_period_end: null,
        interval: d.interval, currency: target.price?.currency || null, amount_minor: target.price?.amount_minor ?? null, price_id: target.price?.id ?? null,
        cancel_at_period_end: false, pending_plan: target.plan.id, pending_price_id: null, coupon_id: coupon?.id ?? null, last_failed_at: null, failure_reason: null,
    });
    return sendSuccess(req, res, { url: sub.short_url, subscription: sub.id, discount_applied: Boolean(coupon) });
});

exports.change = handler(async (req, res) => {
    const d = parse(choice.omit({ coupon_code: true }), req.body);
    const sub = await liveSub(me(req));
    if (!sub || sub.status !== 'active') throw new AppError('NOT_FOUND', sub ? 'Your last payment did not go through. Update your payment method first.' : 'You have no paid subscription to change.', sub ? 409 : 404);
    const { plans: all } = await catalog.load();
    const from = all[sub.plan];
    const target = await pickPrice({ ...d, currency: d.currency || sub.currency || undefined });
    if (target.legacy) throw new AppError('UNAVAILABLE', 'Plan changes need priced plans.', 503);
    // The provider keeps one currency and billing cycle per subscription, so a different one is a new subscription: cancel, then buy again.
    if (target.price.currency !== sub.currency || d.interval !== sub.interval) throw new AppError('CONFLICT', 'You can change plan within the same currency and billing period. To switch period or currency, cancel and subscribe again after your period ends.', 409);
    if (target.plan.id === sub.plan) throw new AppError('CONFLICT', `You are already on ${from?.name || sub.plan}.`, 409);
    const kind = catalog.changeKind(from?.rank ?? 0, target.plan.rank);
    await billing.changePlan(sub.provider_ref, target.providerPlanId, kind === 'upgrade' ? 'now' : 'cycle_end');
    // The new plan is recorded when the provider confirms (the webhook carries its plan id); until then nothing about access changes.
    await sub.update({ pending_plan: target.plan.id, pending_price_id: target.price.id });
    return sendSuccess(req, res, { kind, effective: kind === 'upgrade' ? 'now' : 'at the end of your current period', plan: target.plan.id });
});

exports.cancel = handler(async (req, res) => {
    const sub = await liveSub(me(req));
    if (!sub || sub.status !== 'active') throw new AppError('NOT_FOUND', 'You have no paid subscription to cancel.', 404);
    await billing.cancelAtPeriodEnd(sub.provider_ref);
    await sub.update({ cancel_at_period_end: true });
    return sendSuccess(req, res, { cancelling: true, period_end: sub.current_period_end });
});

const paymentView = (p) => ({
    id: p.id, status: p.status, amount_minor: Number(p.amount_minor), currency: p.currency, plan: p.plan, interval: p.interval,
    failure_reason: p.failure_reason, occurred_at: p.occurred_at, receipt: p.invoice_ref || p.provider_payment_id,
});
exports.history = handler(async (req, res) => {
    const rows = await db.MediaResearchSubPayment.findAll({ where: { user_id: me(req) }, order: [['occurred_at', 'DESC']], limit: 100 });
    return sendSuccess(req, res, rows.map(paymentView));
});

/** The billing part of GET /plan. */
exports.summary = async (userId, p) => {
    const sub = await db.MediaResearchSubscription.findByPk(userId);
    const { plans: all } = await catalog.load();
    const paid = sub && LIVE.includes(sub.status) && p.via === null && p.id !== 'free';
    return {
        status: paid ? sub.status : (sub && sub.status === 'pending' ? 'pending' : 'none'),
        provider: paid ? sub.provider : null, once: Boolean(paid && pass.PROVIDERS.includes(sub.provider)), interval: paid ? sub.interval : null, currency: paid ? sub.currency : null, amount_minor: paid ? sub.amount_minor : null,
        cancelling: Boolean(paid && sub.cancel_at_period_end && !pass.PROVIDERS.includes(sub.provider)), past_due: Boolean(paid && sub.status === 'past_due'),
        failure_reason: paid && sub.status === 'past_due' ? sub.failure_reason : null,
        next_plan: paid && sub.pending_plan && sub.pending_plan !== sub.plan ? (all[sub.pending_plan]?.name || sub.pending_plan) : null,
    };
};

// ---- the webhook ----

const toDate = (sec) => (sec ? new Date(Number(sec) * 1000) : null);

/** Which catalog plan and price a provider plan id belongs to (or the older fixed ids). */
const resolveProviderPlan = async (providerPlanId, notesPlan) => {
    if (providerPlanId) {
        const price = await db.MediaResearchPlanPrice.findOne({ where: { provider_plan_id: providerPlanId } });
        if (price) return { plan: price.plan_id, price };
        const legacy = billing.cfg().planIds;
        for (const [key, id] of Object.entries(legacy)) if (id && id === providerPlanId) return { plan: key, price: null };
    }
    return notesPlan ? { plan: notesPlan, price: null } : null;
};

const recordPayment = async ({ userId, sub, payment, status, planKey, interval }) => {
    if (!payment?.id) return;
    const when = toDate(payment.created_at) || new Date();
    const fields = {
        user_id: userId, provider_ref: sub?.provider_ref || null, invoice_ref: payment.invoice_id || null, status,
        amount_minor: Number(payment.amount) || 0, currency: String(payment.currency || sub?.currency || 'INR').toUpperCase(), plan: planKey || sub?.plan || null,
        interval: interval || sub?.interval || null, international: typeof payment.international === 'boolean' ? payment.international : null, failure_reason: status === 'failed' ? String(payment.error_description || payment.error_reason || 'The payment was declined').slice(0, 200) : null, occurred_at: when,
    };
    const [row, fresh] = await db.MediaResearchSubPayment.findOrCreate({ where: { provider_payment_id: payment.id }, defaults: { provider_payment_id: payment.id, ...fields } });
    // A failed attempt can later be recorded as captured (same payment id); never the other way round.
    if (!fresh && row.status === 'failed' && status === 'captured') await row.update(fields);
};

/** Applies one verified provider event. Exported so it can be tested without HTTP. */
const applyEvent = async (event) => {
    const entity = event.payload?.subscription?.entity;
    const payment = event.payload?.payment?.entity;
    const name = event.event;
    let sub = null;
    const ref = entity?.id || payment?.subscription_id || null;
    if (ref) sub = await db.MediaResearchSubscription.findOne({ where: { provider_ref: ref } });
    // Not ours by reference: only a person with nothing live may be adopted through the signed notes, so an abandoned old checkout cannot overwrite a live plan.
    if (!sub && entity?.notes?.user_id) {
        const mine = await db.MediaResearchSubscription.findByPk(String(entity.notes.user_id));
        if (!mine || !LIVE.includes(mine.status)) sub = mine || db.MediaResearchSubscription.build({ user_id: String(entity.notes.user_id), plan: 'free', status: 'pending', provider: 'razorpay' });
        else return { ignored: 'superseded' };
    }
    if (!sub) return { ignored: 'unknown' };
    const userId = sub.user_id;

    if (name === 'payment.failed') {
        await recordPayment({ userId, sub, payment, status: 'failed' });
        if (sub.provider_ref) await db.MediaResearchSubscription.update({ last_failed_at: new Date(), failure_reason: String(payment?.error_description || 'The payment was declined').slice(0, 200) }, { where: { user_id: userId } });
        return { recorded: 'failed' };
    }
    // "updated" is sent when a plan change is made; it counts only while the subscription is active.
    const read = name === 'subscription.updated' ? (entity?.status === 'active' ? { status: 'active' } : null) : catalog.reading(name);
    if (!entity || !read) return { ignored: name };

    let resolved = await resolveProviderPlan(entity.plan_id, entity.notes?.plan);
    // A provider plan staff have since replaced (a price change) no longer maps to a price: renewals keep what the person signed up for.
    if (!resolved) {
        const keep = sub.pending_plan && sub.pending_plan !== 'free' ? sub.pending_plan : sub.plan !== 'free' ? sub.plan : null;
        if (keep) resolved = { plan: keep, price: sub.price_id ? await db.MediaResearchPlanPrice.findByPk(sub.price_id) : null };
    }
    const changes = { provider: 'razorpay', provider_ref: entity.id };
    if (read.status === 'active') {
        if (!resolved || !(await plans.catalog()).plans[resolved.plan]) return { ignored: 'unknown plan' };
        Object.assign(changes, { plan: resolved.plan, status: 'active', last_failed_at: null, failure_reason: null, pending_plan: null, pending_price_id: null });
        if (entity.current_end) changes.current_period_end = toDate(entity.current_end);
        if (resolved.price && resolved.price.provider_plan_id === entity.plan_id) Object.assign(changes, { price_id: resolved.price.id, interval: resolved.price.interval, currency: resolved.price.currency, amount_minor: resolved.price.amount_minor });
        // A scheduled downgrade is not applied until the provider reports the new plan; until then pending_plan stays what it was.
        if (sub.pending_plan && sub.pending_plan !== resolved.plan) Object.assign(changes, { pending_plan: sub.pending_plan, pending_price_id: sub.pending_price_id });
        if (name === 'subscription.charged' && payment) await recordPayment({ userId, sub, payment, status: 'captured', planKey: resolved.plan, interval: changes.interval });
    } else if (read.status === 'past_due') {
        if (sub.status !== 'active') return { ignored: 'not active' };
        Object.assign(changes, { status: 'past_due', last_failed_at: new Date() });
    } else {
        Object.assign(changes, { status: 'ended', cancel_at_period_end: false, pending_plan: null, pending_price_id: null });
    }
    await db.MediaResearchSubscription.upsert({ ...sub.get({ plain: true }), ...changes, user_id: userId });
    if (read.status === 'active' && sub.coupon_id) await growth.settleCheckoutCoupon({ userId, couponId: sub.coupon_id });
    return { applied: name };
};
exports.applyEvent = applyEvent;

/** Razorpay's webhook. The signature covers the exact bytes, so the raw body is used. Valid events are applied once. */
exports.webhook = async (req, res) => {
    try {
        const raw = req.rawBody;
        if (!raw || !(await billing.verifyWebhook(raw, req.headers['x-razorpay-signature']))) return res.status(400).json({ success: false, error: { code: 'BAD_SIGNATURE', message: 'Signature not valid' } });
        const event = JSON.parse(raw.toString('utf8'));
        // The event-id header is not covered by the signature, so the signed bytes are remembered too: a captured body sent again under a new id is still a duplicate.
        const ids = [`body:${crypto.createHash('sha256').update(raw).digest('hex')}`, String(req.headers['x-razorpay-event-id'] || '').slice(0, 80)].filter(Boolean);
        const markers = [];
        const forget = () => Promise.all(markers.map((m) => m.destroy().catch(() => null)));
        for (const eventId of ids) {
            const [row, fresh] = await db.MediaResearchBillingEvent.findOrCreate({ where: { event_id: eventId }, defaults: { event_id: eventId, type: String(event.event).slice(0, 60) } });
            if (!fresh) { await forget(); return res.json({ success: true, duplicate: true }); }
            markers.push(row);
        }
        try { await applyEvent(event); } catch (err) { await forget(); throw err; } // so Razorpay's retry is not mistaken for a duplicate
        return res.json({ success: true });
    } catch (err) {
        console.error('[BaalvionMedia] billing webhook:', err.message);
        return res.status(500).json({ success: false }); // a failure on our side asks Razorpay to send it again
    }
};

// ---- staff: catalog, prices, subscriptions, payments ----

const recommendedPlan = async () => (await db.MediaResearchSetting.findByPk('recommended_plan'))?.value ?? null;
const planView = (p, recommended) => ({ id: p.id, name: p.name, rank: p.rank, active: p.active, highlights: p.highlights, limits: p.limits, recommended: p.id === recommended });
const priceView = (x) => ({ id: x.id, plan_id: x.plan_id, interval: x.interval, currency: x.currency, amount_minor: x.amount_minor, active: x.active, synced: Boolean(x.provider_plan_id), provider_plan_id: x.provider_plan_id });

exports.staffCatalog = handler(async (req, res) => {
    const rows = await db.MediaResearchPlan.findAll({ order: [['rank', 'ASC']] });
    const recommended = await recommendedPlan();
    return sendSuccess(req, res, { plans: rows.map((p) => planView(p, recommended)), prices: (await catalog.prices()).map(priceView), payments_configured: await billing.configured() });
});

exports.staffUpdatePlan = handler(async (req, res) => {
    const id = parse(z.string().trim().min(1).max(20), req.params.id);
    const d = parse(z.object({ name: z.string().trim().min(2).max(40).optional(), active: z.boolean().optional(), highlights: z.array(z.string().trim().min(1).max(120)).max(10).optional(), limits: z.record(z.any()).optional(), recommended: z.boolean().optional() }).strict(), req.body);
    const plan = await db.MediaResearchPlan.findByPk(id);
    if (!plan) throw notFound('Plan');
    const patch = { ...d };
    if (d.limits) { const c = catalog.cleanLimits(d.limits); if (!c.ok) throw new AppError('VALIDATION_ERROR', c.error, 400); patch.limits = c.limits; }
    const { recommended, ...fields } = patch;
    const was = await recommendedPlan();
    const before = planView(plan, was);
    await plan.update(fields);
    // Only one plan is recommended at a time: marking one moves the mark.
    if (recommended === true) await db.MediaResearchSetting.upsert({ key: 'recommended_plan', value: id, updated_by: me(req) });
    else if (recommended === false && was === id) await db.MediaResearchSetting.destroy({ where: { key: 'recommended_plan' } });
    catalog.invalidate();
    const after = planView(plan, await recommendedPlan());
    await audit.record(req, { action: 'research.plan_catalog_changed', targetType: 'research_plan', targetId: id, before, after });
    return sendSuccess(req, res, after);
});

/** Makes the provider plan for a price (they cannot be edited, so a new amount is a new provider plan). Returns an error text instead of throwing, so the price is still saved. */
const sync = async (price, planName) => {
    if (price.provider_plan_id) return null;
    if (!(await billing.configured())) return 'Payments are not configured, so this price cannot be sold yet.';
    try {
        const made = await billing.createProviderPlan({ name: `${planName} (${price.interval === 'year' ? 'yearly' : 'monthly'}, ${price.currency})`, interval: price.interval, currency: price.currency, amountMinor: price.amount_minor });
        await price.update({ provider_plan_id: made.id });
        return null;
    } catch (err) { return err.message || 'Could not reach the payment service.'; }
};

exports.staffSetPrice = handler(async (req, res) => {
    const d = parse(z.object({
        plan_id: z.string().trim().min(1).max(20), interval: z.enum(catalog.INTERVALS), currency: currencyCode,
        amount_minor: z.number().int().min(100).max(100_000_000), active: z.boolean().default(true),
    }).strict(), req.body);
    const plan = await db.MediaResearchPlan.findByPk(d.plan_id);
    if (!plan) throw notFound('Plan');
    const existing = await db.MediaResearchPlanPrice.findOne({ where: { plan_id: d.plan_id, interval: d.interval, currency: d.currency } });
    let price;
    if (existing) {
        const before = priceView(existing);
        // A changed amount invalidates the old provider plan for new sign-ups. People already subscribed keep what they agreed to.
        await existing.update({ amount_minor: d.amount_minor, active: d.active, ...(existing.amount_minor !== d.amount_minor ? { provider_plan_id: null } : {}) });
        price = existing;
        await audit.record(req, { action: 'research.price_changed', targetType: 'research_price', targetId: String(price.id), before, after: priceView(price) });
    } else {
        price = await db.MediaResearchPlanPrice.create({ plan_id: d.plan_id, interval: d.interval, currency: d.currency, amount_minor: d.amount_minor, active: d.active });
        await audit.record(req, { action: 'research.price_created', targetType: 'research_price', targetId: String(price.id), after: priceView(price) });
    }
    const sync_error = await sync(price, plan.name);
    return sendSuccess(req, res, { ...priceView(price), sync_error }, existing ? 200 : 201);
});

exports.staffSyncPrice = handler(async (req, res) => {
    const price = await db.MediaResearchPlanPrice.findByPk(idOf(req));
    if (!price) throw notFound('Price');
    const plan = await db.MediaResearchPlan.findByPk(price.plan_id);
    const sync_error = await sync(price, plan.name);
    return sendSuccess(req, res, { ...priceView(price), sync_error });
});

exports.staffSetPriceActive = handler(async (req, res) => {
    const { active } = parse(z.object({ active: z.boolean() }), req.body);
    const price = await db.MediaResearchPlanPrice.findByPk(idOf(req));
    if (!price) throw notFound('Price');
    await price.update({ active });
    await audit.record(req, { action: active ? 'research.price_enabled' : 'research.price_disabled', targetType: 'research_price', targetId: String(price.id) });
    return sendSuccess(req, res, priceView(price));
});

exports.staffCouponOffer = handler(async (req, res) => {
    const { provider_offer_id } = parse(z.object({ provider_offer_id: z.string().trim().regex(/^offer_[A-Za-z0-9]{6,40}$/).nullable() }).strict(), req.body);
    const coupon = await db.MediaResearchCoupon.findByPk(idOf(req));
    if (!coupon) throw notFound('Coupon');
    if (coupon.kind === 'free_days') throw new AppError('VALIDATION_ERROR', 'Free-days codes do not use an offer.', 400);
    await coupon.update({ provider_offer_id });
    await audit.record(req, { action: 'research.coupon_offer_set', targetType: 'research_coupon', targetId: String(coupon.id), after: { provider_offer_id } });
    return sendSuccess(req, res, { id: coupon.id, provider_offer_id });
});

exports.staffSubscriptions = handler(async (req, res) => {
    const status = ['pending', 'active', 'past_due', 'ended'].includes(String(req.query.status)) ? String(req.query.status) : null;
    const rows = await db.MediaResearchSubscription.findAll({ where: { provider: PAYERS, ...(status ? { status } : {}) }, order: [['updated_at', 'DESC']], limit: 200 });
    return sendSuccess(req, res, rows.map((s) => ({
        user_id: s.user_id, plan: s.plan, status: s.status, provider: s.provider, interval: s.interval, currency: s.currency, amount_minor: s.amount_minor, period_end: s.current_period_end,
        cancelling: s.cancel_at_period_end, next_plan: s.pending_plan, last_failed_at: s.last_failed_at, failure_reason: s.failure_reason,
    })));
});

exports.staffPayments = handler(async (req, res) => {
    const where = {};
    if (req.query.user_id) where.user_id = String(req.query.user_id).replace(/[^\w.@-]/g, '').slice(0, 64);
    if (['captured', 'failed', 'refunded'].includes(String(req.query.status))) where.status = String(req.query.status);
    const rows = await db.MediaResearchSubPayment.findAll({ where, order: [['occurred_at', 'DESC']], limit: 200 });
    return sendSuccess(req, res, rows.map((p) => ({ ...paymentView(p), user_id: p.user_id })));
});

/** What has been collected, per currency, from the payments Baalvion has recorded. Never summed across currencies. */
exports.staffRevenue = handler(async (req, res) => {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const [rows] = await db.sequelize.query(
        `SELECT currency, status, count(*)::int AS payments, COALESCE(sum(amount_minor), 0)::bigint AS minor
           FROM brand.media_research_subscription_payments WHERE occurred_at >= :since GROUP BY currency, status ORDER BY currency, status`, { replacements: { since } });
    const [subs] = await db.sequelize.query("SELECT plan, status, count(*)::int AS n FROM brand.media_research_subscriptions WHERE provider IN (:payers) AND status <> 'ended' GROUP BY plan, status ORDER BY plan", { replacements: { payers: PAYERS } });
    return sendSuccess(req, res, { last_30_days: rows.map((r) => ({ ...r, minor: Number(r.minor) })), subscriptions: subs, note: 'Amounts are in each currency\'s smallest unit and are never added across currencies.' });
});

// ---- countries ----

/** Where the visitor appears to be, and which currencies are not sold there. Public: the pricing page asks before sign-in. */
exports.region = handler(async (req, res) => {
    const country = await region.countryOfRequest(req);
    res.set('Cache-Control', 'no-store');
    return sendSuccess(req, res, { country, closed: region.closedTo(country) });
});

/** People, applications and money by country, for deciding where to market. Money stays in its own currency. */
exports.staffCountries = handler(async (req, res) => {
    const d = parse(z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }), req.query);
    const since = new Date(Date.now() - d.days * 86_400_000);
    const ask = async (sql) => (await db.sequelize.query(sql, { replacements: { since } }))[0];
    const [people, applied, subs, money, abroad, lookupReady] = await Promise.all([
        ask(`SELECT country, count(*)::int AS people, count(*) FILTER (WHERE first_seen_at >= :since)::int AS new_people
               FROM brand.media_research_user_regions GROUP BY country`),
        ask(`SELECT country, count(*)::int AS applications FROM brand.media_research_access WHERE country IS NOT NULL AND submitted_at >= :since GROUP BY country`),
        ask(`SELECT r.country, count(*) FILTER (WHERE s.status = 'pending')::int AS started_checkout, count(*) FILTER (WHERE s.status IN ('active', 'past_due'))::int AS paying
               FROM brand.media_research_subscriptions s LEFT JOIN brand.media_research_user_regions r ON r.user_id = s.user_id
              WHERE s.provider IN ('razorpay', 'payu', 'cashfree') GROUP BY r.country`),
        ask(`SELECT r.country, p.currency, count(*)::int AS payments, sum(p.amount_minor)::bigint AS minor
               FROM brand.media_research_subscription_payments p LEFT JOIN brand.media_research_user_regions r ON r.user_id = p.user_id
              WHERE p.status = 'captured' AND p.occurred_at >= :since GROUP BY r.country, p.currency ORDER BY p.currency`),
        ask(`SELECT p.user_id, p.provider_payment_id, p.currency, p.amount_minor, p.occurred_at, r.country
               FROM brand.media_research_subscription_payments p LEFT JOIN brand.media_research_user_regions r ON r.user_id = p.user_id
              WHERE p.international AND p.status = 'captured' AND p.occurred_at >= :since ORDER BY p.occurred_at DESC LIMIT 200`),
        region.ready(),
    ]);
    const rows = new Map();
    const at = (country) => {
        const key = country || null;
        if (!rows.has(key)) rows.set(key, { country: key, people: 0, new_people: 0, applications: 0, started_checkout: 0, paying: 0, revenue: [] });
        return rows.get(key);
    };
    for (const x of people) Object.assign(at(x.country), { people: x.people, new_people: x.new_people });
    for (const x of applied) at(x.country).applications = x.applications;
    for (const x of subs) Object.assign(at(x.country), { started_checkout: x.started_checkout, paying: x.paying });
    for (const x of money) at(x.country).revenue.push({ currency: x.currency, payments: x.payments, minor: Number(x.minor) });
    const rules = region.rules();
    return sendSuccess(req, res, {
        days: d.days, lookup_ready: lookupReady,
        countries: [...rows.values()].sort((a, b) => b.paying - a.paying || b.people - a.people || b.applications - a.applications),
        // Rupee (and other home-country) money that came from a card issued elsewhere: worth a look, nothing is cancelled automatically.
        foreign_cards: abroad.filter((x) => rules[x.currency]).map((x) => ({ ...x, amount_minor: Number(x.amount_minor) })),
    });
});
