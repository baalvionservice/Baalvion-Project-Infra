// Trial, referrals, coupons. Needs a throwaway database with migrations 001-019 and the service on BASE with TRUST_PROXY_HOPS=2.
const { token, call, expect, check, done } = require('./lib');
const db = require('../models');

const me = '/media/me/research';
const staff = '/media/staff/research';
// Each person comes from their own "network" so the network rules can be told apart from other rules.
const net = (n) => ({ 'X-Forwarded-For': `10.1.0.${n}, 9.9.9.9` });
const get = (who, url, n = 1) => call(who, 'GET', url, undefined, net(n));
const post = (who, url, body, n = 1) => call(who, 'POST', url, body, net(n));
const errCode = (r) => r.error && r.error.code;

(async () => {
  const boss = token('boss', ['super_admin']);
  expect('add staff', await call(boss, 'POST', '/staff', { user_id: 'pm1', display_name: 'Manager', role: 'creator_manager' }), 201);
  const manager = token('pm1');

  // Existing users are not given a new-account trial: they had data before the switch-on date.
  await db.MediaResearchSetting.upsert({ key: 'trial_enabled_from', value: new Date(Date.now() + 60_000).toISOString() });
  await db.MediaResearchSaved.create({ user_id: 'oldtimer', q: 'old keyword', region: 'US', language: 'en' });
  const old = await get(token('oldtimer'), `${me}/plan`);
  check('existing user stays on free', old.data.plan === 'free' && old.data.access === null);
  await db.MediaResearchSetting.destroy({ where: { key: 'trial_enabled_from' } });

  // Trial: verified accounts get 7 days automatically; unverified get nothing until verified.
  const anna = token('anna'); const carl = token('carl', ['member'], { email_verified: false });
  const c0 = await get(carl, `${me}/plan`, 3);
  check('unverified: no trial', c0.data.plan === 'free' && c0.data.access === null);
  const a0 = expect('plan', await get(anna, `${me}/plan`, 2), 200);
  check('verified: Pro for 7 days', a0.plan === 'creator' && a0.access.source === 'trial' && a0.access.remaining_ms > 6.99 * 86_400_000 && a0.access.remaining_ms <= 7 * 86_400_000);
  check('trial lifts limits', a0.limits.saved === 200);
  check('trial never gives the paid AI allowance: no AI credits', a0.limits.ai_credits === 0 && old.data.limits.ai_credits === 0);
  const lockedUse = (await get(anna, `${me}/ai/usage`, 2)).data;
  check('AI shows as locked during the trial', lockedUse.locked === true && lockedUse.monthly_credits === 0);
  const lockedCall = await post(anna, `${me}/ai/titles`, { q: 'budget tips' }, 2);
  check('AI help is refused with a Pro message, nothing charged', lockedCall.status === 403 && errCode(lockedCall) === 'PLAN_REQUIRED' && /Pro plans/.test(lockedCall.error.message));
  const a1 = await get(anna, `${me}/plan`, 2);
  check('trial is only once', a1.data.access.ends_at === a0.access.ends_at);
  const ledger = (await get(anna, `${me}/grants`)).data;
  check('ledger row for the trial', ledger.length === 1 && ledger[0].source === 'trial' && ledger[0].days === 7);

  // Expiry: move the trial into the past and the account falls back to Free with its data intact.
  expect('save', await post(anna, `${me}/saved`, { q: 'budget travel', region: 'US', language: 'en' }, 2), 201);
  await db.MediaResearchGrant.update({ starts_at: new Date(Date.now() - 4 * 86_400_000), ends_at: new Date(Date.now() - 1000) }, { where: { user_id: 'anna' } });
  const a2 = (await get(anna, `${me}/plan`, 2)).data;
  check('expired trial returns to free', a2.plan === 'free' && a2.access === null && a2.limits.saved < 200);
  check('data kept', (await get(anna, `${me}/saved`, 2)).data.items.length === 1);
  const a3 = (await get(anna, `${me}/plan`, 2)).data;
  check('no second trial after expiry', a3.plan === 'free');

  // Network limit on trials (3 per network).
  for (const n of ['n1', 'n2', 'n3', 'n4']) await get(token(n), `${me}/plan`, 77);
  const n4 = (await get(token('n4'), `${me}/plan`, 77)).data;
  check('4th trial from one network refused', n4.plan === 'free');
  check('first three got it', (await get(token('n1'), `${me}/plan`, 77)).data.plan === 'creator');

  // Referral.
  const bob = token('bob'); const cy = token('cy'); const dee = token('dee');
  await get(bob, `${me}/plan`, 20);
  const r = expect('referral dashboard', await get(bob, `${me}/referrals`, 20), 200);
  check('code and link', /^[A-Z2-9]{8}$/.test(r.code) && r.link.endsWith(`/signup?ref=${r.code}`) && r.reward_days === 3);
  check('code is stable', (await get(bob, `${me}/referrals`, 20)).data.code === r.code);
  expect('unverified cannot see referrals', await get(carl, `${me}/referrals`, 3), 403);
  check('self-referral refused', errCode(await post(bob, `${me}/referrals/claim`, { code: r.code }, 20)) === 'SELF_REFERRAL');
  check('bad code', errCode(await post(cy, `${me}/referrals/claim`, { code: 'ZZZZZZZZ' }, 21)) === 'NOT_FOUND');
  await get(cy, `${me}/plan`, 21);
  const claim = expect('claim', await post(cy, `${me}/referrals/claim`, { code: r.code }, 21), 200);
  check('pending until the new person uses the product', claim.status === 'pending');
  check('no reward yet', (await get(bob, `${me}/grants`, 20)).data.length === 1);
  check('twice refused', errCode(await post(cy, `${me}/referrals/claim`, { code: r.code }, 21)) === 'CONFLICT');
  expect('cy saves a keyword', await post(cy, `${me}/saved`, { q: 'diy studio', region: 'US', language: 'en' }, 21), 201);
  await get(cy, `${me}/plan`, 21);
  const grants = (await get(bob, `${me}/grants`, 20)).data;
  check('referrer got 3 days once', grants.filter((g) => g.source === 'referral').length === 1 && grants[0].days === 3);
  const bobPlan = (await get(bob, `${me}/plan`, 20)).data;
  check('referral days stack after the trial', bobPlan.access.remaining_ms > 5.9 * 86_400_000);
  await get(cy, `${me}/plan`, 21); await get(bob, `${me}/referrals`, 20);
  check('still once after more visits', (await get(bob, `${me}/grants`, 20)).data.filter((g) => g.source === 'referral').length === 1);
  const dash = (await get(bob, `${me}/referrals`, 20)).data;
  check('dashboard shows reward, not identity', dash.counts.rewarded === 1 && dash.items.length === 1 && !('referee_id' in dash.items[0]));

  // Same-network referral is not rewarded and the person is not told why.
  await get(dee, `${me}/plan`, 20);
  const same = await post(dee, `${me}/referrals/claim`, { code: r.code }, 20);
  check('same network refused', errCode(same) === 'NOT_ELIGIBLE');
  const staffView = (await get(manager, `${staff}/referrals`, 90)).data;
  check('staff see the reason', staffView.items.some((i) => i.referee_id === 'dee' && i.reason === 'same_network_as_referrer'));

  // Coupons.
  expect('member cannot create coupons', await post(anna, `${staff}/coupons`, { code: 'X1', kind: 'free_days', value: 2 }), 403);
  check('percent over 100 refused', (await post(manager, `${staff}/coupons`, { code: 'BIG', kind: 'percent', value: 150 })).status === 400);
  check('fixed needs currency', (await post(manager, `${staff}/coupons`, { code: 'FIX', kind: 'fixed', value: 5 })).status === 400);
  const c1 = expect('create', await post(manager, `${staff}/coupons`, { code: 'welcome7', kind: 'free_days', value: 7, max_redemptions: 2, influencer: 'Jo', campaign: 'launch' }), 201);
  check('code stored upper-case', c1.code === 'WELCOME7');
  check('duplicate refused', (await post(manager, `${staff}/coupons`, { code: 'WELCOME7', kind: 'free_days', value: 1 })).status === 409);
  await post(manager, `${staff}/coupons`, { code: 'TENOFF', kind: 'percent', value: 10 });
  await post(manager, `${staff}/coupons`, { code: 'OLD', kind: 'free_days', value: 2, expires_at: new Date(Date.now() - 1000).toISOString() });

  const eve = token('eve'); const fay = token('fay'); const gus = token('gus');
  for (const [who, n] of [[eve, 40], [fay, 41], [gus, 42]]) await get(who, `${me}/plan`, n);
  await db.MediaResearchGrant.destroy({ where: { user_id: ['eve', 'fay', 'gus'] } }); // so the coupon's own effect can be measured
  check('unknown code', errCode(await post(eve, `${me}/coupons/redeem`, { code: 'nope' }, 40)) === 'NOT_FOUND');
  check('expired code looks the same as unknown', errCode(await post(eve, `${me}/coupons/redeem`, { code: 'old' }, 40)) === 'NOT_FOUND');
  check('discount code is checkout only', errCode(await post(eve, `${me}/coupons/redeem`, { code: 'tenoff' }, 40)) === 'CHECKOUT_ONLY');
  const red = expect('redeem', await post(eve, `${me}/coupons/redeem`, { code: ' welcome7 ' }, 40), 200);
  check('7 free days', red.days === 7);
  check('plan is Pro via coupon', (await get(eve, `${me}/plan`, 40)).data.access.source === 'coupon');
  check('same person twice refused', errCode(await post(eve, `${me}/coupons/redeem`, { code: 'WELCOME7' }, 40)) === 'CONFLICT');
  expect('second person ok', await post(fay, `${me}/coupons/redeem`, { code: 'WELCOME7' }, 41), 200);
  check('limit reached for the third', errCode(await post(gus, `${me}/coupons/redeem`, { code: 'WELCOME7' }, 42)) === 'NOT_FOUND');
  const use = (await get(manager, `${staff}/coupons/${c1.id}/use`, 90)).data;
  check('analytics', use.redemptions === 2 && use.remaining === 0 && use.coupon.redeemed === 2);

  // Concurrent redemption of the last use: exactly one wins.
  const last = expect('one-use code', await post(manager, `${staff}/coupons`, { code: 'LASTONE', kind: 'free_days', value: 1, max_redemptions: 1 }), 201);
  const racers = ['r1', 'r2', 'r3', 'r4'].map((n, i) => ({ who: token(n), i }));
  for (const x of racers) await get(x.who, `${me}/plan`, 50 + x.i);
  await db.MediaResearchGrant.destroy({ where: { user_id: racers.map((_, i) => 'r' + (i + 1)) } });
  const results = await Promise.all(racers.map((x) => post(x.who, `${me}/coupons/redeem`, { code: 'LASTONE' }, 50 + x.i)));
  check('exactly one wins the last use', results.filter((x) => x.status === 200).length === 1);
  check('counter is exactly 1', (await db.MediaResearchCoupon.findByPk(last.id)).redeemed === 1);

  // Disabling, and the cap on stacked free time.
  expect('disable', await post(manager, `${staff}/coupons/${c1.id}/active`, { active: false }), 200);
  await post(manager, `${staff}/coupons`, { code: 'HUGE', kind: 'free_days', value: 90 });
  const hal = token('hal'); await get(hal, `${me}/plan`, 60);
  expect('under cap', await post(hal, `${me}/coupons/redeem`, { code: 'HUGE' }, 60), 200);
  const hp = (await get(hal, `${me}/plan`, 60)).data;
  check('never more than 90 days ahead', hp.access.remaining_ms <= 90 * 86_400_000 + 1000);
  const ledgerHal = (await get(hal, `${me}/grants`, 60)).data.find((g) => g.source === 'coupon');
  check('ledger records what was really given', ledgerHal.days <= 90 && ledgerHal.requested_days === 90);

  // Staff settings change the rules without code.
  check('staff grant refused at the cap', (await post(manager, `${staff}/users/hal/grant-days`, { days: 1, note: 'support case 12' })).status === 409);
  const s1 = (await post(manager, `${staff}/settings`, { trial_days: 5 })).data;
  check('settings change', s1.trial_days === 5);
  const ivy = token('ivy'); const ivyPlan = (await get(ivy, `${me}/plan`, 70)).data;
  check('new trial length follows the setting', ivyPlan.access.remaining_ms > 4.9 * 86_400_000);
  check('unknown setting refused', (await post(manager, `${staff}/settings`, { free_for_all: 1 })).status === 400);
  check('members cannot change settings', (await post(anna, `${staff}/settings`, { trial_days: 30 })).status === 403);
  check('changes are audited', (await db.sequelize.query("SELECT 1 FROM brand.audit_events WHERE action = 'research.settings_changed'"))[0].length >= 1);

  // Private to each user.
  check('grants are per user', (await get(anna, `${me}/grants`, 2)).data.every((g) => g.source === 'trial'));
  check('anonymous refused', (await call(null, 'GET', `${me}/grants`)).status === 401);
  done(); await db.sequelize.close();
})().catch((e) => { console.error(e); process.exit(1); });
