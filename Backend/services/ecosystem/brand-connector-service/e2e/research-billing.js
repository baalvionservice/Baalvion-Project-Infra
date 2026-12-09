// Subscriptions and billing: catalog, prices in several currencies, monthly and annual checkout, plan changes, failed payments, cancelling,
// discount codes, payment history and staff controls. A STAND-IN Razorpay is started here (nothing real is called). Start the service with
// RAZORPAY_KEY_ID=rzp_test_x RAZORPAY_KEY_SECRET=secret RAZORPAY_WEBHOOK_SECRET=whsec RAZORPAY_API_BASE=http://127.0.0.1:3997
// and NO RESEARCH_RAZORPAY_PLAN_* (this checks the catalog path; research-plans.js checks the older fixed ids). Fresh database.
const http = require('http');
const crypto = require('crypto');
const { token, call, expect, check, done } = require('./lib');

const BASE = process.env.BASE;
const seen = [];
let n = 0;
const fake = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const send = (code, d) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
    const b = body ? JSON.parse(body) : null;
    seen.push({ method: req.method, path: req.url, body: b });
    if (req.url === '/plans') return b.item.amount === 1313 ? send(400, { error: { description: 'rejected' } }) : send(200, { id: `plan_${++n}` });
    if (req.url === '/subscriptions') return send(200, { id: `sub_${++n}`, short_url: `https://rzp.io/i/${n}` });
    if (/^\/subscriptions\/\w+$/.test(req.url) && req.method === 'PATCH') return send(200, { id: req.url.split('/')[2], status: 'active' });
    if (/^\/subscriptions\/\w+\/cancel$/.test(req.url)) return send(200, { status: 'active' });
    return send(404, {});
  });
});

