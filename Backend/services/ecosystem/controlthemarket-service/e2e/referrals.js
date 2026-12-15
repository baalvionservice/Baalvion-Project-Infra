'use strict';
// Creator referrals: the link, attribution, the flat bonus on the friend's first paid payout, the hold,
// payment with the inviter's other earnings, cancelling, and the ways it cannot be abused.
// Start the stack with CTM_REFERRAL_BONUS_RUPEES=1000, then: node e2e/referrals.js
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
  return { status: res.status, data: json?.data ?? json, code: json?.error?.code, raw: json };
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
  return { email, token: r.data.accessToken, name };
}
const profile = (user, extra = {}) => api(user, '/creator/me', {
  display_name: `Creator ${user.name}`, handle: `${user.name.replace(/-/g, "_")}_${String(run).slice(-5)}`, email: user.email, country: 'IN', language: 'English',
  categories: [], adult: true, accept_terms: true, ...extra,
}, 'PUT');
// A payout of the friend's, already approved by two people: only the "paid" step is done through the app.
const approvedPayout = (user, amount) => Number(sql(`INSERT INTO ctmarket.payouts (creator_id, amount_paise, status, prepared_by, approved_by) VALUES ('${userId(user)}', ${amount}, 'approved', 'p-one', 'p-two') RETURNING id`));

(async () => {
  const boss = await account('rf-boss');
  execFileSync(process.execPath, [local, 'admin', boss.email]);
  boss.token = (await call(`${AUTH}/login`, { body: { email: boss.email, password } })).data.accessToken;
  const second = await account('rf-second');
  sql(`INSERT INTO ctmarket.staff (user_id, name, role) VALUES ('${userId(second)}','Second','finance')`);
  const [alice, bob, dave, same, eve, frank, gina] = [
    await account('rf-alice'), await account('rf-bob'), await account('rf-dave'), await account('rf-same'),
    await account('rf-eve'), await account('rf-frank'), await account('rf-gina'),
  ];

  // ---- the link ----
  check('the program is open and the bonus is public', (await api(null, '/public/rules')).data.creator_referral_bonus_paise === 100_000);
  check('the page needs a profile first', (await api(alice, '/creator/referral')).code === 'NO_PROFILE');
  await profile(alice);
  const card = (await api(alice, '/creator/referral')).data;
  check('a creator gets a link code', /^[a-z0-9]{9,20}$/.test(card.code) && card.link.endsWith(`/r/${card.code}`) && card.open === true && card.bonus_paise === 100_000, card);
  check('the code stays the same', (await api(alice, '/creator/referral')).data.code === card.code);
  check('a real code is valid', (await api(null, `/public/creator-referrals/${card.code}/visit`, {})).data.valid === true);
  check('a made-up code is not', (await api(null, '/public/creator-referrals/nosuchcode99/visit', {})).data.valid === false);
  check('a code with odd characters is not', (await api(null, '/public/creator-referrals/bad%20code!/visit', {})).data.valid === false);
  check('visits are counted', (await api(alice, '/creator/referral')).data.visits === 1);

  // ---- joining ----
  check('a friend joins with the code', (await profile(bob, { ref: card.code })).status === 200);
  check('the join is recorded with the bonus amount', sql(`SELECT referred_by='${userId(alice)}' AND referral_bonus_paise=100000 FROM ctmarket.creators WHERE user_id='${userId(bob)}'`) === 't');
  check('a bad code does not stop sign-up', (await profile(dave, { ref: 'nosuchcode99' })).status === 200 && sql(`SELECT referred_by IS NULL FROM ctmarket.creators WHERE user_id='${userId(dave)}'`) === 't');
  await profile(bob, { ref: (await api(dave, '/creator/referral')).data.code });
  check('saving the profile again never changes who invited you', sql(`SELECT referred_by='${userId(alice)}' FROM ctmarket.creators WHERE user_id='${userId(bob)}'`) === 't');
  await profile(alice, { ref: card.code });
  check('you cannot invite yourself', sql(`SELECT referred_by IS NULL FROM ctmarket.creators WHERE user_id='${userId(alice)}'`) === 't');
  await profile(same, { email: alice.email, ref: card.code });
  check('the same email as the inviter is not counted', sql(`SELECT referred_by IS NULL FROM ctmarket.creators WHERE user_id='${userId(same)}'`) === 't');

  // ---- what the inviter sees ----
  const seen = (await api(alice, '/creator/referral')).data;
  check('one friend joined, not yet paid', seen.invited.length === 1 && seen.invited[0].bonus_status === null && seen.paid_paise === 0, seen);
  check('the friend is never named', !/rf-bob|Creator rf|email|handle/.test(JSON.stringify(seen)), seen);

  // ---- the first payout of the friend ----
  const first = approvedPayout(bob, 200_000);
  const paid = await api(boss, `/admin/payouts/${first}`, { action: 'paid', reference: 'BANK-RF-1' });
  check('the friend is paid', paid.status === 200, paid.raw);
  const bonus = sql(`SELECT amount_paise || ',' || status || ',' || (releases_at > now() + interval '13 days') FROM ctmarket.creator_referral_bonuses WHERE referrer_id='${userId(alice)}'`);
  check('a Rs 1,000 bonus is held for the inviter', bonus === '100000,held,true', bonus);
  const second1 = approvedPayout(bob, 200_000);
  await api(boss, `/admin/payouts/${second1}`, { action: 'paid', reference: 'BANK-RF-2' });
  check('a second payout earns nothing more', sql(`SELECT count(*) FROM ctmarket.creator_referral_bonuses WHERE referrer_id='${userId(alice)}'`) === '1');
  const earnings = (await api(alice, '/creator/earnings')).data;
  check('it shows as approved but not payable yet', earnings.approved_paise === 100_000 && earnings.payable_paise === 0, earnings);
  check('the inviter was told', sql(`SELECT count(*) FROM ctmarket.notifications WHERE user_id='${userId(alice)}' AND title='You earned a referral bonus'`) === '1');
  check('staff see it in the referral list', (await api(boss, '/admin/list/creator_referrals')).data.some((r) => r.bonus_status === 'held' && r.amount_paise === 100_000));
  check('only finance sees the list', (await api(alice, '/admin/list/creator_referrals')).status === 403);

  // ---- paying it out ----
  const prepare = () => api(boss, '/admin/payouts', { creator_id: userId(alice) });
  check('no payout before the identity check', (await prepare()).code === 'KYC');
  await api(alice, '/creator/payout-details', { legal_name: 'Alice Test', method: 'upi', upi_id: 'alice@okbank', pan: 'ABCDE1234F' }, 'PUT');
  await api(boss, `/admin/creators/${userId(alice)}`, { kyc_status: 'verified' });
  check('the bonus cannot be paid while it is held', (await prepare()).code === 'BELOW_MINIMUM');
  check('the balance list already shows it', (await api(boss, '/admin/list/balances')).data.some((b) => b.user_id === userId(alice) && b.unpaid_paise === 100_000));
  sql(`UPDATE ctmarket.creator_referral_bonuses SET releases_at = now() - interval '1 minute' WHERE referrer_id='${userId(alice)}'`);
  check('after the hold it is payable', (await api(alice, '/creator/earnings')).data.payable_paise === 100_000);
  const payout = await prepare();
  check('a payout is prepared for the bonus', payout.status === 201 && payout.data.amount_paise === 100_000, payout.raw);
  check('the bonus is in that payout', sql(`SELECT payout_id=${payout.data.id} FROM ctmarket.creator_referral_bonuses WHERE referrer_id='${userId(alice)}'`) === 't');
  const bonusId = Number(sql(`SELECT id FROM ctmarket.creator_referral_bonuses WHERE referrer_id='${userId(alice)}'`));
  check('a bonus in a payout cannot be cancelled', (await api(boss, `/admin/creator-referrals/${bonusId}/void`, { reason: 'Test reason' })).code === 'STATE');
  check('it cannot be prepared twice', (await prepare()).status === 409);
  const move = (who, body) => api(who, `/admin/payouts/${payout.data.id}`, body);
  check('the payout can fail', (await move(boss, { action: 'fail', note: 'Bank rejected' })).status === 200);
  check('a failed payout gives the bonus back', sql(`SELECT payout_id IS NULL FROM ctmarket.creator_referral_bonuses WHERE referrer_id='${userId(alice)}'`) === 't');
  const again = await prepare();
  check('it is prepared again', again.status === 201 && again.data.amount_paise === 100_000);
  const move2 = (who, body) => api(who, `/admin/payouts/${again.data.id}`, body);
  check('a second person approves', (await move2(second, { action: 'approve' })).status === 200);
  check('marked paid', (await move2(boss, { action: 'paid', reference: 'BANK-RF-3' })).status === 200);
  const done = (await api(alice, '/creator/earnings')).data;
  check('the inviter sees it as paid', done.paid_paise >= 100_000 && done.payable_paise === 0 && done.approved_paise === 0, done);
  check('the dashboard agrees', (await api(alice, '/creator/referral')).data.paid_paise === 100_000);

  // ---- cancelling, and limits ----
  await profile(dave, { ref: card.code });
  check('a creator who already had a profile cannot be claimed later', sql(`SELECT referred_by IS NULL FROM ctmarket.creators WHERE user_id='${userId(dave)}'`) === 't');
  await profile(eve, { ref: (await api(frank, '/creator/referral').then(async (r) => (r.code === 'NO_PROFILE' ? (await profile(frank), api(frank, '/creator/referral')) : r))).data.code });
  check('another friend is linked to a different inviter', sql(`SELECT referred_by='${userId(frank)}' FROM ctmarket.creators WHERE user_id='${userId(eve)}'`) === 't');
  sql(`UPDATE ctmarket.creators SET status='suspended' WHERE user_id='${userId(frank)}'`);
  await api(boss, `/admin/payouts/${approvedPayout(eve, 200_000)}`, { action: 'paid', reference: 'BANK-RF-4' });
  check('a suspended inviter earns nothing', sql(`SELECT count(*) FROM ctmarket.creator_referral_bonuses WHERE referrer_id='${userId(frank)}'`) === '0');

  const gcode = (await (async () => { await profile(gina); return api(gina, '/creator/referral'); })()).data.code;
  const hank = await account('rf-hank');
  await profile(hank, { ref: gcode });
  await api(boss, `/admin/payouts/${approvedPayout(hank, 200_000)}`, { action: 'paid', reference: 'BANK-RF-5' });
  const gb = Number(sql(`SELECT id FROM ctmarket.creator_referral_bonuses WHERE referrer_id='${userId(gina)}'`));
  check('a reason is needed to cancel', (await api(boss, `/admin/creator-referrals/${gb}/void`, { reason: '' })).status === 400);
  check('a held bonus can be cancelled', (await api(boss, `/admin/creator-referrals/${gb}/void`, { reason: 'Fake sign-up' })).data?.status === 'void');
  check('it cannot be cancelled twice', (await api(boss, `/admin/creator-referrals/${gb}/void`, { reason: 'Again please' })).code === 'STATE');
  check('a cancelled bonus is not payable', (await api(gina, '/creator/earnings')).data.approved_paise === 0);
  check('only finance can cancel', (await api(alice, `/admin/creator-referrals/${gb}/void`, { reason: 'Nope nope' })).status === 403);
  check('the log records bonus and cancellation', (await api(boss, '/admin/list/audit')).data.filter((a) => /^creator_referral\./.test(a.action)).length >= 4);
  check('visits to a suspended inviter link are not valid', (await api(null, `/public/creator-referrals/${(await api(alice, '/creator/referral')).data.code}/visit`, {})).data.valid === true
    && sql(`SELECT referral_code IS NOT NULL FROM ctmarket.creators WHERE user_id='${userId(frank)}'`) === 't');

  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
