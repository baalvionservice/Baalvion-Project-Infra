'use strict';
// Card payments through Razorpay: Payment Links for one-time purchases and campaign prices, Subscriptions
// for plans that renew monthly. The payment pages are Razorpay's, so card details never touch this
// service. Off until keys are set.
const crypto = require('crypto');
const config = require('../config');
const { one, tx, fail, found, audit, notify } = require('../lib/core');
const { peopleOf } = require('../lib/brands');
const invoices = require('./invoices');
const bankpayouts = require('./bankpayouts');
const offers = require('./offers');
const affiliates = require('./affiliates');
const { yearlyPrice } = require('../lib/money');

const yearly = (plan) => yearlyPrice(plan.price_minor, config.yearlyDiscountPercent);

const enabled = () => Boolean(config.razorpay.keyId && config.razorpay.keySecret);

const signatureOk = (secret, payload, given) => {
  if (!secret || typeof given !== 'string') return false;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
};

async function checkout(actor, brand, planId) {
  if (!enabled()) fail(503, 'PAYMENTS_OFF', 'Card payments are not open yet. Contact us to pay by bank transfer.');
  const plan = found(await one('SELECT * FROM ctmarket.plans WHERE id=$1 AND active', [planId]), 'Plan');
  // A top-up pack is for a company that already has a monthly plan running.
  if (plan.kind !== 'pack') fail(409, 'NOT_A_PACK', 'Choose a monthly plan to subscribe');
  const running = await current(brand.id);
  if (!running || running.status !== 'active') fail(409, 'NEEDS_PLAN', 'Credit packs are for companies on a monthly plan');
  const order = await one(
    'INSERT INTO ctmarket.orders (brand_id, plan_id, amount_minor, currency, credits) VALUES ($1,$2,$3,$4,$5) RETURNING *',
    [brand.id, plan.id, plan.price_minor, plan.currency, plan.credits]);
  return paymentLink(actor, order, `Control The Market: ${plan.name} (${plan.credits} credits)`);
}

/** Pays an accepted direct offer: the creator fee plus our fee, in one payment. */
async function checkoutOffer(actor, brand, offerId) {
  if (!enabled()) fail(503, 'PAYMENTS_OFF', 'Card payments are not open yet. Contact us to pay by bank transfer.');
  const o = offers.shape(found(await one('SELECT * FROM ctmarket.offers WHERE id=$1 AND brand_id=$2', [offerId, brand.id]), 'Offer'));
  if (o.status !== 'accepted') fail(409, 'STATE', 'This offer is not waiting for payment');
  const order = await one(
    "INSERT INTO ctmarket.orders (brand_id, offer_id, amount_minor, currency, credits) VALUES ($1,$2,$3,'INR',0) RETURNING *",
    [brand.id, o.id, o.total_paise]);
  return paymentLink(actor, order, `Control The Market: creator offer ${o.title}`.slice(0, 200));
}

/** Pays what is still owed on an approved campaign price. */
async function checkoutCampaign(actor, brand, campaignId) {
  if (!enabled()) fail(503, 'PAYMENTS_OFF', 'Card payments are not open yet. Contact us to pay by bank transfer.');
  const c = found(await one('SELECT * FROM ctmarket.campaigns WHERE id=$1 AND brand_id=$2', [campaignId, brand.id]), 'Campaign');
  if (!c.brand_approved_at || !['priced', 'funded', 'active', 'paused'].includes(c.status)) fail(409, 'STATE', 'Approve the price first');
  const due = c.creator_pool_paise + c.service_fee_paise + c.operations_paise - c.funded_paise;
  if (due <= 0) fail(409, 'PAID', 'This campaign is already paid');
  const order = await one(
    "INSERT INTO ctmarket.orders (brand_id, campaign_id, amount_minor, currency, credits) VALUES ($1,$2,$3,'INR',0) RETURNING *",
    [brand.id, c.id, due]);
  return paymentLink(actor, order, `Control The Market: campaign ${c.title}`.slice(0, 200));
}

