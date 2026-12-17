'use strict';
// Team members, email notices, tax invoices, tax deducted, gateway payouts, monthly plans, suggested
// lines, unusual views, Facebook Page choice and removal of old videos. Razorpay, RazorpayX, the AI
// service, email, Google and Meta are local stand-ins: none of them has been tried for real.
// Start the stack with these, then: node e2e/business.js
//   S=http://127.0.0.1:3991
//   RAZORPAY_KEY_ID=rzp_test_x RAZORPAY_KEY_SECRET=secret RAZORPAY_WEBHOOK_SECRET=hook RAZORPAY_API_BASE=$S
//   RAZORPAYX_ACCOUNT_NUMBER=2323230000000000 RAZORPAYX_WEBHOOK_SECRET=xhook
//   CTM_EMAIL_SENDING=on CTM_EMAIL_TEST_URL=$S/mail ANTHROPIC_API_KEY=test-key CTM_AI_BASE_URL=$S/ai
//   CTM_COMPANY_NAME="Test Company" CTM_COMPANY_ADDRESS="1 Test Road" CTM_COMPANY_GSTIN=29ABCDE1234F1Z5 CTM_GST_PERCENT=18
//   CTM_TDS_PERCENT=1 CTM_MEDIA_KEEP_DAYS=30
//   GOOGLE_CLIENT_ID=id GOOGLE_CLIENT_SECRET=secret GOOGLE_API_BASE=$S GOOGLE_TOKEN_URL=$S/token GOOGLE_REVOKE_URL=$S/revoke
//   META_APP_ID=id META_APP_SECRET=secret META_GRAPH_BASE=$S
//   node scripts/local.mjs --no-web
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const AUTH = 'http://127.0.0.1:3101/v1/auth';
const API = 'http://127.0.0.1:3120/v1';
const STUB = 'http://127.0.0.1:3991';
const run = Date.now().toString(36);
let failures = 0;
let passed = 0;
const check = (label, ok, extra) => {
  if (ok) passed += 1; else failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && extra !== undefined ? ` :: ${JSON.stringify(extra)}` : ''}`);
};

// ---- Stand-ins ----
const mails = [];
const payoutCalls = [];
const aiCalls = [];
const cancels = [];
const gatewayPlans = [];
let subscriptionCalls = 0;
let youtubeStats = { viewCount: '1000', likeCount: '50', commentCount: '5' };
let payoutFault = true;
const stub = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks).toString();
    const url = new URL(req.url, STUB);
    const p = url.pathname;
    const json = () => JSON.parse(body);
    const form = () => new URLSearchParams(body);
    const send = (status, out) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(out)); };
    if (p === '/mail') { mails.push(json()); return send(200, {}); }
    if (p === '/payment_links') return send(200, { id: `plink_${json().reference_id}_${run}`, short_url: 'https://pay.example/link' });
    if (p === '/plans') { const b = json(); gatewayPlans.push(b); return send(200, { id: `plan_${gatewayPlans.length}_${run}` }); }
    if (p === '/subscriptions') { subscriptionCalls += 1; return send(200, { id: subscriptionCalls === 1 ? `sub_${run}` : `suby_${run}`, short_url: 'https://pay.example/sub' }); }
    if (/^\/subscriptions\/[^/]+\/cancel$/.test(p)) { cancels.push(json()); return send(200, { id: `sub_${run}` }); }
    if (p === '/contacts') return send(200, { id: `cont_${run}` });
    if (p === '/fund_accounts') return send(200, { id: `fa_${run}` });
    if (p === '/payouts') {
      payoutCalls.push({ key: req.headers['x-payout-idempotency'], body: json() });
      if (payoutFault) { payoutFault = false; return send(500, { error: { description: 'server fault' } }); }
      return send(200, { id: `pout_${run}`, status: 'processing', reference_id: json().reference_id });
    }
    if (p === '/ai/v1/messages') {
      aiCalls.push({ key: req.headers.authorization || req.headers['x-api-key'], beta: req.headers['anthropic-beta'], body: json() });
      return send(200, {
        id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 50 },
        content: [{ type: 'text', text: JSON.stringify({ hooks: ['Watch this first', 'Watch this first', 'Fire 🔥', 'देखिए यह कमाल'], captions: ['A short new video'] }) }],
      });
    }
    // Google
    if (p === '/token') { const who = form().get('code') || form().get('refresh_token'); return send(200, { access_token: who, refresh_token: who }); }
    if (p === '/youtube/v3/channels') { const who = req.headers.authorization.split(' ')[1]; return send(200, { items: [{ id: `UC-${who}`, snippet: { title: `Channel ${who}` } }] }); }
    if (p === '/youtube/v3/videos') return send(200, { items: url.searchParams.get('id').split(',').map((id) => ({ id, statistics: youtubeStats })) });
    // Meta
    if (p === '/v23.0/oauth/access_token') return send(200, { access_token: url.searchParams.get('code') || url.searchParams.get('fb_exchange_token') });
    if (p === '/v23.0/me/accounts') {
      const who = url.searchParams.get('access_token');
      return send(200, { data: [1, 2].map((n) => ({ id: `page${n}-${who}`, name: `Page ${n}`, access_token: `secret-page-token-${n}` })) });
    }
    console.log(`stand-in: nothing for ${req.method} ${p}`);
    return send(404, { error: { message: 'unknown' } });
  });
});

async function call(url, { token, body, method, headers, raw } = {}) {
  const res = await fetch(url, {
    method: method || (body === undefined && !raw ? 'GET' : 'POST'), redirect: 'manual',
    headers: { ...(raw ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const json = await res.clone().json().catch(() => null);
  return { status: res.status, data: json?.data ?? json, code: json?.error?.code, res };
}
const api = (user, p, body, method) => call(API + p, { token: user?.token, body, method });
const password = 'Str0ng-Passw0rd!9x';
async function account(name) {
  const email = `${name}-${run}@example.com`;
  const r = await call(`${AUTH}/register`, { body: { email, password, fullName: `Test ${name}` } });
  if (!r.data?.accessToken) throw new Error(`sign up failed for ${name}`);
  return { email, token: r.data.accessToken };
}
async function makeAdmin(name) {
  const user = await account(name);
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/local.mjs'), 'admin', user.email]);
  return { ...user, token: (await call(`${AUTH}/login`, { body: { email: user.email, password } })).data.accessToken };
}
const until = async (what, read, done) => {
  for (let i = 0; i < 90; i += 1) {
    const value = await read();
    if (done(value)) return value;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${what} never happened`);
};
const psql = (sql) => execFileSync('docker', ['exec', 'ctm-local-pg', 'psql', '-U', 'postgres', '-d', 'ctm_local', '-Atc', sql]).toString().trim();
const signed = (route, secret, event) => {
  const raw = JSON.stringify(event);
  return call(`${API}/public/payments/webhook`, { raw, headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': crypto.createHmac('sha256', secret).update(raw).digest('hex') } });
};

(async () => {
  await new Promise((r) => stub.listen(3991, '127.0.0.1', r));
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ctm-business-'));
  const sample = path.join(work, 'sample.mp4');
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30', '-t', '4', '-pix_fmt', 'yuv420p', sample]);

  const boss = await makeAdmin('b-boss');
  const second = await makeAdmin('b-second');
  const [owner, member, stranger, creator] = [await account('b-owner'), await account('b-member'), await account('b-stranger'), await account('b-creator')];
  const settings = (await api(boss, '/admin/settings')).data;
  check('all new features report as switched on', settings.email && settings.invoices && settings.gateway_payouts && settings.suggestions && settings.tax_percent === 1, settings);

  // ---- Team ----
  const brand = (await api(owner, '/brand/me', { name: 'Team Brand', legal_name: 'Team Brand LLP', gstin: '29AAAAA0000A1Z5', contact_email: owner.email }, 'PUT')).data.brand;
  const invite = (await api(owner, '/brand/team', { email: member.email })).data;
  const token = new URL(invite.link).searchParams.get('invite');
  check('the invitation is emailed', invite.emailed === true && mails.some((m) => m.to === member.email && m.text.includes(invite.link)), mails.map((m) => m.to));
  check('a forwarded link does not work for another address', (await api(stranger, '/brand/join', { token })).code === 'OTHER_EMAIL');
  check('the invited person joins', (await api(member, '/brand/join', { token })).data.joined === 'Team Brand');
  check('the link works once', (await api(stranger, '/brand/join', { token })).code === 'INVITE');
  check('a member sees the company as a member', (await api(member, '/brand/me')).data.brand.my_role === 'member');
  const soon = (d) => new Date(Date.now() + d * 86_400_000).toISOString();
  const cid = (await api(member, '/brand/campaigns', {
    title: 'Team campaign', objective: 'Check the new features', brief: 'A campaign used to check the newest features of the site.',
    platforms: ['youtube', 'facebook'], starts_at: soon(-1), ends_at: soon(30), requested_budget_paise: 3_000_000,
  })).data.id;
  const upload = await call(`${API}/brand/campaigns/${cid}/videos?name=v.mp4&rights=1`, { token: member.token, raw: fs.readFileSync(sample), headers: { 'Content-Type': 'application/octet-stream' } });
  check('a member creates a campaign and uploads', upload.status === 201, upload.data);
  check('the owner sees the member\'s campaign', (await api(owner, '/brand/campaigns')).data.some((c) => c.id === cid));
  check('another company cannot see it', (await api(stranger, `/brand/campaigns/${cid}`)).code === 'NO_BRAND');
  await api(member, `/brand/campaigns/${cid}/submit`, {});

  // ---- Suggested lines ----
  const lines = await api(member, `/brand/campaigns/${cid}/suggest`, {});
  check('lines are suggested, without repeats or emoji', lines.status === 200 && lines.data.hooks.join('|') === 'Watch this first|देखिए यह कमाल', lines.data);
  const sentToAi = aiCalls[0];
  check('the AI request carries the key, the brief and a fixed answer shape', /test-key$/.test(sentToAi.key) && sentToAi.body.model === 'claude-opus-5-5'
    && sentToAi.body.output_config.format.type === 'json_schema' && sentToAi.body.fallbacks === 'default' && sentToAi.body.messages[0].content.includes('newest features'), sentToAi);

  // ---- Money is for the owner; invoices ----
  await api(boss, `/admin/campaigns/${cid}/price`, { creator_pool_paise: 2_500_000, service_fee_paise: 500_000, operations_paise: 0, activation_minimum_paise: 2_000_000, settle_days: 0 });
  check('a member cannot approve a price', (await api(member, `/brand/campaigns/${cid}/approve-price`, { accept_terms: true })).code === 'OWNER_ONLY');
  check('a member cannot pay, invite or read invoices', (await api(member, `/brand/campaigns/${cid}/pay`, {})).code === 'OWNER_ONLY'
    && (await api(member, '/brand/team', { email: 'x@example.com' })).code === 'OWNER_ONLY' && (await api(member, '/brand/invoices')).code === 'OWNER_ONLY');
  await api(owner, `/brand/campaigns/${cid}/approve-price`, { accept_terms: true });
  await api(boss, `/admin/campaigns/${cid}/funds`, { kind: 'receipt', amount_paise: 3_000_000, method: 'bank', reference: `RCPT-${run}` });
  let invoices = (await api(owner, '/brand/invoices')).data;
  const inv = invoices[0];
  check('a bank receipt makes a tax invoice split for the same state', invoices.length === 1 && /^CTM\/\d\d-\d\d\/\d{6}$/.test(inv.number) && inv.number.length <= 16
    && inv.total_paise === 3_000_000 && inv.taxable_paise === 2_542_373 && inv.cgst_paise === 228_813 && inv.sgst_paise === 228_814 && inv.igst_paise === 0, inv);
  await api(boss, `/admin/campaigns/${cid}/funds`, { kind: 'refund', amount_paise: 100_000, method: 'bank', reference: `RFND-${run}` });
  const refund = (await api(boss, '/admin/list/funding')).data.find((f) => f.reference === `RFND-${run}`);
  await api(second, `/admin/refunds/${refund.id}`, { decision: 'approve' });
  invoices = (await api(owner, '/brand/invoices')).data;
  check('a refund makes a credit note', invoices.length === 2 && invoices[0].kind === 'credit_note' && invoices[0].total_paise === 100_000, invoices.map((i) => i.number));
  await api(boss, `/admin/brands/${brand.id}`, { status: 'verified' });
  await api(boss, `/admin/campaigns/${cid}/move`, { action: 'activate' });

  // ---- Creator, Facebook Page choice ----
  await api(creator, '/creator/me', { display_name: 'Cee', handle: `cee${run}`, email: creator.email, country: 'IN', language: 'Hindi', adult: true, accept_terms: true }, 'PUT');
  for (const platform of ['youtube', 'facebook']) {
    const start = await api(creator, `/creator/social/${platform}/connect`, {});
    const state = new URL(start.data.url).searchParams.get('state');
    await call(`${API}/public/social/${platform}/callback?state=${state}&code=c${run}`, { headers: { Cookie: start.res.headers.getSetCookie()[0].split(';')[0] } });
  }
  let social = (await api(creator, '/creator/social')).data;
  check('both Facebook Pages are offered, without their tokens', social.facebook.pages.length === 2 && !JSON.stringify(social).includes('secret-page-token'), social.facebook);
  await api(creator, '/creator/social/facebook/page', { page_id: `page2-c${run}` }, 'PUT');
  social = (await api(creator, '/creator/social')).data;
  check('the creator chooses the second Page', social.facebook.account === 'Page 2' && social.facebook.page_id === `page2-c${run}`, social.facebook);
  check('a Page that is not theirs is refused', (await api(creator, '/creator/social/facebook/page', { page_id: 'someone-else' }, 'PUT')).status === 404);

  await api(creator, `/creator/campaigns/${cid}/apply`, { accept_campaign_terms: true });
  const application = (await api(boss, '/admin/list/applications')).data.find((a) => a.handle === `cee${run}`);
  await api(boss, `/admin/applications/${application.id}`, { status: 'accepted' });
  const post = (await api(creator, `/creator/campaigns/${cid}/posts`, { platform: 'youtube', url: `https://youtu.be/vid${run}`, published_at: soon(-0.5), disclosed: true })).data;
  await api(boss, `/admin/posts/${post.id}`, { status: 'approved' });

  // ---- Unusual views ----
  await api(boss, '/admin/views/sync', {});
  youtubeStats = { viewCount: '2000000', likeCount: '100', commentCount: '0' };
  await api(boss, '/admin/views/sync', {});
  const flags = async () => (await api(boss, '/admin/list/flags')).data.filter((f) => f.handle === `cee${run}`);
  let raised = await flags();
  check('a sudden jump with almost no reactions is flagged', raised.map((f) => f.rule).sort().join() === 'few_reactions,sudden_jump' && raised.every((f) => f.status === 'open'), raised);
  const bulk = (await api(boss, '/admin/views/verify-platform', {})).data;
  const pending = () => psql(`SELECT count(*) FROM ctmarket.snapshots WHERE post_id=${post.id} AND status='pending'`);
  check('confirm-all leaves flagged posts for a person', pending() === '1', { bulk, pending: pending() });
  await api(creator, `/creator/posts/${post.id}/views`, { views: 3_000_000, evidence_url: 'https://example.com/proof.png' });
  raised = await flags();
  check('a typed count far above the platform is flagged', raised.some((f) => f.rule === 'more_than_platform'), raised.map((f) => f.rule));
  const typed = (await api(boss, '/admin/list/views')).data.find((v) => v.views === 3_000_000 && v.handle === `cee${run}`);
  await api(boss, `/admin/views/${typed.id}`, { decision: 'reject', note: 'Does not match the platform' });
  youtubeStats = { viewCount: '2000001', likeCount: '100', commentCount: '0' };
  await api(boss, '/admin/views/sync', {});
  const snapshot = (await api(boss, '/admin/list/views')).data.find((v) => v.status === 'pending' && v.handle === `cee${run}`);
  check('staff can still confirm one by one', (await api(boss, `/admin/views/${snapshot.id}`, { decision: 'verify', views: 2_000_000 })).data.amount_paise === 2_000_000);

  // ---- Payout: held by a flag, tax deducted, sent through the gateway ----
  await api(creator, '/creator/payout-details', { legal_name: 'Cee Creator', pan: 'ABCDE1234F', method: 'upi', upi_id: 'cee@upi' }, 'PUT');
  const creatorId = (await api(boss, '/admin/list/creators')).data.find((c) => c.handle === `cee${run}`).user_id;
  await api(boss, `/admin/creators/${creatorId}`, { kyc_status: 'verified' });
  await api(boss, `/admin/campaigns/${cid}/move`, { action: 'complete' });
  raised = await flags();
  const jump = raised.find((f) => f.rule === 'sudden_jump');
  await api(boss, `/admin/flags/${jump.id}`, { decision: 'confirm' });
  check('money on a flagged post cannot be paid out', (await api(boss, '/admin/payouts', { creator_id: creatorId })).code === 'BELOW_MINIMUM');
  for (const f of raised) await api(boss, `/admin/flags/${f.id}`, { decision: 'dismiss' });
  const payout = (await api(boss, '/admin/payouts', { creator_id: creatorId })).data;
  check('1% tax is held back', payout.amount_paise === 2_000_000 && payout.tds_paise === 20_000, payout);
  check('sending needs a second person\'s approval first', (await api(boss, `/admin/payouts/${payout.id}/send`, {})).code === 'STATE');
  await api(second, `/admin/payouts/${payout.id}`, { action: 'approve' });
  const unsure = (await api(second, `/admin/payouts/${payout.id}/send`, {})).data;
  check('an unclear answer keeps the payout as sending', unsure.status === 'sending' && !unsure.provider_payout_id, unsure);
  check('it cannot be marked failed while unsure', (await api(boss, `/admin/payouts/${payout.id}`, { action: 'fail' })).code === 'STATE');
  const sent = (await api(second, `/admin/payouts/${payout.id}/send`, {})).data;
  check('sending again uses the same key, so it cannot pay twice', sent.status === 'sending' && payoutCalls.length === 2 && payoutCalls[0].key === payoutCalls[1].key, payoutCalls);
  check('the amount sent is after tax', payoutCalls[1].body.amount === 1_980_000 && payoutCalls[1].body.mode === 'UPI', payoutCalls[1].body);
  const payoutEvent = (status) => ({ event: `payout.${status}`, payload: { payout: { entity: { id: `pout_${run}`, status, utr: `UTR${run}`, reference_id: `ctm-payout-${payout.id}` } } } });
  check('a payout event with the wrong signature is refused', (await signed('payout', 'wrong', payoutEvent('processed'))).status === 401);
  await signed('payout', 'xhook', payoutEvent('processed'));
  const status = () => psql(`SELECT status || ':' || coalesce(reference,'') FROM ctmarket.payouts WHERE id=${payout.id}`);
  check('the provider event marks it paid', status() === `paid:UTR${run}`, status());
  await until('payout email', async () => mails, (m) => m.some((x) => x.to === creator.email && x.subject.includes('Payout sent')));
  check('the creator is emailed about the money', true);
  await signed('payout', 'xhook', payoutEvent('reversed'));
  const earnings = (await api(creator, '/creator/earnings')).data;
  check('a reversal puts the money back', earnings.payable_paise === 2_000_000 && earnings.paid_paise === 0, earnings);

  // ---- Monthly plan ----
  const plan = (await api(boss, '/admin/plans', { name: 'Monthly test', price_minor: 118_000, currency: 'INR', credits: 40, bonus_credits: 10 })).data;
  check('only the owner can start a monthly plan', (await api(member, '/brand/subscription', { plan_id: plan.id })).code === 'OWNER_ONLY');
  check('the monthly payment page opens', (await api(owner, '/brand/subscription', { plan_id: plan.id })).data.url === 'https://pay.example/sub');
  const charge = { event: 'subscription.charged', payload: { subscription: { entity: { id: `sub_${run}`, current_end: Math.floor(Date.now() / 1000) + 2_592_000 } }, payment: { entity: { id: `pay_sub_${run}`, amount: 118_000, currency: 'INR' } } } };
  await signed('subscription', 'hook', charge);
  await signed('subscription', 'hook', charge);
  const credits = (await api(owner, '/brand/credits')).data;
  check('a monthly payment adds credits once, with the welcome bonus once', credits.balance === 50 && credits.subscription.status === 'active', credits);
  check('a second plan cannot be started', (await api(owner, '/brand/subscription', { plan_id: plan.id })).code === 'SUBSCRIBED');
  const stopped = (await api(owner, '/brand/subscription', undefined, 'DELETE')).data;
  check('cancelling stops renewal at the end of the month', stopped.at_period_end === true && cancels[0].cancel_at_cycle_end === 1, stopped);
  check('the monthly payment has an invoice', (await api(owner, '/brand/invoices')).data.some((i) => i.total_paise === 118_000));

  // ---- Yearly plan ----
  const listed = (await call(`${API}/public/plans`)).data;
  const listedPlan = listed.plans.find((p) => p.id === plan.id);
  check('the plans show a yearly price at the discount', listed.yearly_discount_percent === 20 && listedPlan.yearly_price_minor === 1_132_800 && listedPlan.yearly_credits === 480, listedPlan);
  psql(`UPDATE ctmarket.subscriptions SET status='cancelled' WHERE provider_id='sub_${run}'`);
  check('the yearly payment page opens', (await api(owner, '/brand/subscription', { plan_id: plan.id, interval: 'year' })).data.url === 'https://pay.example/sub');
  check('the gateway plan is a yearly one at the yearly price', gatewayPlans.at(-1)?.period === 'yearly' && gatewayPlans.at(-1)?.item.amount === 1_132_800, gatewayPlans.at(-1));
  check('a wrong interval is refused', (await api(owner, '/brand/subscription', { plan_id: plan.id, interval: 'week' })).status === 400);
  const yearCharge = (amount, pay) => ({ event: 'subscription.charged', payload: { subscription: { entity: { id: `suby_${run}`, current_end: Math.floor(Date.now() / 1000) + 31_536_000 } }, payment: { entity: { id: pay, amount, currency: 'INR' } } } });
  check('a yearly payment of the monthly amount is refused', (await signed('subscription', 'hook', yearCharge(118_000, `pay_y0_${run}`))).status >= 400 || (await api(owner, '/brand/credits')).data.balance === 50);
  const before = (await api(owner, '/brand/credits')).data.balance;
  await signed('subscription', 'hook', yearCharge(1_132_800, `pay_y1_${run}`));
  await signed('subscription', 'hook', yearCharge(1_132_800, `pay_y1_${run}`));
  const yearly = (await api(owner, '/brand/credits')).data;
  check('a yearly payment adds twelve months of credits once', yearly.balance === before + 480 && yearly.subscription.billing_interval === 'year' && yearly.subscription.credits_per_payment === 480 && yearly.subscription.amount_minor === 1_132_800, yearly);
  check('the yearly payment has an invoice for the yearly amount', (await api(owner, '/brand/invoices')).data.some((i) => i.total_paise === 1_132_800));
  check('the history names it', yearly.history.some((h) => h.reason === 'Yearly plan' && h.credits === 480));

  // ---- Old videos ----
  const videoId = upload.data.id;
  check('nothing is removed while the campaign is open', (await api(boss, '/admin/media/cleanup', {})).data.removed === 0);
  psql(`UPDATE ctmarket.campaigns SET status='settled', starts_at=now()-interval '90 days', ends_at=now()-interval '60 days' WHERE id=${cid}`);
  check('videos of long-closed campaigns are removed', (await api(boss, '/admin/media/cleanup', {})).data.removed >= 1);
  check('a removed video can no longer be opened', (await call(`${API}/videos/${videoId}/file`, { token: owner.token })).status === 404);

  // ---- Leaving the team ----
  const row = (await api(owner, '/brand/team')).data.find((m) => m.email === member.email);
  await api(owner, `/brand/team/${row.id}`, undefined, 'DELETE');
  check('a removed member loses access', (await api(member, '/brand/campaigns')).code === 'NO_BRAND');
  check('team members got the campaign emails', mails.some((m) => m.to === member.email && m.subject.includes('price')), mails.map((m) => `${m.to} ${m.subject}`).slice(0, 12));

  fs.rmSync(work, { recursive: true, force: true });
  stub.close();
  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
