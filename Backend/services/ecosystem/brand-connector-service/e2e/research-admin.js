// The research control center: overview, channel statistics, fraud signals, AI usage, provider status, activity, one person's account,
// and feature switches. Start the service normally on a fresh database with migrations 001-023 (TRUST_PROXY_HOPS=2, no Razorpay keys).
const { token, call, expect, check, done } = require('./lib');

(async () => {
  const db = require('../models');
  const boss = token('boss', ['super_admin']);
  expect('manager', await call(boss, 'POST', '/staff', { user_id: 'pm1', display_name: 'Manager', role: 'creator_manager' }), 201);
  expect('analyst', await call(boss, 'POST', '/staff', { user_id: 'an1', display_name: 'Analyst', role: 'analyst' }), 201);
  const manager = token('pm1'); const analyst = token('an1'); const anna = token('anna'); const ben = token('ben');
  const me = '/media/me/research'; const st = '/media/staff/research'; const ad = `${st}/admin`;
  // Real people through the real flow: they get a trial on first use.
  expect('anna plan', await call(anna, 'GET', `${me}/plan`), 200);
  expect('ben plan', await call(ben, 'GET', `${me}/plan`), 200);
  for (const u of ['u1', 'u2', 'u3']) await db.MediaResearchTrialClaim.upsert({ user_id: u, ip_hash: 'abcdef0123456789'.repeat(4), outcome: u === 'u3' ? 'network_limit' : 'granted' });
  await db.MediaResearchAiUsage.bulkCreate([
    { user_id: 'anna', feature: 'titles', model: 'm', ok: true, credits: 5, cost_usd: 0.002 }, { user_id: 'anna', feature: 'coach', model: 'm', ok: true, credits: 10, cost_usd: 0.004 },
    { user_id: 'ben', feature: 'titles', model: 'm', ok: false, credits: 0, note: 'The AI service is busy. Please try again shortly.' },
  ]);
  await db.MediaResearchConnection.bulkCreate([
    { user_id: 'anna', youtube_channel_id: 'UC1', title: 'Anna TV', token_enc: 'SECRET-TOKEN', scopes: '', monetary: true, last_synced_at: new Date() },
    { user_id: 'ben', youtube_channel_id: 'UC2', title: 'Ben TV', token_enc: 'SECRET-TOKEN-2', scopes: '', last_sync_note: 'Google refused access' },
  ]);
  await db.MediaResearchSubPayment.bulkCreate([1, 2].map((i) => ({ user_id: 'ben', provider_payment_id: `pf${i}`, status: 'failed', amount_minor: 1000, currency: 'USD', occurred_at: new Date(), failure_reason: 'declined' })));
  await db.MediaResearchSubPayment.create({ user_id: 'anna', provider_payment_id: 'pc1', status: 'captured', amount_minor: 49900, currency: 'INR', occurred_at: new Date() });
  await db.MediaResearchSubPayment.create({ user_id: 'anna', provider_payment_id: 'pc2', status: 'captured', amount_minor: 900, currency: 'USD', occurred_at: new Date() });
  for (const r of ['r1', 'r2', 'r3']) await db.MediaResearchReferral.create({ referrer_id: 'anna', referee_id: r, code: 'X', status: r === 'r3' ? 'rejected' : 'rewarded', reason: r === 'r3' ? 'repeat_network' : null });

  // Permissions: members see nothing; the read-only analyst sees dashboards but not a person's account.
  for (const p of ['overview', 'channels', 'fraud', 'ai', 'providers', 'activity']) expect(`member cannot see ${p}`, await call(anna, 'GET', `${ad}/${p}`), 403);
  expect('no sign-in', await call(null, 'GET', `${ad}/overview`), 401);
  expect('analyst reads overview', await call(analyst, 'GET', `${ad}/overview`), 200);
  expect('analyst cannot open a person', await call(analyst, 'GET', `${st}/users/anna`), 403);
  expect('analyst cannot change switches', await call(analyst, 'POST', `${st}/features`, { ai: false }), 403);

  const ov = expect('overview', await call(manager, 'GET', `${ad}/overview`), 200);
  check('people, trials and connections are counted', ov.people_seen >= 2 && ov.trials_started.length >= 1 && ov.connections.channels === 2 && ov.connections.people === 2);
  check('revenue is per currency, never summed', ov.revenue_by_currency.length === 2 && ov.revenue_by_currency.find((r) => r.currency === 'INR').minor === 49900 && ov.revenue_by_currency.find((r) => r.currency === 'USD').minor === 900);
  const ch = expect('channels', await call(manager, 'GET', `${ad}/channels`), 200);
  check('connection totals and freshness', ch.totals.channels === 2 && ch.totals.with_revenue_access === 1 && ch.freshness.some((f) => f.freshness === 'under_1_day') && ch.freshness.some((f) => f.freshness === 'never'));
  check('failures are grouped and a stale connection is listed', ch.sync_notes[0].note === 'Google refused access' && ch.needs_attention.some((c) => c.user_id === 'ben'));
  check('tokens never leave the server', !JSON.stringify(ch).includes('SECRET'));
  const fr = expect('fraud', await call(manager, 'GET', `${ad}/fraud`), 200);
  check('a network with many trials is flagged by hash prefix only', fr.networks_with_many_trials[0].network === 'abcdef01' && fr.networks_with_many_trials[0].trial_accounts === 3 && fr.networks_with_many_trials[0].refused === 1);
  check('referral outcomes and heavy referrers show', fr.referral_outcomes.some((r) => r.reason === 'repeat_network') && fr.heavy_referrers[0].referrer_id === 'anna' && fr.heavy_referrers[0].rejected === 1);
  check('repeated payment failures show', fr.repeated_payment_failures[0].user_id === 'ben' && fr.repeated_payment_failures[0].failed === 2);
  const ai = expect('ai', await call(manager, 'GET', `${ad}/ai`), 200);
  const titles = ai.by_feature.find((f) => f.feature === 'titles');
  check('AI calls, failures, credits and cost per feature', titles.calls === 2 && titles.failures === 1 && titles.credits === 5 && ai.top_users_this_month[0].user_id === 'anna' && ai.top_users_this_month[0].credits === 15);
  check('failure reasons are listed', ai.failure_reasons[0].reason.includes('busy'));
  const pr = expect('providers', await call(manager, 'GET', `${ad}/providers`), 200);
  check('provider status says configured, not "up"', pr.youtube.configured === false && pr.ai.failures_24h === 1 && pr.ai.failure_rate === 33.3 && pr.payments.failed_payments_7d === 2 && /not that the provider/.test(pr.note));
  const ac = expect('activity', await call(manager, 'GET', `${ad}/activity`), 200);
  check('active people and daily series', ac.active_people_7d >= 2 && ac.daily.ai_calls[0].n === 3);

  const u = expect('one person', await call(manager, 'GET', `${st}/users/anna`), 200);
  check('plan, payments, referrals, credits and connections', u.user_id === 'anna' && u.payments.length === 2 && u.referrals_made.length === 2 && u.ai_credits_this_month === 15 && u.connected_channels === 1 && u.free_access.length >= 1);
  check('and nothing private', !JSON.stringify(u).includes('SECRET') && !('keywords' in u));
  expect('someone unknown', await call(manager, 'GET', `${st}/users/nobody-here`), 404);
  expect('bad id', await call(manager, 'GET', `${st}/users/a%20b`), 400);

  // Feature switches.
  const fs0 = expect('features', await call(analyst, 'GET', `${st}/features`), 200);
  check('everything starts on', fs0.length === 8 && fs0.every((f) => f.on));
  expect('ai works', await call(anna, 'GET', `${me}/ai/usage`), 200);
  expect('empty change', await call(manager, 'POST', `${st}/features`, {}), 400);
  expect('unknown switch', await call(manager, 'POST', `${st}/features`, { teleport: false }), 400);
  expect('switch AI and risk off', await call(manager, 'POST', `${st}/features`, { ai: false, risk: false, note: 'provider outage' }), 200);
  const off = await call(anna, 'GET', `${me}/ai/usage`);
  check('AI is refused with a clear message', off.status === 503 && off.error.code === 'FEATURE_OFF' && /switched off/.test(off.error.message));
  expect('risk is off too', await call(anna, 'GET', `${me}/risk/reports`), 503);
  expect('but the rest works', await call(anna, 'GET', `${me}/saved`), 200);
  const pl = (await call(anna, 'GET', `${me}/plan`)).data;
  check('the site is told which are off', pl.features.ai === false && pl.features.risk === false && pl.features.workspace === true);
  expect('export still works while switched off', await call(anna, 'GET', `${me}/export`), 200);
  expect('billing off', await call(manager, 'POST', `${st}/features`, { billing: false }), 200);
  expect('buying refused', await call(anna, 'POST', `${me}/billing/checkout`, { plan: 'creator' }), 503);
  expect('history still visible', await call(anna, 'GET', `${me}/billing/history`), 200);
  expect('business off hides public media kits', await call(manager, 'POST', `${st}/features`, { business: false }), 200);
  expect('public kit refused', await call(null, 'GET', '/media/public/research/kits/anyone'), 503);
  expect('switch everything back on', await call(manager, 'POST', `${st}/features`, { ai: true, risk: true, billing: true, business: true }), 200);
  expect('ai works again', await call(anna, 'GET', `${me}/ai/usage`), 200);
  const audit = expect('audit', await call(boss, 'GET', '/staff/audit?target_type=research_features'), 200);
  check('every switch is on the audit trail with its reason', (audit.items || audit).filter((a) => a.action === 'research.features_changed').length >= 4 && JSON.stringify(audit).includes('provider outage'));

  done(); process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });
