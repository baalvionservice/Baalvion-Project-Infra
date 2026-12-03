// Plans, upgrades and suspension. A STAND-IN Razorpay is started here (nothing real is called). Start the service with:
// RAZORPAY_KEY_ID=rzp_test_x RAZORPAY_KEY_SECRET=secret RAZORPAY_WEBHOOK_SECRET=whsec RAZORPAY_API_BASE=http://127.0.0.1:3997
// RESEARCH_RAZORPAY_PLAN_CREATOR=plan_c RESEARCH_RAZORPAY_PLAN_AGENCY=plan_a RESEARCH_SAVED_LIMIT=2 RESEARCH_TRACK_LIMIT=1
const http = require('http');
const crypto = require('crypto');
const { token, call, expect, check, done } = require('./lib');

const BASE = process.env.BASE;
const seen = [];
const fake = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const send = (code, d) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
    seen.push({ path: req.url, auth: req.headers.authorization, body: body ? JSON.parse(body) : null });
    if (req.url === '/subscriptions') return send(200, { id: 'sub_test1', short_url: 'https://rzp.io/i/test1' });
    if (/^\/subscriptions\/[\w]+\/cancel$/.test(req.url)) return send(200, { id: 'sub_test1', status: 'active' });
    return send(404, {});
  });
});

