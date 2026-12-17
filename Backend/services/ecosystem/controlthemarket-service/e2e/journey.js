'use strict';
// Whole journey against the real login service and a throwaway database.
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
  return { status: res.status, data: json?.data ?? json, code: json?.error?.code, raw: json };
}
const api = (user, p, body, method) => call(API + p, { token: user?.token, body, method });

const password = 'Str0ng-Passw0rd!9x';
async function account(name) {
  const email = `${name}@example.com`;
  const r = await call(`${AUTH}/register`, { body: { email, password, fullName: `Test ${name}` } });
  if (!r.data?.accessToken) throw new Error(`sign up failed for ${name}: ${JSON.stringify(r.raw)}`);
  return { email, token: r.data.accessToken };
}
async function makeAdmin(name) {
  const user = await account(name);
  execFileSync(process.execPath, [local, 'admin', user.email]);
  const login = await call(`${AUTH}/login`, { body: { email: user.email, password } });
  return { ...user, token: login.data.accessToken };
}

(async () => {
  const [boss, second, brand, otherBrand, creator, rival] = [
    await makeAdmin('boss'), await makeAdmin('second'), await account('brand'), await account('otherbrand'), await account('creator'), await account('rival'),
  ];

  check('no token is refused', (await api(null, '/creator/me')).status === 401);
  check('a creator cannot open staff pages', (await api(creator, '/admin/overview')).code === 'NOT_STAFF');

  // Creators
  const profile = (handle) => ({ display_name: handle, handle, email: `${handle}@example.com`, country: 'IN', language: 'Hindi', categories: ['Food'], adult: true, accept_terms: true });
  check('under 18 is refused', (await api(creator, '/creator/me', { ...profile('maya'), adult: false }, 'PUT')).code === 'AGE');
  check('creator profile', (await api(creator, '/creator/me', profile('maya'), 'PUT')).status === 200);
  check('a handle typed like a name is cleaned', (await api(creator, '/creator/me', { ...profile('maya'), handle: '@Ma ya' }, 'PUT')).data?.profile?.handle === 'maya');
  check('handle cannot be taken twice', (await api(rival, '/creator/me', profile('MAYA'), 'PUT')).code === 'HANDLE_TAKEN');
  await api(rival, '/creator/me', profile('rival'), 'PUT');
  const acct = await api(creator, '/creator/accounts', { platform: 'youtube', url: 'https://youtube.com/@maya' });
  check('add a social account', acct.status === 201 && acct.data.check_code, acct.raw);
  const typed = await api(creator, '/creator/accounts', { platform: 'instagram', url: '@maya.films' });
  check('a username alone becomes the profile link', typed.data?.url === 'https://www.instagram.com/maya.films', typed);
  await api(creator, `/creator/accounts/${typed.data?.id}`, undefined, 'DELETE');
  check('same account cannot be claimed by another', (await api(rival, '/creator/accounts', { platform: 'youtube', url: 'https://youtube.com/@MAYA' })).code === 'ACCOUNT_TAKEN');
  const rivalAcct = await api(rival, '/creator/accounts', { platform: 'youtube', url: 'https://youtube.com/@rival' });
  for (const a of [acct, rivalAcct]) await api(boss, `/admin/accounts/${a.data.id}`, { status: 'verified' });

  // Brand and campaign
  const company = { name: 'Testbrand', legal_name: 'Testbrand Private Limited', contact_email: 'brand@example.com' };
  const saved = await api(brand, '/brand/me', company, 'PUT');
  check('company saved', saved.status === 200, saved.raw);
  await api(boss, `/admin/brands/${saved.data.brand.id}`, { status: 'verified' });
  const soon = (days) => new Date(Date.now() + days * 86_400_000).toISOString();
  const draft = await api(brand, '/brand/campaigns', {
    title: 'Launch film', objective: 'Awareness for a test product', brief: 'Show the product being used in daily life.',
    platforms: ['youtube'], starts_at: soon(-2), ends_at: soon(20), requested_budget_paise: 50_000_000,
  });
  check('campaign draft', draft.status === 201, draft.raw);
  const cid = draft.data.id;
  await api(otherBrand, '/brand/me', { ...company, name: 'Other', legal_name: 'Other Ltd' }, 'PUT');
  check('another brand cannot read it', (await api(otherBrand, `/brand/campaigns/${cid}`)).status === 404);
  await api(brand, `/brand/campaigns/${cid}/submit`, {});

  // Price: pool Rs 20,000, fee Rs 15,000, operations Rs 5,000
  const price = { creator_pool_paise: 2_000_000, service_fee_paise: 1_500_000, operations_paise: 500_000, settle_days: 0 };
  check('priced', (await api(boss, `/admin/campaigns/${cid}/price`, price)).status === 200);
  const receipt = (amount, reference) => api(boss, `/admin/campaigns/${cid}/funds`, { kind: 'receipt', amount_paise: amount, method: 'bank', reference });
  check('no money before the brand approves', (await receipt(4_000_000, 'UTR-0001')).code === 'NOT_APPROVED');
  check('brand approves the price', (await api(brand, `/brand/campaigns/${cid}/approve-price`, { accept_terms: true, allow_public_case_study: true })).status === 200);
  check('cannot go live unfunded', (await api(boss, `/admin/campaigns/${cid}/move`, { action: 'activate' })).status === 409);
  check('payment recorded', (await receipt(4_000_000, 'UTR-0001')).status === 201);
  check('the same payment cannot be counted twice', (await receipt(4_000_000, 'UTR-0001')).status === 409);
  check('activated', (await api(boss, `/admin/campaigns/${cid}/move`, { action: 'activate' })).status === 200);

  // Participation and posts
  const apply = (who) => api(who, `/creator/campaigns/${cid}/apply`, { accept_campaign_terms: true });
  check('creator applies', (await apply(creator)).status === 201);
  await apply(rival);
  const video = { platform: 'youtube', url: 'https://youtu.be/abcdEF12345', published_at: soon(-1), disclosed: true };
  check('cannot post before being accepted', (await api(creator, `/creator/campaigns/${cid}/posts`, video)).status === 404);
  for (const a of (await api(boss, '/admin/list/applications')).data) await api(boss, `/admin/applications/${a.id}`, { status: 'accepted' });
  check('undisclosed post refused', (await api(creator, `/creator/campaigns/${cid}/posts`, { ...video, disclosed: false })).code === 'DISCLOSURE');
  check('post from before the campaign refused', (await api(creator, `/creator/campaigns/${cid}/posts`, { ...video, published_at: soon(-10) })).code === 'WINDOW');
  const posted = await api(creator, `/creator/campaigns/${cid}/posts`, video);
  check('post submitted', posted.status === 201, posted.raw);
  check('same video under another link is refused', (await api(rival, `/creator/campaigns/${cid}/posts`, { ...video, url: 'https://www.youtube.com/watch?v=abcdEF12345' })).code === 'DUPLICATE');
  const pid = posted.data.id;
  check('one creator cannot report views on another post', (await api(rival, `/creator/posts/${pid}/views`, { views: 10, evidence_url: 'https://example.com/a.png' })).status === 404);

  const report = async (views) => {
    await api(creator, `/creator/posts/${pid}/views`, { views, evidence_url: 'https://example.com/proof.png' });
    return (await api(boss, '/admin/list/views')).data.find((s) => s.status === 'pending').id;
  };
  const verify = (snapshot) => api(boss, `/admin/views/${snapshot}`, { decision: 'verify' });
  const first = await report(1_200_000);
  check('an estimate is shown before checking', (await api(creator, '/creator/earnings')).data.estimated_unverified_paise === 1_200_000);
  check('views cannot be verified before the post is approved', (await verify(first)).code === 'POST_NOT_APPROVED');
  await api(boss, `/admin/posts/${pid}`, { status: 'approved' });
  check('Rs 12,000 accrued for 12 lakh views', (await verify(first)).data.amount_paise === 1_200_000);
  check('the same report cannot be verified twice', (await verify(first)).code === 'ALREADY_REVIEWED');

  // Two verifications at the same moment must not pay twice.
  const next = await report(5_000_000);
  const both = await Promise.all([verify(next), verify(next)]);
  check('racing verifications: one wins', both.filter((r) => r.status === 200).length === 1, both.map((r) => r.raw));
  const afterCap = (await api(brand, `/brand/campaigns/${cid}`)).data;
  check('rewards stop exactly at the Rs 20,000 pool', afterCap.accrued_paise === 2_000_000, afterCap.accrued_paise);
  check('campaign is marked capped', afterCap.status === 'capped');
  check('brand sees verified views', afterCap.views === 5_000_000);
  check('brand never sees creator contact or payout data', !/email|payout|phone/.test(JSON.stringify(afterCap.content)));

  // Public figures
  const stats = (await api(null, '/public/stats')).data;
  check('public total is the verified views', stats.views === 5_000_000, stats);
  check('public figures carry no money', !/paise|amount/.test(JSON.stringify(stats)));
  check('public case study listed', (await api(null, '/public/campaigns')).data[0]?.views === 5_000_000);

  // Leaderboard: only creators who choose it, only verified views
  check('nobody is listed until they choose', (await api(null, '/public/leaderboard')).data.length === 0);
  check('a creator can join the leaderboard', (await api(creator, '/creator/leaderboard', { show: true }, 'PUT')).data.on_leaderboard === true);
  const board = (await api(null, '/public/leaderboard')).data;
  check('the leaderboard shows the handle and verified views', board.length === 1 && board[0].views === 5_000_000 && board[0].videos === 1, board);
  check('it shows nothing private', !/email|phone|payout|user_id|paise/.test(JSON.stringify(board)), board);
  check('the 30 day view works', (await api(null, '/public/leaderboard?period=30d')).data.length === 1);
  check('a creator can leave the leaderboard', (await api(creator, '/creator/leaderboard', { show: false }, 'PUT')).status === 200 && (await api(null, '/public/leaderboard')).data.length === 0);
  check('the choice must be yes or no', (await api(creator, '/creator/leaderboard', { show: 'maybe' }, 'PUT')).status === 400);

  // Payout
  const userId = () => JSON.parse(Buffer.from(creator.token.split('.')[1], 'base64url')).sub;
  const prepare = () => api(boss, '/admin/payouts', { creator_id: userId() });
  check('no payout before identity check', (await prepare()).code === 'KYC');
  await api(creator, '/creator/payout-details', { legal_name: 'Maya Test', method: 'upi', upi_id: 'maya@okbank', pan: 'ABCDE1234F' }, 'PUT');
  await api(boss, `/admin/creators/${userId()}`, { kyc_status: 'verified' });
  check('no payout while the campaign is running', (await prepare()).code === 'BELOW_MINIMUM');
  await api(boss, `/admin/campaigns/${cid}/move`, { action: 'complete' });
  const dispute = await api(creator, '/creator/disputes', { post_id: pid, message: 'Please check the final view count.' });
  check('a disputed reward is held', (await prepare()).code === 'BELOW_MINIMUM');
  check('cannot reconcile with an open dispute', (await api(boss, `/admin/campaigns/${cid}/move`, { action: 'reconcile' })).code === 'OPEN_ITEMS');
  await api(boss, `/admin/disputes/${dispute.data.id}`, { resolution: 'Checked: the count is correct.' });
  const payout = await prepare();
  check('payout prepared for Rs 20,000', payout.data.amount_paise === 2_000_000, payout.raw);
  check('it cannot be prepared twice', (await prepare()).status === 409);
  const move = (who, body) => api(who, `/admin/payouts/${payout.data.id}`, body);
  check('the preparer cannot approve it', (await move(boss, { action: 'approve' })).code === 'TWO_PEOPLE');
  check('cannot mark paid before approval', (await move(boss, { action: 'paid', reference: 'BANK-1234' })).status === 409);
  check('a second person approves', (await move(second, { action: 'approve' })).status === 200);
  check('marked paid with a bank reference', (await move(boss, { action: 'paid', reference: 'BANK-1234' })).status === 200);
  const earned = (await api(creator, '/creator/earnings')).data;
  check('creator sees it as paid', earned.paid_paise === 2_000_000 && earned.payable_paise === 0, earned);

  // Refunds and reconciliation
  const refund = await api(boss, `/admin/campaigns/${cid}/funds`, { kind: 'refund', amount_paise: 500_000, method: 'bank', reference: 'REF-0001' });
  check('refund is requested', refund.status === 201, refund.raw);
  const entry = (await api(boss, '/admin/list/funding')).data.find((f) => f.kind === 'refund');
  check('the requester cannot approve their refund', (await api(boss, `/admin/refunds/${entry.id}`, { decision: 'approve' })).code === 'TWO_PEOPLE');
  check('money owed to creators cannot be refunded away', (await api(second, `/admin/refunds/${entry.id}`, { decision: 'approve' })).code === 'OWED_TO_CREATORS');
  check('reconciled', (await api(boss, `/admin/campaigns/${cid}/move`, { action: 'reconcile' })).status === 200);
  check('settled', (await api(boss, `/admin/campaigns/${cid}/move`, { action: 'settle' })).status === 200);

  // Enquiries and audit
  const enquiry = { name: 'A Person', email: 'person@example.com', topic: 'brand', message: 'We would like to run a pilot.' };
  check('contact form stored', (await api(null, '/public/enquiries', enquiry)).status === 201 && (await api(boss, '/admin/list/enquiries')).data.length === 1);
  await api(null, '/public/enquiries', { ...enquiry, website: 'spam' });
  check('bot submission is dropped', (await api(boss, '/admin/list/enquiries')).data.length === 1);
  check('money actions are in the audit log', (await api(boss, '/admin/list/audit')).data.some((a) => a.action === 'payout.paid'));
  const overview = (await api(boss, '/admin/overview')).data;
  check('finance totals', overview.money.cash_collected_paise === 4_000_000 && overview.money.payouts_paid_paise === 2_000_000 && overview.money.reward_liability_paise === 0, overview.money);
  let blocked = false;
  for (let i = 0; i < 8; i += 1) blocked ||= (await api(null, '/public/enquiries', enquiry)).status === 429;
  check('contact form is rate limited', blocked);

  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