let evn = 0;
const hook = async (event, id = `ev${++evn}`, secret = 'whsec') => {
  const raw = JSON.stringify(event);
  const sig = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  const res = await fetch(`${BASE}/media/public/research/billing/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': sig, 'x-razorpay-event-id': id }, body: raw });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};
const inDays = (d) => Math.floor(Date.now() / 1000) + d * 86400;
const subEvent = (event, sub, planId, userId, extra = {}, payment) => ({ event, payload: { subscription: { entity: { id: sub, plan_id: planId, status: 'active', current_end: inDays(30), notes: { user_id: userId }, ...extra } }, ...(payment ? { payment: { entity: payment } } : {}) } });
const pay = (id, amount, currency, extra = {}) => ({ id, amount, currency, created_at: Math.floor(Date.now() / 1000), invoice_id: `inv_${id}`, ...extra });

(async () => {
  await new Promise((ok) => fake.listen(3997, '127.0.0.1', ok));
  const db = require('../models');
  const boss = token('boss', ['super_admin']);
  expect('add staff', await call(boss, 'POST', '/staff', { user_id: 'pm1', display_name: 'Manager', role: 'creator_manager' }), 201);
  const manager = token('pm1'); const anna = token('anna'); const ben = token('ben'); const carl = token('carl', ['member'], { email_verified: false }); const dora = token('dora');
  const me = '/media/me/research'; const st = '/media/staff/research'; const pub = '/media/public/research';
  const setting = (v) => call(manager, 'POST', `${st}/settings`, v);
  expect('no free trial interferes', await setting({ trial_days: 0 }), 200);
  const planOf = async (who) => (await call(who, 'GET', `${me}/plan`)).data;
  const price = (b) => call(manager, 'POST', `${st}/billing/prices`, b);

  // ---- catalog ----
  const o0 = expect('public offers', await call(null, 'GET', `${pub}/plans`), 200);
  check('five plans with Free being the default, four to buy, in rank order', o0.plans.map((p) => p.id).join() === 'starter,creator,premium,agency');
  check('no prices are invented: nothing can be bought yet', o0.plans.every((p) => p.prices.length === 0) && o0.payments_on === false);
  check('plans carry their limits', o0.plans[1].name === 'Creator Pro' && o0.plans[1].limits.saved === 200);
  expect('a member cannot read the catalog', await call(anna, 'GET', `${st}/billing/catalog`), 403);
  expect('staff read the catalog', await call(manager, 'GET', `${st}/billing/catalog`), 200);
  expect('checkout before any price', await call(anna, 'POST', `${me}/billing/checkout`, { plan: 'creator' }), 503);

  // ---- prices ----
  expect('a member cannot set a price', await call(anna, 'POST', `${st}/billing/prices`, { plan_id: 'creator', interval: 'month', currency: 'INR', amount_minor: 49900 }), 403);
  expect('price must be at least 1.00', await price({ plan_id: 'creator', interval: 'month', currency: 'INR', amount_minor: 50 }), 400);
  expect('currency must be 3 letters', await price({ plan_id: 'creator', interval: 'month', currency: 'RUPEE', amount_minor: 49900 }), 400);
  expect('interval must be month or year', await price({ plan_id: 'creator', interval: 'week', currency: 'INR', amount_minor: 49900 }), 400);
  expect('unknown plan', await price({ plan_id: 'gold', interval: 'month', currency: 'INR', amount_minor: 49900 }), 404);
  expect('Free cannot be priced', await price({ plan_id: 'free', interval: 'month', currency: 'INR', amount_minor: 49900 }), 404);
  const cm = expect('creator monthly INR', await price({ plan_id: 'creator', interval: 'month', currency: 'INR', amount_minor: 49900 }), 201);
  check('it was sent to the payment service as a monthly plan in that currency and amount', cm.synced && seen.some((s) => s.path === '/plans' && s.body.period === 'monthly' && s.body.item.amount === 49900 && s.body.item.currency === 'INR'));
  const cy = expect('creator yearly INR', await price({ plan_id: 'creator', interval: 'year', currency: 'INR', amount_minor: 499000 }), 201);
  check('yearly is its own price, sent as yearly', cy.synced && seen.some((s) => s.body?.period === 'yearly' && s.body.item.amount === 499000));
  const cu = expect('creator monthly USD', await price({ plan_id: 'creator', interval: 'month', currency: 'USD', amount_minor: 900 }), 201);
  const pm = expect('premium monthly INR', await price({ plan_id: 'premium', interval: 'month', currency: 'INR', amount_minor: 99900 }), 201);
  const py = expect('premium yearly INR', await price({ plan_id: 'premium', interval: 'year', currency: 'INR', amount_minor: 999000 }), 201);
  const am = expect('agency monthly INR', await price({ plan_id: 'agency', interval: 'month', currency: 'INR', amount_minor: 249900 }), 201);
  const sm = expect('starter monthly INR', await price({ plan_id: 'starter', interval: 'month', currency: 'INR', amount_minor: 19900 }), 201);
  const rej = expect('a price the payment service refuses is still saved', await price({ plan_id: 'starter', interval: 'year', currency: 'INR', amount_minor: 1313 }), 201);
  check('but is marked as not for sale, with the reason', rej.synced === false && /rejected/.test(rej.sync_error));
  check('and it is not buyable', (await call(null, 'GET', `${pub}/plans`)).data.plans.find((x) => x.id === 'starter').prices.find((x) => x.interval === 'year').buyable === false);
  expect('buying it is refused', await call(anna, 'POST', `${me}/billing/checkout`, { plan: 'starter', interval: 'year', currency: 'INR' }), 503);
  const fixed = expect('staff correct it', await price({ plan_id: 'starter', interval: 'year', currency: 'INR', amount_minor: 199000 }), 200);
  check('and now it can be sold', fixed.synced === true);
  const o1 = expect('offers now', await call(null, 'GET', `${pub}/plans`), 200);
  check('creator shows three prices (two currencies, two periods)', o1.plans.find((p) => p.id === 'creator').prices.length === 3 && o1.payments_on === true);
  check('prices are whole minor units and never converted', o1.plans.find((p) => p.id === 'creator').prices.some((p) => p.currency === 'USD' && p.amount_minor === 900));

  // ---- checkout ----
  expect('unverified cannot buy', await call(carl, 'POST', `${me}/billing/checkout`, { plan: 'creator', currency: 'INR' }), 403);
  expect('unknown plan', await call(anna, 'POST', `${me}/billing/checkout`, { plan: 'enterprise' }), 400);
  expect('a plan with no price in this period', await call(anna, 'POST', `${me}/billing/checkout`, { plan: 'agency', interval: 'year', currency: 'INR' }), 503);
  const need = expect('two currencies, none chosen', await call(anna, 'POST', `${me}/billing/checkout`, { plan: 'creator', interval: 'month' }), 400);
  expect('a currency the plan is not sold in', await call(anna, 'POST', `${me}/billing/checkout`, { plan: 'creator', interval: 'month', currency: 'EUR' }), 400);
  const co = expect('annual checkout in INR', await call(anna, 'POST', `${me}/billing/checkout`, { plan: 'creator', interval: 'year', currency: 'INR' }), 200);
  const sent = seen.filter((s) => s.path === '/subscriptions').pop();
  check('the request uses the yearly provider plan and a yearly count', sent.body.plan_id === cy.provider_plan_id && sent.body.total_count === 10 && sent.body.notes.user_id === 'anna' && sent.body.notes.interval === 'year');
  check('a hosted payment page comes back', /^https:\/\/rzp\.io\/i\//.test(co.url));
  let p = await planOf(anna);
  check('paying has not happened, so still free', p.plan === 'free' && p.billing.status === 'pending');

  // ---- webhook safety and activation ----
  const annaSub = co.subscription;
  const activated = subEvent('subscription.activated', annaSub, cy.provider_plan_id, 'anna');
  expect('forged signature', { status: (await hook(activated, 'x1', 'wrong')).status }, 400);
  check('and nothing changed', (await planOf(anna)).plan === 'free');
  const charged = subEvent('subscription.charged', annaSub, cy.provider_plan_id, 'anna', {}, pay('pay_1', 499000, 'INR'));
  expect('a charge activates it', { status: (await hook(charged, 'c1')).status }, 200);
  p = await planOf(anna);
  check('Creator Pro with its limits, yearly, in INR at the price paid', p.plan === 'creator' && p.limits.saved === 200 && p.billing.status === 'active' && p.billing.interval === 'year' && p.billing.currency === 'INR' && p.billing.amount_minor === 499000);
  check('the same event again is ignored', (await hook(charged, 'c1')).data.duplicate === true);
  check('the same signed body under a new event id is a duplicate', (await hook(charged, 'c1-replayed')).data.duplicate === true);
  check('the same payment sent under another event id is not double-counted', (await hook(charged, 'c1b')).status === 200 && (await db.MediaResearchSubPayment.count({ where: { provider_payment_id: 'pay_1' } })) === 1);
  const hist = expect('history', await call(anna, 'GET', `${me}/billing/history`), 200);
  check('one captured payment with its receipt', hist.length === 1 && hist[0].status === 'captured' && hist[0].amount_minor === 499000 && hist[0].currency === 'INR' && hist[0].interval === 'year' && hist[0].receipt === 'inv_pay_1');
  expect('history needs sign-in', await call(null, 'GET', `${me}/billing/history`), 401);
  check('someone else sees nothing', (await call(ben, 'GET', `${me}/billing/history`)).data.length === 0);
  expect('a second checkout while subscribed is refused', await call(anna, 'POST', `${me}/billing/checkout`, { plan: 'premium', interval: 'year', currency: 'INR' }), 409);

  // An event for an abandoned old checkout must not overwrite a live plan.
  const stale = subEvent('subscription.activated', 'sub_old_abandoned', am.provider_plan_id, 'anna');
  check('a stale subscription cannot take over a live plan', (await hook(stale)).status === 200 && (await planOf(anna)).plan === 'creator');

  // ---- upgrade and downgrade ----
  expect('no subscription to change', await call(ben, 'POST', `${me}/billing/change`, { plan: 'premium', interval: 'month', currency: 'INR' }), 404);
  expect('same plan', await call(anna, 'POST', `${me}/billing/change`, { plan: 'creator', interval: 'year', currency: 'INR' }), 409);
  expect('other period needs a new subscription', await call(anna, 'POST', `${me}/billing/change`, { plan: 'premium', interval: 'month', currency: 'INR' }), 409);
  expect('other currency needs a new subscription', await call(anna, 'POST', `${me}/billing/change`, { plan: 'premium', interval: 'year', currency: 'USD' }), 400);
  const up = expect('upgrade to Premium', await call(anna, 'POST', `${me}/billing/change`, { plan: 'premium', interval: 'year', currency: 'INR' }), 200);
  const patch = seen.filter((s) => s.method === 'PATCH').pop();
  check('asks the provider to switch now, on the yearly premium plan', up.kind === 'upgrade' && patch.body.schedule_change_at === 'now' && patch.body.plan_id === py.provider_plan_id && patch.path === `/subscriptions/${annaSub}`);
  check('access does not change until the provider confirms', (await planOf(anna)).plan === 'creator');
  expect('the provider confirms', { status: (await hook(subEvent('subscription.updated', annaSub, py.provider_plan_id, 'anna'))).status }, 200);
  p = await planOf(anna);
  check('now Premium with its larger limits and its price', p.plan === 'premium' && p.limits.saved === 500 && p.billing.amount_minor === 999000);
  const down = expect('downgrade to Creator Pro', await call(anna, 'POST', `${me}/billing/change`, { plan: 'creator', interval: 'year', currency: 'INR' }), 200);
  check('asks the provider to switch at the end of the period', down.kind === 'downgrade' && seen.filter((s) => s.method === 'PATCH').pop().body.schedule_change_at === 'cycle_end');
  p = await planOf(anna);
  check('she keeps Premium meanwhile and is told what comes next', p.plan === 'premium' && p.billing.next_plan === 'Creator Pro');
  expect('next cycle charges the lower plan', { status: (await hook(subEvent('subscription.charged', annaSub, cy.provider_plan_id, 'anna', {}, pay('pay_2', 499000, 'INR')))).status }, 200);
  p = await planOf(anna);
  check('now Creator Pro, nothing pending', p.plan === 'creator' && p.billing.next_plan === null);

  // ---- failed payments ----
  await db.MediaResearchSubscription.update({ current_period_end: new Date(Date.now() - 86400000) }, { where: { user_id: 'anna' } });
  check('a plan past its period with no payment is Free', (await planOf(anna)).plan === 'free');
  expect('a renewal pays late', { status: (await hook(subEvent('subscription.charged', annaSub, cy.provider_plan_id, 'anna', {}, pay('pay_3', 499000, 'INR')))).status }, 200);
  check('and she is back on Creator Pro', (await planOf(anna)).plan === 'creator');
  const failed = { event: 'payment.failed', payload: { payment: { entity: pay('pay_4', 499000, 'INR', { subscription_id: annaSub, error_description: 'Card declined by the bank' }) } } };
  expect('a failed payment is recorded', { status: (await hook(failed)).status }, 200);
  expect('and the subscription goes past due', { status: (await hook(subEvent('subscription.pending', annaSub, cy.provider_plan_id, 'anna'))).status }, 200);
  await db.MediaResearchSubscription.update({ current_period_end: new Date(Date.now() - 86400000) }, { where: { user_id: 'anna' } });
  p = await planOf(anna);
  check('inside the grace period she keeps her plan and sees the problem', p.plan === 'creator' && p.billing.past_due === true && p.billing.status === 'past_due' && p.billing.failure_reason === 'Card declined by the bank');
  expect('cannot change plan while a payment is failing', await call(anna, 'POST', `${me}/billing/change`, { plan: 'premium', interval: 'year', currency: 'INR' }), 409);
  const h2 = (await call(anna, 'GET', `${me}/billing/history`)).data;
  check('history shows the failure with its reason', h2.some((x) => x.status === 'failed' && x.failure_reason === 'Card declined by the bank'));
  expect('staff shorten the grace period', await setting({ billing_grace_days: 0 }), 200);
  check('with no grace she is Free', (await planOf(anna)).plan === 'free');
  expect('staff restore it', await setting({ billing_grace_days: 3 }), 200);
  check('and she is back inside it', (await planOf(anna)).plan === 'creator');
  expect('the retry succeeds', { status: (await hook(subEvent('subscription.charged', annaSub, cy.provider_plan_id, 'anna', {}, pay('pay_4', 499000, 'INR')))).status }, 200);
  p = await planOf(anna);
  check('active again, failure cleared', p.billing.status === 'active' && p.billing.past_due === false && p.billing.failure_reason === null);
  check('the failed attempt became a captured payment', (await db.MediaResearchSubPayment.findOne({ where: { provider_payment_id: 'pay_4' } })).status === 'captured');

  // ---- cancel ----
  expect('no subscription to cancel', await call(ben, 'POST', `${me}/billing/cancel`, {}), 404);
  expect('cancel', await call(anna, 'POST', `${me}/billing/cancel`, {}), 200);
  check('the provider is told to cancel at the end of the cycle', seen.some((s) => s.path === `/subscriptions/${annaSub}/cancel` && s.body.cancel_at_cycle_end === 1));
  p = await planOf(anna);
  check('she keeps the plan and the page says it is ending', p.plan === 'creator' && p.billing.cancelling === true);
  expect('the end arrives', { status: (await hook(subEvent('subscription.cancelled', annaSub, cy.provider_plan_id, 'anna', { status: 'cancelled' }))).status }, 200);
  p = await planOf(anna);
  check('Free again', p.plan === 'free' && p.billing.cancelling === false);

  // ---- halted ----
  const bco = expect('ben buys Starter monthly', await call(ben, 'POST', `${me}/billing/checkout`, { plan: 'starter', interval: 'month' }), 200);
  expect('and pays', { status: (await hook(subEvent('subscription.charged', bco.subscription, sm.provider_plan_id, 'ben', {}, pay('pay_5', 19900, 'INR')))).status }, 200);
  check('Starter limits', (await planOf(ben)).limits.saved === 100);
  expect('payments keep failing and it halts', { status: (await hook(subEvent('subscription.halted', bco.subscription, sm.provider_plan_id, 'ben', { status: 'halted' }))).status }, 200);
  check('ben is Free', (await planOf(ben)).plan === 'free');

  // ---- discount codes ----
  const cp = expect('staff make a 20% code', await call(manager, 'POST', `${st}/coupons`, { code: 'SAVE20', kind: 'percent', value: 20 }), 201);
  expect('before an offer is attached it cannot be used at checkout', await call(dora, 'POST', `${me}/billing/checkout`, { plan: 'creator', interval: 'month', currency: 'INR', coupon_code: 'SAVE20' }), 404);
  expect('a made-up offer id is refused', await call(manager, 'POST', `${st}/coupons/${cp.id}/offer`, { provider_offer_id: 'nope' }), 400);
  expect('staff attach the offer made in the dashboard', await call(manager, 'POST', `${st}/coupons/${cp.id}/offer`, { provider_offer_id: 'offer_ABC123xyz' }), 200);
  expect('a member cannot attach offers', await call(dora, 'POST', `${st}/coupons/${cp.id}/offer`, { provider_offer_id: 'offer_ABC123xyz' }), 403);
  const fd = expect('a free-days code', await call(manager, 'POST', `${st}/coupons`, { code: 'FREE5', kind: 'free_days', value: 5 }), 201);
  expect('a free-days code is not a checkout code', await call(dora, 'POST', `${me}/billing/checkout`, { plan: 'creator', interval: 'month', currency: 'INR', coupon_code: 'FREE5' }), 404);
  expect('and cannot take an offer', await call(manager, 'POST', `${st}/coupons/${fd.id}/offer`, { provider_offer_id: 'offer_ABC123xyz' }), 400);
  const dco = expect('checkout with the code', await call(dora, 'POST', `${me}/billing/checkout`, { plan: 'creator', interval: 'month', currency: 'INR', coupon_code: 'save20' }), 200);
  check('the offer is passed to the provider', dco.discount_applied === true && seen.filter((s) => s.path === '/subscriptions').pop().body.offer_id === 'offer_ABC123xyz');
  const used = async () => (await call(manager, 'GET', `${st}/coupons`)).data.find((c) => c.code === 'SAVE20').redeemed;
  check('an unpaid checkout uses nothing up', (await used()) === 0);
  expect('the discounted payment arrives (the amount is what was really charged)', { status: (await hook(subEvent('subscription.charged', dco.subscription, cm.provider_plan_id, 'dora', {}, pay('pay_6', 39920, 'INR')))).status }, 200);
  check('now the code counts as used, once', (await used()) === 1);
  check('the payment history shows the real amount charged', (await call(dora, 'GET', `${me}/billing/history`)).data[0].amount_minor === 39920);
  await hook(subEvent('subscription.charged', dco.subscription, cm.provider_plan_id, 'dora', {}, pay('pay_7', 39920, 'INR')));
  check('renewals do not use it up again', (await used()) === 1);
  await hook(subEvent('subscription.cancelled', dco.subscription, cm.provider_plan_id, 'dora', { status: 'cancelled' }));
  expect('the same person cannot use the code twice', await call(dora, 'POST', `${me}/billing/checkout`, { plan: 'creator', interval: 'month', currency: 'INR', coupon_code: 'SAVE20' }), 409);

  // ---- staff: editing the catalog ----
  const limits = (await call(manager, 'GET', `${st}/billing/catalog`)).data.plans.find((x) => x.id === 'creator').limits;
  expect('a member cannot edit a plan', await call(anna, 'POST', `${st}/billing/plans/creator`, { limits }), 403);
  expect('limits must be complete', await call(manager, 'POST', `${st}/billing/plans/creator`, { limits: { saved: 5 } }), 400);
  expect('no unlimited', await call(manager, 'POST', `${st}/billing/plans/creator`, { limits: { ...limits, saved: -1 } }), 400);
  expect('unknown plan', await call(manager, 'POST', `${st}/billing/plans/gold`, { name: 'Gold' }), 404);
  expect('staff raise Creator Pro to 300 saved keywords', await call(manager, 'POST', `${st}/billing/plans/creator`, { limits: { ...limits, saved: 300 }, highlights: ['300 saved keywords'] }), 200);
  // One plan can be marked as recommended; marking another moves the mark.
  const marked = async () => (await call(null, 'GET', `${pub}/plans`)).data.plans.filter((x) => x.recommended).map((x) => x.id);
  check('nothing is recommended until staff say so', (await marked()).length === 0);
  expect('a member cannot recommend a plan', await call(anna, 'POST', `${st}/billing/plans/creator`, { recommended: true }), 403);
  check('staff recommend Creator Pro', expect('recommend', await call(manager, 'POST', `${st}/billing/plans/creator`, { recommended: true }), 200).recommended === true && (await marked()).join() === 'creator');
  expect('moving the mark', await call(manager, 'POST', `${st}/billing/plans/starter`, { recommended: true }), 200);
  check('only one plan carries it', (await marked()).join() === 'starter');
  expect('unmarking a plan that is not marked changes nothing', await call(manager, 'POST', `${st}/billing/plans/creator`, { recommended: false }), 200);
  check('the mark stays', (await marked()).join() === 'starter');
  expect('removing it', await call(manager, 'POST', `${st}/billing/plans/starter`, { recommended: false }), 200);
  check('and it is gone', (await marked()).length === 0);

  const cco = expect('dora buys again', await call(dora, 'POST', `${me}/billing/checkout`, { plan: 'creator', interval: 'month', currency: 'INR' }), 200);
  await hook(subEvent('subscription.charged', cco.subscription, cm.provider_plan_id, 'dora', {}, pay('pay_8', 49900, 'INR')));
  check('the new limit applies straight away', (await planOf(dora)).limits.saved === 300);

  const newer = expect('staff change the monthly INR price', await price({ plan_id: 'creator', interval: 'month', currency: 'INR', amount_minor: 59900 }), 200);
  check('it gets a new provider plan', newer.synced && newer.provider_plan_id !== cm.provider_plan_id);
  check('the person already paying keeps what they agreed to', (await planOf(dora)).billing.amount_minor === 49900);
  await hook(subEvent('subscription.charged', cco.subscription, cm.provider_plan_id, 'dora', {}, pay('pay_9', 49900, 'INR')));
  p = await planOf(dora);
  check('and their renewal on the old provider plan still works at the old price', p.plan === 'creator' && p.billing.amount_minor === 49900 && (await db.MediaResearchSubPayment.count({ where: { provider_payment_id: 'pay_9' } })) === 1);
  expect('staff turn the price off', await call(manager, 'POST', `${st}/billing/prices/${cu.id}/active`, { active: false }), 200);
  expect('a switched-off price cannot be bought', await call(token('erin'), 'POST', `${me}/billing/checkout`, { plan: 'creator', interval: 'month', currency: 'USD' }), 400);
  expect('staff retire Starter', await call(manager, 'POST', `${st}/billing/plans/starter`, { active: false }), 200);
  check('it disappears from the offers', !(await call(null, 'GET', `${pub}/plans`)).data.plans.some((x) => x.id === 'starter'));
  expect('and cannot be bought', await call(anna, 'POST', `${me}/billing/checkout`, { plan: 'starter', interval: 'month' }), 400);
  expect('staff bring it back', await call(manager, 'POST', `${st}/billing/plans/starter`, { active: true }), 200);

  // ---- staff views, export, audit ----
  const subs = expect('staff list subscriptions', await call(manager, 'GET', `${st}/billing/subscriptions?status=active`), 200);
  check('the list shows who is on what', subs.some((s) => s.user_id === 'dora' && s.plan === 'creator' && s.currency === 'INR'));
  expect('a member cannot list them', await call(anna, 'GET', `${st}/billing/subscriptions`), 403);
  const pays = expect('staff list payments', await call(manager, 'GET', `${st}/billing/payments?user_id=anna`), 200);
  check('only that person, with failures kept', pays.length >= 4 && pays.every((x) => x.user_id === 'anna') && pays.some((x) => x.status === 'captured'));
  const rev = expect('revenue', await call(manager, 'GET', `${st}/billing/revenue`), 200);
  check('amounts are per currency and only the recorded ones', rev.last_30_days.every((r) => r.currency === 'INR') && rev.last_30_days.find((r) => r.status === 'captured').payments >= 5);
  const mine = expect('export', await call(anna, 'GET', `${me}/export`), 200);
  check('the export has her payments and no provider ids', mine.payments.length >= 4 && !JSON.stringify(mine.payments).includes('pay_') && !JSON.stringify(mine).includes('sub_'));
  const audit = expect('audit', await call(boss, 'GET', '/staff/audit?target_type=research_price'), 200);
  check('price changes are on the audit trail with before and after', (audit.items || audit).some((a) => a.action === 'research.price_changed'));
  const audit2 = expect('audit plans', await call(boss, 'GET', '/staff/audit?target_type=research_plan'), 200);
  check('so are catalog changes', (audit2.items || audit2).some((a) => a.action === 'research.plan_catalog_changed'));
  expect('hand-set plans still work', await call(manager, 'POST', `${st}/users/carl/plan`, { plan: 'premium', note: 'partner' }), 200);
  check('carl is Premium', (await planOf(carl)).plan === 'premium');
  expect('and only real plans', await call(manager, 'POST', `${st}/users/carl/plan`, { plan: 'gold' }), 400);

  fake.close(); done(); process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });
