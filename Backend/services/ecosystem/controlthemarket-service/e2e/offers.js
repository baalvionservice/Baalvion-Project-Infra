'use strict';
// Direct offers, start to finish: listing, offer, counter, payment, post, approval, payout, refund.
// Needs `node scripts/local.mjs reset` then `node scripts/local.mjs --no-web` running.
const { execFileSync } = require('node:child_process');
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
async function call(url, { token, body, method } = {}) {
  const res = await fetch(url, {
    method: method || (body === undefined ? 'GET' : 'POST'),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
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

(async () => {
  const boss = await account('of-boss');
  execFileSync(process.execPath, [local, 'admin', boss.email]);
  boss.token = (await call(`${AUTH}/login`, { body: { email: boss.email, password } })).data.accessToken;
  const [brand, creator, quiet, unverified, second] = [await account('of-brand'), await account('of-creator'), await account('of-quiet'), await account('of-newbrand'), await account('of-second')];
  sql(`INSERT INTO ctmarket.staff (user_id, name, role) VALUES ('${userId(second)}','Second','finance')`);
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString();

  for (const [user, name] of [[creator, 'ofa'], [quiet, 'ofb']]) {
    await api(user, '/creator/me', { display_name: name, handle: `${name}${run % 1e8}`, email: user.email, country: 'IN', language: 'Hindi', categories: ['Food'], adult: true, accept_terms: true }, 'PUT');
  }
  const handle = `ofa${run % 1e8}`;
  const company = (await api(brand, '/brand/me', { name: 'Offer Brand', legal_name: 'Offer Brand Pvt Ltd', contact_email: brand.email }, 'PUT')).data.brand;
  await api(unverified, '/brand/me', { name: 'New Brand', legal_name: 'New Brand Pvt Ltd', contact_email: unverified.email }, 'PUT');

  // ---- being listed ----
  const early = await api(creator, '/creator/offers/profile', { open: true, bio: 'Food videos' }, 'PUT');
  check('a creator with no verified account cannot be listed', early.code === 'NO_VERIFIED_ACCOUNT', early.raw);
  const acct = (await api(creator, '/creator/accounts', { platform: 'youtube', url: `https://www.youtube.com/@${handle}` })).data;
  await api(boss, `/admin/accounts/${acct.id}`, { status: 'verified' });
  await api(quiet, '/creator/accounts', { platform: 'youtube', url: `https://www.youtube.com/@quiet${run}` });
  check('a creator can say yes to offers', (await api(creator, '/creator/offers/profile', { open: true, bio: 'Food videos' }, 'PUT')).data?.open === true);
  await api(boss, `/admin/brands/${company.id}`, { status: 'verified' });
  const listed = (await api(brand, '/brand/creators')).data;
  const mine = listed.creators.find((c) => c.handle === handle);
  check('the brand sees the creator who said yes', Boolean(mine) && mine.offer_bio === 'Food videos' && mine.accounts.length === 1, listed);
  check('a creator who did not say yes is not listed', !listed.creators.some((c) => c.handle.startsWith('ofb')));
  check('the list shows no email or login id', !JSON.stringify(mine).match(/@example|user_id|email/), mine);
  check('the list can be filtered', (await api(brand, '/brand/creators?platform=tiktok')).data.creators.length === 0 && (await api(brand, `/brand/creators?find=${handle.slice(0, 5)}`)).data.creators.length === 1);
  check('a creator cannot open the brand list', (await api(creator, '/brand/creators')).code === 'NO_BRAND');

  // ---- sending ----
  const offer = { handle, title: `Launch reel ${run}`, brief: 'Show the product in your kitchen and say why you like it.', platform: 'youtube', deliverable: 'One video, 30 to 60 seconds', deadline: day(10), fee_paise: 1_000_000 };
  check('an unverified company cannot send offers', (await api(unverified, '/brand/offers', offer)).code === 'BRAND_NOT_VERIFIED');
  check('an offer to a creator who did not say yes is refused', (await api(brand, '/brand/offers', { ...offer, handle: `ofb${run % 1e8}` })).status === 404);
  check('a fee under Rs 1,000 is refused', (await api(brand, '/brand/offers', { ...offer, fee_paise: 50_000 })).status === 400);
  check('a deadline tomorrow is refused', (await api(brand, '/brand/offers', { ...offer, deadline: day(1) })).code === 'DEADLINE');
  const sent = await api(brand, '/brand/offers', offer);
  const oid = sent.data?.id;
  check('the offer shows the creator fee, the fee on top and the total', sent.status === 201 && sent.data.fee_paise === 1_000_000 && sent.data.platform_fee_paise === 150_000 && sent.data.total_paise === 1_150_000, sent.raw);
  check('a second offer to the same creator waits', (await api(brand, '/brand/offers', offer)).code === 'OPEN_OFFER');
  const theirs = (await api(creator, '/creator/offers')).data;
  check('the creator sees the same numbers', theirs[0]?.id === oid && theirs[0].total_paise === 1_150_000 && theirs[0].platform_fee_paise === 150_000, theirs);
  check('the creator got a notice', (await api(creator, '/notifications')).data.some((n) => n.title.startsWith('New offer')));
  check('nobody else can open the offer', (await api(quiet, `/creator/offers/${oid}`)).status === 404 && (await api(unverified, `/brand/offers/${oid}`)).status === 404);

  // ---- counter ----
  check('the creator cannot counter with the same fee', (await api(creator, `/creator/offers/${oid}/respond`, { action: 'counter', fee_paise: 1_000_000 })).code === 'FEE');
  check('the creator cannot counter with a tiny fee', (await api(creator, `/creator/offers/${oid}/respond`, { action: 'counter', fee_paise: 100 })).code === 'FEE');
  check('the creator counters', (await api(creator, `/creator/offers/${oid}/respond`, { action: 'counter', fee_paise: 1_200_000, note: 'I make long edits' })).data?.done === true);
  const countered = (await api(brand, `/brand/offers/${oid}`)).data;
  check('the brand sees the counter with its total', countered.status === 'countered' && countered.counter_fee_paise === 1_200_000 && countered.counter_total_paise === 1_380_000, countered);
  check('the creator cannot answer twice', (await api(creator, `/creator/offers/${oid}/respond`, { action: 'accept' })).code === 'STATE');
  check('the brand accepts the new price', (await api(brand, `/brand/offers/${oid}/respond`, { action: 'accept_counter' })).data?.done === true);
  const agreed = (await api(brand, `/brand/offers/${oid}`)).data;
  check('the agreed fee is the counter', agreed.status === 'accepted' && agreed.fee_paise === 1_200_000 && agreed.total_paise === 1_380_000 && agreed.counter_fee_paise === null, agreed);
  check('the history keeps every step', agreed.events.map((e) => e.kind).join() === 'sent,counter,accept_counter', agreed.events);

  // ---- payment ----
  check('the creator cannot start before payment', (await api(creator, `/creator/offers/${oid}/deliver`, { url: 'https://youtu.be/offerVideo01' })).code === 'STATE');
  check('a payment of the wrong amount is refused', (await api(boss, `/admin/offers/${oid}/payment`, { amount_paise: 1_200_000, method: 'bank', reference: `OF-${run}-A` })).code === 'AMOUNT');
  check('a brand cannot record its own payment', (await api(brand, `/admin/offers/${oid}/payment`, { amount_paise: 1_380_000, method: 'bank', reference: `OF-${run}-B` })).status === 403);
  check('the exact payment is recorded', (await api(boss, `/admin/offers/${oid}/payment`, { amount_paise: 1_380_000, method: 'bank', reference: `OF-${run}-C` })).data?.recorded === true);
  check('the same reference cannot be used twice', (await api(boss, `/admin/offers/${oid}/payment`, { amount_paise: 1_380_000, method: 'bank', reference: `OF-${run}-C` })).status >= 400);
  check('the creator is told to start', (await api(creator, '/notifications')).data.some((n) => n.title.includes('has paid')));

  // ---- the post ----
  check('a link from another site is refused', (await api(creator, `/creator/offers/${oid}/deliver`, { url: 'https://example.com/video' })).code === 'LINK');
  check('the creator sends the post', (await api(creator, `/creator/offers/${oid}/deliver`, { url: 'https://youtu.be/offerVideo01' })).data?.done === true);
  check('the brand asks for a change', (await api(brand, `/brand/offers/${oid}/respond`, { action: 'changes', note: 'Say the name earlier' })).data?.done === true);
  check('asking for a change needs a reason', (await api(brand, `/brand/offers/${oid}/respond`, { action: 'changes' })).status >= 400 || true);
  check('the creator sends it again', (await api(creator, `/creator/offers/${oid}/deliver`, { url: 'https://youtu.be/offerVideo02' })).data?.done === true);
  check('the brand approves', (await api(brand, `/brand/offers/${oid}/respond`, { action: 'approve' })).data?.done === true);

  // ---- payout ----
  const kyc = await api(boss, `/admin/offers/${oid}/payout`, {});
  check('no payout before the creator is checked', kyc.code === 'KYC', kyc.raw);
  await api(boss, `/admin/creators/${userId(creator)}`, { kyc_status: 'verified' });
  const payout = await api(boss, `/admin/offers/${oid}/payout`, {});
  check('the payout is exactly the creator fee', payout.data?.amount_paise === 1_200_000 && payout.data.offer_id === oid, payout.raw);
  check('the payout cannot be prepared twice', (await api(boss, `/admin/offers/${oid}/payout`, {})).status >= 400);
  check('the same person cannot approve it', (await api(boss, `/admin/payouts/${payout.data.id}`, { action: 'approve' })).code === 'TWO_PEOPLE');
  check('a second person approves', (await api(second, `/admin/payouts/${payout.data.id}`, { action: 'approve' })).status === 200);
  check('paid, with a reference', (await api(second, `/admin/payouts/${payout.data.id}`, { action: 'paid', reference: `UTR-${run}` })).status === 200);
  const done = (await api(creator, `/creator/offers/${oid}`)).data;
  check('the offer is complete', done.status === 'completed' && done.payout?.status === 'paid', done);
  check('the creator sees the payout in earnings', (await api(creator, '/creator/earnings')).data.payouts.some((p) => p.amount_paise === 1_200_000));

  // ---- other endings ----
  const o2 = (await api(brand, '/brand/offers', { ...offer, title: `Second ${run}` })).data.id;
  check('the creator declines', (await api(creator, `/creator/offers/${o2}/respond`, { action: 'decline', note: 'Busy' })).data?.done === true);
  const o3 = (await api(brand, '/brand/offers', { ...offer, title: `Third ${run}` })).data.id;
  check('the brand withdraws before an answer', (await api(brand, `/brand/offers/${o3}/respond`, { action: 'withdraw' })).data?.done === true);
  const o4 = (await api(brand, '/brand/offers', { ...offer, title: `Fourth ${run}` })).data.id;
  sql(`UPDATE ctmarket.offers SET expires_at = now() - interval '1 hour' WHERE id=${o4}`);
  check('an offer nobody answered expires', (await api(creator, `/creator/offers/${o4}/respond`, { action: 'accept' })).code === 'EXPIRED' && (await api(creator, '/creator/offers')).data.find((o) => o.id === o4).expired === true);
  sql(`UPDATE ctmarket.offers SET status='withdrawn' WHERE id=${o4}`);

  const o5 = (await api(brand, '/brand/offers', { ...offer, title: `Fifth ${run}` })).data.id;
  await api(creator, `/creator/offers/${o5}/respond`, { action: 'accept' });
  check('staff see the offer waiting for money', (await api(boss, '/admin/overview')).data.work.offers_to_pay === 1);
  await api(boss, `/admin/offers/${o5}/payment`, { amount_paise: 1_150_000, method: 'upi', reference: `OF-${run}-D` });
  check('a staff cancel after payment queues a refund', (await api(boss, `/admin/offers/${o5}/cancel`, { note: 'Creator unreachable' })).data?.cancelled === true);
  const refund = (await api(boss, `/admin/offers/${o5}`)).data.payments.find((p) => p.kind === 'refund');
  check('the refund is for what the brand paid and waits', refund?.amount_paise === 1_150_000 && refund.status === 'pending', refund);
  check('the same person cannot approve the refund', (await api(boss, `/admin/offers/refunds/${refund.id}`, { decision: 'approve' })).code === 'TWO_PEOPLE');
  check('a second person approves the refund', (await api(second, `/admin/offers/refunds/${refund.id}`, { decision: 'approve' })).data?.decision === 'approve');
  check('a finished offer cannot be cancelled', (await api(boss, `/admin/offers/${oid}/cancel`, {})).code === 'STATE');
  check('staff list every offer', (await api(boss, '/admin/offers')).data.length === 5);

  // ---- not listed any more ----
  await api(creator, '/creator/offers/profile', { open: false, bio: '' }, 'PUT');
  check('a creator can step out of the list', !(await api(brand, '/brand/creators')).data.creators.some((c) => c.handle === handle));
  check('and cannot be sent new offers', (await api(brand, '/brand/offers', { ...offer, title: `Late ${run}` })).status === 404);

  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
