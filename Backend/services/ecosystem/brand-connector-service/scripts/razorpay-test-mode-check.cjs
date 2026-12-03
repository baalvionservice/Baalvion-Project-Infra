#!/usr/bin/env node
'use strict';
// Razorpay TEST-MODE check for the research subscriptions. It never uses live keys and never makes a payment.
//
//   RAZORPAY_KEY_ID=rzp_test_...  RAZORPAY_KEY_SECRET=...  RAZORPAY_WEBHOOK_SECRET=...  \
//   CHECK_BASE=http://localhost:3006/api/v1  node scripts/razorpay-test-mode-check.cjs
//
// 1. Calls Razorpay's API with the app's own code path (service/researchBilling.js): creates a monthly and a yearly test plan and a test subscription.
// 2. Sends a signed copy of every webhook event the app handles to a LOCAL instance of the service (started with the SAME three variables) and
//    checks the response and, when the e2e test key is present, the resulting plan state.
// 3. Lists the assumptions that only a real, authorised payment can prove as MANUAL. They are never reported as passed.
//
// Without the three variables it runs nothing and says so (exit code 0, "RESULT: NOT RUN"). Live keys (anything but rzp_test_) are refused (exit code 1).
// The vault is deliberately never consulted here: it could hold live keys.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const need = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'];
const missing = need.filter((k) => !process.env[k]);
const banner = (t) => console.log(`\n=== ${t} ===`);

if (missing.length) {
  console.log('NOT RUN. Missing environment variables: ' + missing.join(', '));
  console.log('Nothing was called and nothing was tested. See docs/research-platform/RAZORPAY_TEST_MODE_RUNBOOK.md, section 1, for where each value comes from.');
  console.log('RESULT: NOT RUN');
  process.exit(0);
}
if (!/^rzp_test_/.test(process.env.RAZORPAY_KEY_ID)) {
  console.log('REFUSED. RAZORPAY_KEY_ID must start with rzp_test_. This script never runs with live keys.');
  console.log('RESULT: REFUSED');
  process.exit(1);
}

// Never let the central vault supply (possibly live) keys to this process.
process.env.CMS_INTERNAL_URL = ''; process.env.CMS_BASE_URL = ''; process.env.INTERNAL_SERVICE_SECRET = '';

const billing = require('../service/researchBilling');
const API = billing.cfg().apiBase;
const REAL = /^https:\/\/api\.razorpay\.com\//.test(`${API}/`);
const BASE = (process.env.CHECK_BASE || 'http://localhost:3006/api/v1').replace(/\/$/, '');
const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(BASE);
if (!local && process.env.CHECK_ALLOW_STAGING !== 'yes') {
  console.log(`REFUSED. CHECK_BASE (${BASE}) is not a local address. Webhook events are synthetic. To run against a staging copy set CHECK_ALLOW_STAGING=yes. Never point this at production.`);
  console.log('RESULT: REFUSED');
  process.exit(1);
}

const results = [];
const rec = (status, name, detail = '') => { results.push({ status, name, detail }); console.log(`${status.padEnd(6)} ${name}${detail ? `  - ${detail}` : ''}`); };
const pass = (name, ok, detail) => rec(ok ? 'PASS' : 'FAIL', name, ok ? '' : detail);