async function gateway(path, body) {
  const res = await fetch(`${config.razorpay.apiBase}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64')}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.id) fail(502, 'GATEWAY', 'The payment provider did not accept the request');
  return json;
}

async function paymentLink(actor, order, description) {
  const link = await gateway('/payment_links', {
    amount: order.amount_minor, currency: order.currency, reference_id: `ctm-order-${order.id}`, description,
    callback_url: `${config.siteUrl}/api/public/payments/return`, callback_method: 'get',
  });
  if (!link.short_url) fail(502, 'GATEWAY', 'The payment provider did not accept the request');
  await one('UPDATE ctmarket.orders SET provider_link_id=$2 WHERE id=$1 RETURNING id', [order.id, link.id]);
  await audit({ q: one }, actor, 'order.created', `order:${order.id}`, { amount_minor: order.amount_minor, currency: order.currency });
  return { url: link.short_url };
}

/** Money for a campaign goes into its ledger, the same as a receipt recorded by finance. */
async function fundCampaign(db, order, paymentId) {
  const c = await db.one('SELECT * FROM ctmarket.campaigns WHERE id=$1 FOR UPDATE', [order.campaign_id]);
  await db.q(
    "INSERT INTO ctmarket.funding_entries (campaign_id, kind, amount_paise, method, reference, status, recorded_by) VALUES ($1,'receipt',$2,'gateway',$3,'approved','razorpay')",
    [c.id, order.amount_minor, paymentId || order.provider_link_id]);
  await db.q(
    "UPDATE ctmarket.campaigns SET funded_paise=funded_paise+$2, status=CASE WHEN status='priced' AND funded_paise+$2 >= activation_minimum_paise THEN 'funded' ELSE status END WHERE id=$1",
    [c.id, order.amount_minor]);
}

/** Adds the credits once, however many times the provider tells us about the payment. */
async function settle(linkId, paymentId) {
  return tx(async (db) => {
    const order = await db.one('SELECT * FROM ctmarket.orders WHERE provider_link_id=$1 FOR UPDATE', [linkId]);
    if (!order || order.status === 'paid') return false;
    await db.q("UPDATE ctmarket.orders SET status='paid', provider_payment_id=$2, paid_at=now() WHERE id=$1", [order.id, paymentId]);
    if (order.offer_id) await offers.cardPaid(db, order, paymentId);
    else if (order.campaign_id) await fundCampaign(db, order, paymentId);
    else {
      await db.q('INSERT INTO ctmarket.credit_entries (brand_id, credits, reason, reference) VALUES ($1,$2,$3,$4)',
        [order.brand_id, order.credits, 'Plan purchase', `order:${order.id}`]);
    }
    if (order.currency === 'INR') {
      await invoices.issue(db, { source: `order:${order.id}`, brandId: order.brand_id, totalPaise: order.amount_minor,
        description: order.offer_id ? `Creator offer #${order.offer_id}` : order.campaign_id ? `Creator campaign #${order.campaign_id}` : `Video version credits (${order.credits})` });
    }
    for (const userId of order.offer_id ? [] : await peopleOf(db, order.brand_id)) {
      await notify(db, userId, 'Payment received', order.campaign_id ? 'Your campaign payment is received.' : `${order.credits} credits added.`);
    }
    await audit(db, 'razorpay', 'order.paid', `order:${order.id}`, { payment: paymentId });
    return true;
  });
}

/** The browser coming back from the payment page. The signature proves the details came from Razorpay. */
async function fromReturn(query) {
  const fields = ['razorpay_payment_link_id', 'razorpay_payment_link_reference_id', 'razorpay_payment_link_status', 'razorpay_payment_id'];
  const payload = fields.map((f) => String(query[f] ?? '')).join('|');
  if (!signatureOk(config.razorpay.keySecret, payload, query.razorpay_signature)) return false;
  if (query.razorpay_payment_link_status !== 'paid') return false;
  await settle(query.razorpay_payment_link_id, query.razorpay_payment_id);
  return true;
}

// ---- Plans that renew every month ----
const LIVE = "('created','active','halted')";
const current = async (brandId) => {
  const row = await one(
    `SELECT s.*, p.name, p.price_minor, p.currency, p.credits FROM ctmarket.subscriptions s JOIN ctmarket.plans p ON p.id=s.plan_id
     WHERE s.brand_id=$1 AND s.status IN ${LIVE} ORDER BY s.id DESC LIMIT 1`, [brandId]);
  // What each payment costs, and what it adds, for the way this company pays.
  return row && { ...row, amount_minor: row.billing_interval === 'year' ? yearly(row) : row.price_minor, credits_per_payment: row.billing_interval === 'year' ? row.credits * 12 : row.credits };
};

async function subscribe(actor, brand, planId, interval = 'month') {
  if (!enabled()) fail(503, 'PAYMENTS_OFF', 'Card payments are not open yet. Contact us to pay by bank transfer.');
  const running = await current(brand.id);
  if (running && running.status !== 'created') fail(409, 'SUBSCRIBED', 'You already have a monthly plan. Cancel it first.');
  // A checkout that was never finished is replaced.
  if (running) await one("UPDATE ctmarket.subscriptions SET status='cancelled' WHERE id=$1 RETURNING id", [running.id]);
  const plan = found(await one('SELECT * FROM ctmarket.plans WHERE id=$1 AND active', [planId]), 'Plan');
  if (plan.kind !== 'monthly') fail(409, 'NOT_MONTHLY', 'That is a credit pack, not a monthly plan');
  const isYear = interval === 'year';
  // The gateway keeps one plan per price, so the yearly price has its own.
  let providerPlan = isYear ? plan.provider_plan_yearly_id : plan.provider_plan_id;
  if (!providerPlan) {
    providerPlan = (await gateway('/plans', {
      period: isYear ? 'yearly' : 'monthly', interval: 1,
      item: { name: `Control The Market: ${plan.name}${isYear ? ' (yearly)' : ''}`, amount: isYear ? yearly(plan) : plan.price_minor, currency: plan.currency },
    })).id;
    await one(`UPDATE ctmarket.plans SET ${isYear ? 'provider_plan_yearly_id' : 'provider_plan_id'}=$2 WHERE id=$1 RETURNING id`, [plan.id, providerPlan]);
  }
  const made = await gateway('/subscriptions', { plan_id: providerPlan, total_count: isYear ? 10 : 120, quantity: 1, customer_notify: 1 });
  if (!made.short_url) fail(502, 'GATEWAY', 'The payment provider did not accept the request');
  await one('INSERT INTO ctmarket.subscriptions (brand_id, plan_id, provider_id, billing_interval) VALUES ($1,$2,$3,$4) RETURNING id', [brand.id, plan.id, made.id, interval]);
  await audit({ q: one }, actor, 'subscription.started', `brand:${brand.id}`, { plan: plan.id, interval });
  return { url: made.short_url };
}

/** Stops renewal. A paid month runs to its end. */
async function unsubscribe(actor, brand) {
  if (!enabled()) fail(503, 'PAYMENTS_OFF', 'Card payments are not open yet');
  const running = found(await current(brand.id), 'Monthly plan');
  const atEnd = running.status === 'active';
  await gateway(`/subscriptions/${encodeURIComponent(running.provider_id)}/cancel`, { cancel_at_cycle_end: atEnd ? 1 : 0 });
  await one(atEnd ? 'UPDATE ctmarket.subscriptions SET cancel_at_end=true WHERE id=$1 RETURNING id' : "UPDATE ctmarket.subscriptions SET status='cancelled' WHERE id=$1 RETURNING id", [running.id]);
  await audit({ q: one }, actor, 'subscription.cancelled', `brand:${brand.id}`, { at_period_end: atEnd });
  return { at_period_end: atEnd };
}

const STATUS_OF = { 'subscription.activated': 'active', 'subscription.halted': 'halted', 'subscription.cancelled': 'cancelled', 'subscription.completed': 'completed' };

async function subscriptionEvent(name, event) {
  const entity = event.payload?.subscription?.entity;
  await tx(async (db) => {
    const sub = await db.one('SELECT * FROM ctmarket.subscriptions WHERE provider_id=$1 FOR UPDATE', [entity?.id]);
    if (!sub) return;
    const end = entity.current_end ? new Date(entity.current_end * 1000) : null;
    if (name === 'subscription.charged') {
      const payment = event.payload?.payment?.entity;
      const plan = await db.one('SELECT * FROM ctmarket.plans WHERE id=$1', [sub.plan_id]);
      const isYear = sub.billing_interval === 'year';
      const expected = isYear ? yearly(plan) : plan.price_minor;
      const credits = isYear ? plan.credits * 12 : plan.credits; // a year pays for twelve months of credits up front
      if (!payment?.id || payment.amount !== expected || payment.currency !== plan.currency) fail(409, 'AMOUNT', 'Amount does not match the plan');
      // The payment id can only add credits once, however often the event is repeated.
      const added = await db.one('INSERT INTO ctmarket.credit_entries (brand_id, credits, reason, reference) VALUES ($1,$2,$3,$4) ON CONFLICT (reference) DO NOTHING RETURNING id',
        [sub.brand_id, credits, isYear ? 'Yearly plan' : 'Monthly plan', `subscription-payment:${payment.id}`]);
      // A late repeat must not bring back a plan that has since been cancelled.
      if (!added) return;
      // The first paid month also brings the plan's welcome bonus, once.
      if (plan.bonus_credits > 0) {
        // Once per company, however many times it changes or restarts its plan.
        await db.q("INSERT INTO ctmarket.credit_entries (brand_id, credits, reason, reference) SELECT $1,$2,'First month bonus',$3 WHERE NOT EXISTS (SELECT 1 FROM ctmarket.credit_entries WHERE brand_id=$1 AND reason='First month bonus') ON CONFLICT (reference) DO NOTHING", [sub.brand_id, plan.bonus_credits, `subscription-bonus:${sub.id}`]);
      }
      // Only a company's first monthly payment earns its affiliate anything. A yearly payment does not.
      // For a dollar plan, Razorpay sends the rupee value of the payment at its own rate (base_amount).
      const paise = plan.currency === 'INR' ? plan.price_minor : payment.base_currency === 'INR' ? Number(payment.base_amount) || 0 : 0;
      if (!isYear) await affiliates.firstPayment(db, sub.brand_id, payment.id, paise);
      else await audit(db, 'system', 'affiliate.skipped', `brand:${sub.brand_id}`, { reason: 'first payment is a yearly plan' });
      await db.q("UPDATE ctmarket.subscriptions SET status='active', current_end=coalesce($2,current_end) WHERE id=$1", [sub.id, end]);
      if (plan.currency === 'INR') {
        await invoices.issue(db, { source: `subscription-payment:${payment.id}`, brandId: sub.brand_id, totalPaise: expected, description: `${isYear ? 'Yearly' : 'Monthly'} plan: ${plan.name} (${credits} credits)` });
      }
      for (const userId of await peopleOf(db, sub.brand_id)) await notify(db, userId, isYear ? 'Yearly plan paid' : 'Monthly plan paid', `${credits} credits added.`);
      await audit(db, 'razorpay', 'subscription.charged', `brand:${sub.brand_id}`, { payment: payment.id });
    } else if (STATUS_OF[name] && !['cancelled', 'completed'].includes(sub.status)) {
      await db.q('UPDATE ctmarket.subscriptions SET status=$2, current_end=coalesce($3,current_end) WHERE id=$1', [sub.id, STATUS_OF[name], end]);
      if (name === 'subscription.halted') {
        for (const userId of await peopleOf(db, sub.brand_id)) await notify(db, userId, 'Monthly plan stopped', 'The payment did not go through. Check your card or start the plan again.');
      }
    }
  });
}

/** Both payment and payout events arrive signed; each has its own secret. */
async function fromWebhook(raw, signature) {
  const paymentOk = signatureOk(config.razorpay.webhookSecret, raw, signature);
  if (!paymentOk && !signatureOk(config.razorpayx.webhookSecret, raw, signature)) fail(401, 'SIGNATURE', 'Bad signature');
  const event = JSON.parse(raw.toString('utf8'));
  const name = String(event.event || '');
  if (name.startsWith('payout.')) {
    if (signatureOk(config.razorpayx.webhookSecret, raw, signature)) await bankpayouts.fromEvent(event.payload?.payout?.entity);
    return;
  }
  if (!paymentOk) return;
  if (name.startsWith('subscription.')) return subscriptionEvent(name, event);
  if (name !== 'payment_link.paid') return;
  const link = event.payload?.payment_link?.entity;
  const order = await one('SELECT amount_minor, currency FROM ctmarket.orders WHERE provider_link_id=$1', [link?.id]);
  if (!order) return;
  if (link.amount_paid !== order.amount_minor || link.currency !== order.currency) fail(409, 'AMOUNT', 'Amount does not match the order');
  await settle(link.id, event.payload?.payment?.entity?.id ?? null);
}

module.exports = { enabled, checkout, checkoutOffer, checkoutCampaign, subscribe, unsubscribe, current, fromReturn, fromWebhook, signatureOk };
