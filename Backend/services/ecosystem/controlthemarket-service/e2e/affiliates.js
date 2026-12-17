'use strict';
// Affiliate program: apply, approval, link visits, attribution, commission on a first monthly payment,
// the hold, payouts by two people, cancelling, and the ways it cannot be abused.
// Start the stack with RAZORPAY_WEBHOOK_SECRET=hook, then: node e2e/affiliates.js
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const path = require('node:path');

const AUTH = 'http://127.0.0.1:3101/v1/auth';
const API = 'http://127.0.0.1:3120/v1';
const local = path.join(__dirname, '../scripts/local.mjs');
let failures = 0;
let passed = 0;
const check = (label, ok, extra) => {
  if (ok) passed += 1; else failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && extra !== undefined ? ` :: ${JSON.stringify(extra)}` : ''}`);
};
async function call(url, { token, body, method, raw, headers } = {}) {
  const res = await fetch(url, {
    method: method || (body === undefined && !raw ? 'GET' : 'POST'),
    headers: { ...(raw ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, data: json?.data ?? json, code: json?.error?.code, message: json?.error?.message, raw: json };
}
const api = (user, p, body, method) => call(API + p, { token: user?.token, body, method });
const sql = (text) => execFileSync('docker', ['exec', '-i', 'ctm-local-pg', 'psql', '-U', 'postgres', '-d', 'ctm_local', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: text }).toString().trim();
const password = 'Str0ng-Passw0rd!9x';
const run = Date.now();
const userId = (u) => JSON.parse(Buffer.from(u.token.split('.')[1], 'base64url')).sub;
async function account(name) {
  const email = `${name}-${run}@example.com`;
  const r = await call(`${AUTH}/register`, { body: { email, password, fullName: `Test ${name}` } });
  if (!r.data?.accessToken) throw new Error(`sign up failed for ${name}: ${JSON.stringify(r.raw)}`);
  return { email, token: r.data.accessToken };
}
const charge = (subId, paymentId, amount, extra = { currency: 'INR' }) => {
  const raw = JSON.stringify({ event: 'subscription.charged', payload: { subscription: { entity: { id: subId, current_end: Math.floor(Date.now() / 1000) + 2_592_000 } }, payment: { entity: { id: paymentId, amount, ...extra } } } });
  return call(`${API}/public/payments/webhook`, { raw, headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': crypto.createHmac('sha256', 'hook').update(raw).digest('hex') } });
};

(async () => {
  const boss = await account('af-boss');
  execFileSync(process.execPath, [local, 'admin', boss.email]);
  boss.token = (await call(`${AUTH}/login`, { body: { email: boss.email, password } })).data.accessToken;
  const [partner, buyer, buyer2, buyer3, self, nobody, second, friend] = [
    await account('af-partner'), await account('af-buyer'), await account('af-buyer2'), await account('af-buyer3'), await account('af-self'),
    await account('af-nobody'), await account('af-second'), await account('af-friend'),
  ];
  sql(`INSERT INTO ctmarket.staff (user_id, name, role) VALUES ('${userId(second)}','Second','finance')`);

  // ---- applying ----
  const form = { name: 'Priya Reviews', email: partner.email, channel: 'I run a YouTube channel about small business tools with 20,000 subscribers.', website: 'https://example.com/priya', accept_terms: true };
  check('the page works for a person who has not applied', (await api(partner, '/affiliate')).data?.affiliate === null);
  check('the rules are shown', (await api(partner, '/affiliate')).data?.rules?.percent === 25 && (await api(partner, '/affiliate')).data?.rules?.hold_days === 14);
  check('you must accept the terms', (await api(partner, '/affiliate/apply', { ...form, accept_terms: false })).status === 400);
  check('a short description is refused', (await api(partner, '/affiliate/apply', { ...form, channel: 'short' })).status === 400);
  const applied = await api(partner, '/affiliate/apply', form);
  check('an application is saved as pending, with no link yet', applied.status === 201 && applied.data.status === 'pending' && applied.data.link === null, applied.raw);
  check('applying twice is refused', (await api(partner, '/affiliate/apply', form)).code === 'ALREADY');
  check('signing in is needed', (await api(null, '/affiliate')).status === 401);
  const aid = applied.data.id;

  // ---- a person who is not staff cannot decide ----
  check('only staff can approve', (await api(nobody, `/admin/affiliates/${aid}`, { status: 'approved' })).status === 403);
  check('a pending code is not a link', (await call(`${API}/public/affiliates/anything/visit`, { body: {} })).data.valid === false);

  // ---- rejected people can apply again ----
  const doomed = await api(nobody, '/affiliate/apply', { ...form, name: 'No Body', email: nobody.email });
  await api(boss, `/admin/affiliates/${doomed.data.id}`, { status: 'rejected', note: 'Please tell us more about your audience.' });
  const again = await api(nobody, '/affiliate/apply', { ...form, name: 'No Body', email: nobody.email, channel: 'A newsletter for founders with about 8,000 readers each week.' });
  check('a rejected person can change the application and apply again', again.status === 201 && again.data.status === 'pending', again.raw);

  // ---- approval ----
  const ok = await api(boss, `/admin/affiliates/${aid}`, { status: 'approved' });
  check('staff approve and a code is made', ok.status === 200 && /^priyarevie[a-f0-9]{4}$/.test(ok.data.code), ok.raw);
  const code = ok.data.code;
  const mineRes = await api(partner, '/affiliate'); if (!mineRes.data?.affiliate) console.log(JSON.stringify(mineRes)); const mine = mineRes.data.affiliate;
  check('the link is shown', mine.status === 'approved' && mine.link.endsWith(`/a/${code}`), mine);
  check('the person is told', (await api(partner, '/notifications')).data.some((n) => /affiliate program/i.test(n.title)));

  // ---- visits ----
  check('a real code is accepted and counted', (await call(`${API}/public/affiliates/${code}/visit`, { body: {} })).data.valid === true);
  await call(`${API}/public/affiliates/${code.toUpperCase()}/visit`, { body: {} });
  check('a made-up code is refused', (await call(`${API}/public/affiliates/nosuchcode1/visit`, { body: {} })).data.valid === false);
  check('a code with odd characters is refused', (await call(`${API}/public/affiliates/${encodeURIComponent("x'; drop")}/visit`, { body: {} })).data.valid === false);
  check('visits are counted', (await api(partner, '/affiliate')).data.affiliate.visits === 2);

  // ---- attribution ----
  const plan = await api(boss, '/admin/plans', { name: `Affiliate plan ${run}`, price_minor: 1_000_000, currency: 'INR', credits: 60 });
  const planId = plan.data?.id;
  check('a plan for the test exists', Boolean(planId), plan.raw);
  const company = async (user, name, ref, email) => (await api(user, '/brand/me', { name, legal_name: `${name} Pvt Ltd`, contact_email: email ?? user.email, ...(ref ? { ref } : {}) }, 'PUT'));
  const created = await company(buyer, 'Referred One', code);
  check('the company is saved and the response has no extra fields', created.status === 200 && !('created' in created.data.brand), created.raw);
  const brand1 = created.data.brand.id;
  const row = (id) => sql(`SELECT coalesce(referred_by::text,'none') FROM ctmarket.brands WHERE id=${id}`);
  check('a company created through the link is attributed', row(brand1) === String(aid));
  const brand2 = (await company(buyer2, 'Referred Two', 'nosuchcode1')).data.brand.id;
  check('an unknown code is ignored', row(brand2) === 'none');
  const selfBrand = (await company(partner, 'Own Company', code)).data.brand.id;
  check('a person cannot refer their own company', row(selfBrand) === 'none');
  const sameEmail = (await company(friend, 'Same Email Co', code, partner.email)).data.brand.id;
  check('a company with the affiliate’s email is not counted', row(sameEmail) === 'none');
  await company(buyer2, 'Referred Two Renamed', code);
  check('saving again later does not attach a link afterwards', row(brand2) === 'none');
  await company(buyer, 'Referred One Renamed', 'other1234');
  check('a link cannot be swapped later', row(brand1) === String(aid));

  // ---- the first monthly payment ----
  const subscribe = (brandId, subId) => sql(`INSERT INTO ctmarket.subscriptions (brand_id, plan_id, provider_id, status) VALUES (${brandId}, ${planId}, '${subId}', 'created') RETURNING id`);
  subscribe(brand1, `sub_a1_${run}`);
  check('no money yet, so no commission', (await api(partner, '/affiliate')).data.affiliate.paying === 0);
  const first = await charge(`sub_a1_${run}`, `pay_a1_${run}`, 1_000_000);
  check('the payment is accepted', first.status === 200, first.raw);
  await charge(`sub_a1_${run}`, `pay_a1_${run}`, 1_000_000);
  await charge(`sub_a1_${run}`, `pay_a1_2_${run}`, 1_000_000);
  check('one commission only, even for repeats and later months', sql(`SELECT count(*) FROM ctmarket.affiliate_commissions WHERE affiliate_id=${aid}`) === '1');
  check('it is 25 percent of the first payment', sql(`SELECT amount_paise FROM ctmarket.affiliate_commissions WHERE affiliate_id=${aid}`) === '250000');
  let d = (await api(partner, '/affiliate')).data.affiliate;
  check('it is held, not payable', d.holding_paise === 250000 && d.payable_paise === 0 && d.paying === 1 && d.signups === 1, d);
  check('the dashboard names no company', !JSON.stringify(d.referrals).match(/Referred|Pvt|@example/), d.referrals);
  check('the person is told', (await api(partner, '/notifications')).data.some((n) => /earned a commission/i.test(n.title)));

  // ---- no commission without a link, and none for an unreferred company ----
  subscribe(brand2, `sub_a2_${run}`);
  await charge(`sub_a2_${run}`, `pay_a2_${run}`, 1_000_000);
  check('a company without a link earns nothing', sql(`SELECT count(*) FROM ctmarket.affiliate_commissions WHERE brand_id=${brand2}`) === '0');

  // ---- a plan priced in dollars ----
  const usd = (await api(boss, '/admin/plans', { name: `Dollar plan ${run}`, price_minor: 5900, currency: 'USD', credits: 60 })).data.id;
  const dollar = async (tag, extra) => {
    const id = (await company(await account(`af-${tag}`), `Dollar ${tag}`, code)).data.brand.id;
    sql(`INSERT INTO ctmarket.subscriptions (brand_id, plan_id, provider_id, status) VALUES (${id}, ${usd}, 'sub_${tag}_${run}', 'created') RETURNING id`);
    const paid = await charge(`sub_${tag}_${run}`, `pay_${tag}_${run}`, 5900, extra);
    return { id, paid, amount: sql(`SELECT coalesce(max(amount_paise),0) FROM ctmarket.affiliate_commissions WHERE brand_id=${id}`) };
  };
  const withRupees = await dollar('usd1', { currency: 'USD', base_currency: 'INR', base_amount: 500_000 });
  check('a dollar payment is accepted', withRupees.paid.status === 200, withRupees.paid.raw);
  check('its commission is 25 percent of the rupee value', withRupees.amount === '125000', withRupees.amount);
  const without = await dollar('usd2', { currency: 'USD' });
  check('without a rupee value the payment still works and no commission is invented', without.paid.status === 200 && without.amount === '0', without.amount);
  sql(`DELETE FROM ctmarket.affiliate_commissions WHERE brand_id=${withRupees.id}`);
  sql(`UPDATE ctmarket.brands SET referred_by=NULL WHERE id IN (${withRupees.id}, ${without.id})`);

  // ---- payout rules ----
  check('nothing is payable while it is held', (await api(boss, '/admin/affiliate-payouts', { affiliate_id: aid })).code === 'DETAILS');
  check('invalid payout details are refused', (await api(partner, '/affiliate/payout-details', { legal_name: 'Priya', method: 'upi', upi_id: 'bad' }, 'PUT')).status === 400);
  const saved = await api(partner, '/affiliate/payout-details', { legal_name: 'Priya Sharma', method: 'upi', upi_id: 'priya@okbank' }, 'PUT');
  check('payout details are saved and only a hint is shown', saved.data?.payout_hint === 'UPI pr***@okbank' && !JSON.stringify((await api(partner, '/affiliate')).data).includes('priya@okbank'), saved.raw);
  check('held money cannot be paid out', (await api(boss, '/admin/affiliate-payouts', { affiliate_id: aid })).code === 'BELOW_MINIMUM');
  sql(`UPDATE ctmarket.affiliate_commissions SET releases_at = now() - interval '1 day' WHERE affiliate_id=${aid}`);
  d = (await api(partner, '/affiliate')).data.affiliate;
  check('after the hold it is payable', d.payable_paise === 250000 && d.holding_paise === 0, d);
  check('a person who is not finance cannot prepare', (await api(nobody, '/admin/affiliate-payouts', { affiliate_id: aid })).status === 403);
  const lists = (await api(boss, '/admin/list/affiliate_balances')).data;
  check('finance see the balance', lists.some((b) => b.id === aid && b.payable_paise === 250000), lists);
  const prepared = await api(boss, '/admin/affiliate-payouts', { affiliate_id: aid });
  check('a payout is prepared for the full amount', prepared.status === 201 && prepared.data.amount_paise === 250000, prepared.raw);
  const pid = prepared.data.id;
  check('it cannot be prepared twice', (await api(boss, '/admin/affiliate-payouts', { affiliate_id: aid })).status === 409);
  check('payable drops to zero while it is in a payout', (await api(partner, '/affiliate')).data.affiliate.payable_paise === 0);
  check('the person who prepared cannot approve', (await api(boss, `/admin/affiliate-payouts/${pid}`, { action: 'approve' })).code === 'TWO_PEOPLE');
  check('it cannot be paid before approval', (await api(second, `/admin/affiliate-payouts/${pid}`, { action: 'paid', reference: 'UTR1234' })).code === 'STATE');
  check('a second person approves', (await api(second, `/admin/affiliate-payouts/${pid}`, { action: 'approve' })).data?.status === 'approved');
  check('paying needs a reference', (await api(second, `/admin/affiliate-payouts/${pid}`, { action: 'paid' })).status === 400);
  check('a commission in a payout cannot be cancelled', (await api(boss, `/admin/affiliate-commissions/${sql(`SELECT id FROM ctmarket.affiliate_commissions WHERE affiliate_id=${aid}`)}/void`, { reason: 'refunded' })).code === 'STATE');
  check('it is marked paid with a reference', (await api(second, `/admin/affiliate-payouts/${pid}`, { action: 'paid', reference: 'UTR1234' })).data?.status === 'paid');
  d = (await api(partner, '/affiliate')).data.affiliate;
  check('the person sees it as paid', d.paid_paise === 250000 && d.payouts[0].reference === 'UTR1234', d);
  check('the payout details can be read by finance and the reading is logged',
    (await api(second, `/admin/affiliates/${aid}/payout-details`)).data?.upi_id === 'priya@okbank' && sql("SELECT count(*) FROM ctmarket.audit_events WHERE action='affiliate_payout_details.viewed'") === '1');

  // ---- cancelling and a failed payout ----
  const brand3 = (await company(buyer3, 'Referred Three', code)).data.brand.id;
  subscribe(brand3, `sub_a3_${run}`);
  await charge(`sub_a3_${run}`, `pay_a3_${run}`, 1_000_000);
  const c3 = sql(`SELECT id FROM ctmarket.affiliate_commissions WHERE brand_id=${brand3}`);
  check('finance can cancel a held commission for a refund', (await api(boss, `/admin/affiliate-commissions/${c3}/void`, { reason: 'The company was refunded' })).data?.status === 'void');
  check('a cancelled commission is not owed', (await api(partner, '/affiliate')).data.affiliate.holding_paise === 0);
  check('it cannot be cancelled twice', (await api(boss, `/admin/affiliate-commissions/${c3}/void`, { reason: 'again please' })).code === 'STATE');

  // a payout that fails puts the money back
  const brand4 = (await company(await account('af-b4'), 'Referred Four', code)).data.brand.id;
  subscribe(brand4, `sub_a4_${run}`);
  await charge(`sub_a4_${run}`, `pay_a4_${run}`, 1_000_000);
  sql(`UPDATE ctmarket.affiliate_commissions SET releases_at = now() - interval '1 day' WHERE brand_id=${brand4}`);
  const p2 = (await api(boss, '/admin/affiliate-payouts', { affiliate_id: aid })).data;
  check('a second payout is prepared for the new commission only', p2?.amount_paise === 250000, p2);
  check('a failed payout puts the money back', (await api(second, `/admin/affiliate-payouts/${p2.id}`, { action: 'fail', note: 'Account closed' })).data?.status === 'failed' && (await api(partner, '/affiliate')).data.affiliate.payable_paise === 250000);

  // ---- suspension ----
  check('staff can switch a link off', (await api(boss, `/admin/affiliates/${aid}`, { status: 'suspended', note: 'Misleading ads' })).data?.status === 'suspended');
  check('a switched-off link is not counted', (await call(`${API}/public/affiliates/${code}/visit`, { body: {} })).data.valid === false);
  const brand5 = (await company(await account('af-b5'), 'Referred Five', code)).data.brand.id;
  check('a switched-off link brings no new referral', row(brand5) === 'none');
  check('the admin lists show the program', (await api(boss, '/admin/list/affiliates')).data.length >= 2 && (await api(boss, '/admin/list/affiliate_commissions')).data.length === 3 && (await api(boss, '/admin/list/affiliate_payouts')).data.length === 2);
  check('the overview counts work waiting', typeof (await api(boss, '/admin/overview')).data.work.affiliates_to_decide === 'number');

  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