const auth = `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64')}`;
const raw = async (method, p, body) => {
  const res = await fetch(`${API}${p}`, { method, headers: { Authorization: auth, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: res.status, json: await res.json().catch(() => ({})) };
};
const settle = async (fn) => { try { return { ok: true, value: await fn() }; } catch (err) { return { ok: false, error: err }; } };

// ---------- webhook helpers ----------
let evn = 0;
const stamp = Date.now().toString(36);
const hook = async (event, { id = `chk_${stamp}_${++evn}`, secret = process.env.RAZORPAY_WEBHOOK_SECRET, sign = true } = {}) => {
  const body = JSON.stringify(event);
  const headers = { 'Content-Type': 'application/json', 'x-razorpay-event-id': id };
  if (sign) headers['x-razorpay-signature'] = crypto.createHmac('sha256', secret).update(body).digest('hex');
  const res = await fetch(`${BASE}/media/public/research/billing/webhook`, { method: 'POST', headers, body });
  return { status: res.status, data: await res.json().catch(() => ({})), id };
};
const inDays = (d) => Math.floor(Date.now() / 1000) + d * 86400;
const subEvent = (event, sub, user, extra = {}, payment) => ({ event, payload: { subscription: { entity: { id: sub, plan_id: 'plan_check_unmapped', status: 'active', current_end: inDays(30), notes: { user_id: user, plan: 'creator', interval: 'month', site: 'research' }, ...extra } }, ...(payment ? { payment: { entity: payment } } : {}) } });
const payment = (id, extra = {}) => ({ id, amount: 49900, currency: 'INR', created_at: Math.floor(Date.now() / 1000), invoice_id: `inv_${id}`, ...extra });

function userToken(sub) {
  try {
    const jwt = require(require.resolve('jsonwebtoken', { paths: [path.join(__dirname, '..')] }));
    const keyFile = process.env.E2E_KEY || path.join(__dirname, '..', 'e2e', 'test.key');
    if (!fs.existsSync(keyFile)) return null;
    return jwt.sign({ sub, sid: `chk-${sub}`, jti: crypto.randomUUID(), roles: ['member'], org_id: '00000000-0000-0000-0000-000000000001', email_verified: true }, fs.readFileSync(keyFile), { algorithm: 'RS256', issuer: 'baalvion-auth', audience: 'baalvion-platform', expiresIn: '10m', keyid: 'test' });
  } catch { return null; }
}
const me = async (tok, p) => { const res = await fetch(`${BASE}/media/me/research${p}`, { headers: { Authorization: `Bearer ${tok}` } }); const j = await res.json().catch(() => ({})); return { status: res.status, data: j.data }; };

(async () => {
  console.log(`Razorpay API: ${API}  (${REAL ? 'REAL Razorpay test API' : 'STAND-IN, NOT real Razorpay: nothing below proves anything about Razorpay'})`);
  console.log(`Local instance: ${BASE}`);

  // ---------- 1. Razorpay API ----------
  banner('1. Razorpay API (test mode)');
  const probe = await settle(() => raw('GET', '/plans?count=1'));
  pass('test keys are accepted by the API (GET /plans)', probe.ok && probe.value.status === 200, probe.ok ? `HTTP ${probe.value.status}: ${probe.value.json?.error?.description || ''}` : probe.error.message);
  let monthly = null; let yearly = null; let sub = null;
  if (probe.ok && probe.value.status === 200) {
    const m = await settle(() => billing.createProviderPlan({ name: `Baalvion check monthly ${stamp}`, interval: 'month', currency: 'INR', amountMinor: 10000 }));
    monthly = m.ok ? m.value : null;
    pass('monthly plan payload accepted (period monthly, INR, 10000 paise)', m.ok && /^plan_/.test(m.value.id || '') && m.value.period === 'monthly' && m.value.item?.amount === 10000 && m.value.item?.currency === 'INR', m.ok ? JSON.stringify({ id: m.value.id, period: m.value.period, item: m.value.item }) : m.error.message);
    const y = await settle(() => billing.createProviderPlan({ name: `Baalvion check yearly ${stamp}`, interval: 'year', currency: 'INR', amountMinor: 100000 }));
    yearly = y.ok ? y.value : null;
    pass('yearly plan payload accepted (period yearly)', y.ok && /^plan_/.test(y.value.id || '') && y.value.period === 'yearly', y.ok ? `period=${y.value.period}` : y.error.message);
    if (monthly) {
      const s = await settle(() => billing.createSubscription({ providerPlanId: monthly.id, userId: `rzp-check-${stamp}`, planKey: 'creator', interval: 'month' }));
      sub = s.ok ? s.value : null;
      pass('subscription payload accepted (total_count 120, notes, customer_notify)', s.ok && /^sub_/.test(s.value.id || ''), s.ok ? '' : s.error.message);
      pass('a hosted payment page URL (short_url) comes back over https', Boolean(sub && /^https:\/\//.test(sub.short_url || '')), `short_url=${sub?.short_url}`);
      pass('notes.user_id and notes.plan round-trip in the response (the webhook relies on them)', Boolean(sub && sub.notes && sub.notes.user_id === `rzp-check-${stamp}` && sub.notes.plan === 'creator'), `notes=${JSON.stringify(sub?.notes)}`);
      pass('a new subscription is in "created" state (the plan must not change before the webhook)', Boolean(sub && sub.status === 'created'), `status=${sub?.status}`);
      if (sub) {
        // What does Razorpay say about a plan change on a subscription that has not been authorised? Evidence for the runbook; the real answer needs a paid subscription.
        const ch = await settle(() => billing.changePlan(sub.id, yearly ? yearly.id : monthly.id, 'cycle_end'));
        rec('MANUAL', 'plan change (PATCH /subscriptions/:id) on a PAID subscription, UPI/eMandate refusal, scheduled downgrade reporting', `Razorpay replied for an unauthorised subscription: ${ch.ok ? 'accepted' : ch.error.message}. Needs the runbook, scenario 5.`);
        const cn = await settle(() => raw('POST', `/subscriptions/${encodeURIComponent(sub.id)}/cancel`, { cancel_at_cycle_end: 0 }));
        rec('INFO', 'clean-up: cancelling the unused test subscription', cn.ok ? `HTTP ${cn.value.status}${cn.value.status >= 400 ? `: ${cn.value.json?.error?.description || ''}` : ''}` : cn.error.message);
      }
    }
  }
  if (!REAL) rec('INFO', 'results above came from a stand-in API', 'they show the script works, not that Razorpay behaves this way');

  // ---------- 2. Webhook against the local instance ----------
  banner('2. Signed webhooks against the local instance');
  const up = await settle(async () => (await fetch(`${BASE}/media/public/research/plans`, { signal: AbortSignal.timeout(8000) })).status);
  const reachable = up.ok && up.value === 200;
  pass('local instance reachable', reachable, `start the service with the same three RAZORPAY_* variables and point CHECK_BASE at it (${up.ok ? `HTTP ${up.value}` : up.error.message})`);
  if (reachable) {
    const probeEv = subEvent('subscription.activated', `sub_chk_${stamp}_p`, `rzp-chk-p-${stamp}`);
    pass('a webhook with a wrong signature is refused (400)', (await hook(probeEv, { secret: 'not-the-secret' })).status === 400, 'the instance accepted a forged signature');
    pass('a webhook with no signature is refused (400)', (await hook(probeEv, { sign: false })).status === 400, 'the instance accepted an unsigned event');
    const goodSig = await hook(probeEv);
    pass('a correctly signed event is accepted (200) - proves the instance uses the same webhook secret', goodSig.status === 200 && !goodSig.data.duplicate, `HTTP ${goodSig.status}. If 400, the instance was started with a different RAZORPAY_WEBHOOK_SECRET.`);
    pass('the same event id again is reported as a duplicate', (await hook(probeEv, { id: goodSig.id })).data.duplicate === true, 'duplicate not recognised');

    const user = `rzp-chk-${stamp}`; const subId = `sub_chk_${stamp}`;
    const tok = userToken(user);
    if (!tok) rec('INFO', 'plan-state checks skipped', 'no e2e/test.key found next to the service; only HTTP results are checked');
    const state = async () => (tok ? (await me(tok, '/plan')).data : null);
    const seq = [
      ['subscription.activated', subEvent('subscription.activated', subId, user), (s) => s.plan === 'creator' && s.billing.status === 'active', 'plan becomes Creator, active'],
      ['subscription.updated', subEvent('subscription.updated', subId, user), (s) => s.plan === 'creator' && s.billing.status === 'active', 'stays active'],
      ['subscription.pending', subEvent('subscription.pending', subId, user, { status: 'pending' }), (s) => s.billing.past_due === true && s.plan === 'creator', 'marked past due, plan kept during grace'],
      ['subscription.charged', subEvent('subscription.charged', subId, user, {}, payment(`pay_chk_${stamp}_1`)), (s) => s.billing.past_due === false && s.billing.status === 'active', 'past due cleared'],
      ['payment.failed (with subscription_id)', { event: 'payment.failed', payload: { payment: { entity: payment(`pay_chk_${stamp}_2`, { subscription_id: subId, error_description: 'check: card declined' }) } } }, null, 'failed attempt recorded'],
      ['subscription.halted', subEvent('subscription.halted', subId, user, { status: 'halted' }), (s) => s.plan === 'free', 'plan returns to Free'],
      ['subscription.resumed', subEvent('subscription.resumed', subId, user), (s) => s.plan === 'creator' && s.billing.status === 'active', 'plan restored'],
      ['subscription.cancelled', subEvent('subscription.cancelled', subId, user, { status: 'cancelled' }), (s) => s.plan === 'free', 'plan ends'],
      ['subscription.completed', subEvent('subscription.completed', subId, user, { status: 'completed' }), (s) => s.plan === 'free', 'stays ended'],
      ['subscription.expired', subEvent('subscription.expired', subId, user, { status: 'expired' }), (s) => s.plan === 'free', 'stays ended'],
    ];
    for (const [name, ev, expectState, meaning] of seq) {
      const r = await hook(ev);
      let ok = r.status === 200 && r.data.success === true;
      let detail = `HTTP ${r.status}`;
      if (ok && tok && expectState) { const s = await state(); ok = Boolean(s) && expectState(s); detail = ok ? '' : `unexpected plan state ${JSON.stringify(s && { plan: s.plan, billing: s.billing })}`; }
      pass(`${name}: accepted${tok && expectState ? ` and ${meaning}` : ''}`, ok, detail);
    }
    if (tok) {
      const hist = (await me(tok, '/billing/history')).data || [];
      pass('payment history has the captured and the failed attempt, with the receipt number from Razorpay', hist.some((h) => h.status === 'captured' && h.receipt === `inv_pay_chk_${stamp}_1`) && hist.some((h) => h.status === 'failed' && /declined/.test(h.failure_reason || '')), JSON.stringify(hist.map((h) => [h.status, h.receipt])));
    }
    // The assumption "payment.failed carries subscription_id": the app must cope if it does not.
    const noRef = await hook({ event: 'payment.failed', payload: { payment: { entity: payment(`pay_chk_${stamp}_3`, { error_description: 'check: no subscription id' }) } } });
    pass('payment.failed WITHOUT subscription_id is accepted and ignored safely (200), so the assumption failing cannot break billing', noRef.status === 200, `HTTP ${noRef.status}`);
    rec('MANUAL', 'whether real Razorpay includes subscription_id on payment.failed', 'only a real failed test payment shows it: runbook scenario 3. If absent, failed attempts are not linked to a person; subscription.pending still marks past due.');
  }

  // ---------- summary ----------
  banner('Summary');
  const n = (s) => results.filter((r) => r.status === s).length;
  console.log(`PASS ${n('PASS')}   FAIL ${n('FAIL')}   MANUAL ${n('MANUAL')}   INFO ${n('INFO')}`);
  console.log(`Real Razorpay test API used: ${REAL ? 'yes' : 'NO (stand-in)'}`);
  console.log('MANUAL items are NOT passed. They need a real authorised test payment: see docs/research-platform/RAZORPAY_TEST_MODE_RUNBOOK.md.');
  console.log(`RESULT: ${n('FAIL') ? 'FAIL' : 'PASS (automatic checks only)'}`);
  process.exitCode = n('FAIL') ? 1 : 0;
})().catch((err) => { console.log(`ERROR ${err.message}`); console.log('RESULT: FAIL'); process.exit(1); });