// Razorpay signs the exact bytes of the body.
const hook = async (event, id, secret = 'whsec') => {
  const raw = JSON.stringify(event);
  const sig = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  const res = await fetch(`${BASE}/media/public/research/billing/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': sig, ...(id ? { 'x-razorpay-event-id': id } : {}) }, body: raw });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

(async () => {
  await new Promise((ok) => fake.listen(Number(process.env.FAKE_RZP_PORT || 3997), '127.0.0.1', ok));
  const db = require('../models');
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 }); // these checks are about paid plans; the free trial has its own e2e (research-growth.js)
  const boss = token('boss', ['super_admin']);
  expect('add staff', await call(boss, 'POST', '/staff', { user_id: 'pm1', display_name: 'Manager', role: 'creator_manager' }), 201);
  const manager = token('pm1'); const anna = token('anna'); const ben = token('ben'); const carl = token('carl', ['member'], { email_verified: false });
  const me = '/media/me/research';
  const staff = '/media/staff/research';
  const put = (who, q) => call(who, 'POST', `${me}/saved`, { q, region: 'US', language: 'en' });

  // Free plan.
  const p0 = expect('plan', await call(anna, 'GET', `${me}/plan`), 200);
  check('free plan with the configured limits', p0.plan === 'free' && p0.limits.saved === 2 && p0.limits.tracked === 1 && p0.limits.rank_tracks === 3 && p0.can_upgrade === true);
  expect('no sign-in for plan', await call(null, 'GET', `${me}/plan`), 401);

  // Upgrade: checkout makes a subscription at Razorpay with the right key, plan and notes, but does NOT change the plan yet.
  expect('unverified cannot upgrade', await call(carl, 'POST', `${me}/billing/checkout`, { plan: 'creator' }), 403);
  expect('unknown plan', await call(anna, 'POST', `${me}/billing/checkout`, { plan: 'enterprise' }), 400);
  const co = expect('checkout', await call(anna, 'POST', `${me}/billing/checkout`, { plan: 'creator' }), 200);
  check('the hosted payment page comes back', co.url === 'https://rzp.io/i/test1' && co.subscription === 'sub_test1');
  const sent = seen.find((s) => s.path === '/subscriptions');
  check('the request uses the key, the plan id and notes with the user', sent.auth === `Basic ${Buffer.from('rzp_test_x:secret').toString('base64')}` && sent.body.plan_id === 'plan_c' && sent.body.notes.user_id === 'anna' && sent.body.notes.plan === 'creator');
  check('paying has not been confirmed, so still free', (await call(anna, 'GET', `${me}/plan`)).data.plan === 'free');

  // Webhook safety.
  const activated = { event: 'subscription.activated', payload: { subscription: { entity: { id: 'sub_test1', current_end: Math.floor(Date.now() / 1000) + 30 * 86400, notes: { user_id: 'anna', plan: 'creator' } } } } };
  check('a forged signature is refused', (await hook(activated, 'ev1', 'wrong')).status === 400);
  check('and changes nothing', (await call(anna, 'GET', `${me}/plan`)).data.plan === 'free');
  const bare = await fetch(`${BASE}/media/public/research/billing/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  check('no signature at all is refused', bare.status === 400);
  check('a valid event is accepted', (await hook(activated, 'ev2')).status === 200);
  const p1 = (await call(anna, 'GET', `${me}/plan`)).data;
  check('the plan is now Creator with its limits', p1.plan === 'creator' && p1.limits.saved === 200 && p1.limits.ai_credits === 500 && p1.limits.rank_tracks === 20 && Boolean(p1.period_end));
  const again = await hook(activated, 'ev2');
  check('the same event again is ignored', again.status === 200 && again.data.duplicate === true);
  check('someone else is unaffected', (await call(ben, 'GET', `${me}/plan`)).data.plan === 'free');

  // The new limits are really used (free limit was 2 saved).
  for (const q of ['alpha one', 'beta two', 'gamma three']) expect(`save ${q} as Creator`, await put(anna, q), 201);
  expect('ben (free) hits the limit', await put(ben, 'alpha one'), 201);
  expect('ben second', await put(ben, 'beta two'), 201);
  const lim = await put(ben, 'gamma three');
  expect('ben third is refused', lim, 409);
  check('the refusal names the plan', /on your plan/.test(lim.error?.message ?? ''));

  // Cancel at period end, then the webhook ends it.
  expect('ben has nothing to cancel', await call(ben, 'POST', `${me}/billing/cancel`, {}), 404);
  expect('anna cancels', await call(anna, 'POST', `${me}/billing/cancel`, {}), 200);
  check('Razorpay was told to cancel at cycle end', seen.some((s) => s.path === '/subscriptions/sub_test1/cancel' && s.body.cancel_at_cycle_end === 1));
  check('she keeps Creator until the period ends', (await call(anna, 'GET', `${me}/plan`)).data.plan === 'creator');
  check('the end event is applied', (await hook({ event: 'subscription.cancelled', payload: { subscription: { entity: { id: 'sub_test1', notes: { user_id: 'anna', plan: 'creator' } } } } }, 'ev3')).status === 200);
  check('now back on Free', (await call(anna, 'GET', `${me}/plan`)).data.plan === 'free');

  // A paid plan that ran past its period end stops counting, even without a webhook.
  await db.MediaResearchSubscription.upsert({ user_id: 'dora', plan: 'agency', status: 'active', provider: 'razorpay', provider_ref: 'sub_old', current_period_end: new Date(Date.now() - 86400000) });
  check('an expired period means Free', (await call(token('dora'), 'GET', `${me}/plan`)).data.plan === 'free');

  // Staff.
  expect('a member cannot list users', await call(anna, 'GET', `${staff}/users`), 403);
  const users = expect('staff lists users', await call(manager, 'GET', `${staff}/users`), 200);
  check('the list shows people with their plan and use', users.some((u) => u.user_id === 'ben' && u.plan === 'free' && u.saved === 2));
  expect('a member cannot set a plan', await call(anna, 'POST', `${staff}/users/ben/plan`, { plan: 'agency' }), 403);
  expect('a bad plan', await call(manager, 'POST', `${staff}/users/ben/plan`, { plan: 'gold' }), 400);
  expect('staff gives ben Agency', await call(manager, 'POST', `${staff}/users/ben/plan`, { plan: 'agency', note: 'partner' }), 200);
  check('ben is now Agency', (await call(ben, 'GET', `${me}/plan`)).data.plan === 'agency');
  expect('and can now save a third', await put(ben, 'gamma three'), 201);

  expect('suspend needs a reason', await call(manager, 'POST', `${staff}/users/ben/block`, {}), 400);
  expect('staff suspends ben', await call(manager, 'POST', `${staff}/users/ben/block`, { reason: 'abuse of the service' }), 200);
  expect('a suspended account is locked out', await call(ben, 'GET', `${me}/plan`), 403);
  expect('and cannot save', await put(ben, 'delta four'), 403);
  expect('staff reinstates ben', await call(manager, 'POST', `${staff}/users/ben/unblock`, {}), 200);
  expect('ben is back', await call(ben, 'GET', `${me}/plan`), 200);
  const audit = expect('audit', await call(boss, 'GET', '/staff/audit?target_type=research_user'), 200);
  const actions = (audit.items || audit).map((a) => a.action);
  check('plan changes and suspensions are on the audit trail', ['research.plan_set', 'research.user_suspended', 'research.user_reinstated'].every((a) => actions.includes(a)));

  // Export and health.
  expect('export needs sign-in', await call(null, 'GET', `${me}/export`), 401);
  const mine = expect('export', await call(token('ben'), 'GET', `${me}/export`), 200);
  check('the export has the person own keywords and plan, and no tokens', mine.saved_keywords.length === 3 && mine.plan.id === 'agency' && !JSON.stringify(mine).includes('token_enc'));
  check('and nobody else keywords', !JSON.stringify(mine).includes('anna'));
  expect('a member cannot see health', await call(anna, 'GET', `${staff}/health`), 403);
  const h = expect('health', await call(manager, 'GET', `${staff}/health`), 200);
  check('health shows counts and which services are on', h.people.saved_keywords >= 6 && h.services.payments === true && h.services.ai === false && typeof h.quota === 'object' && Array.isArray(h.paid_plans));
  check('health covers job health, payment outcomes and request errors', typeof h.jobs.auto_refresh_on === 'boolean' && Number.isInteger(h.jobs.channels_overdue) && Number.isInteger(h.jobs.connections_overdue)
    && typeof h.payments_24h.by_status === 'object' && Number.isInteger(h.payments_24h.past_due_subscriptions) && h.errors.last_15_min.requests > 0 && h.errors.last_15_min.server_error_rate >= 0 && h.errors.scope.includes('process'));
  check('health leaks no personal details', !JSON.stringify(h).match(/@|user_id|token/i));

  fake.close(); done(); process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });
