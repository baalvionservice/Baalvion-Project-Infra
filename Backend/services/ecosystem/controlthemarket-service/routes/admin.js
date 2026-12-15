'use strict';
const config = require('../config');
const { q, one, tx, fail, found, db, audit, notify, decrypt } = require('../lib/core');
const { router, signedIn, staff, body, id, text, z } = require('../lib/http');
const { accrualCap } = require('../lib/money');
const rewards = require('../services/rewards');
const invoices = require('../services/invoices');
const bankpayouts = require('../services/bankpayouts');
const ai = require('../services/ai');
const cleanup = require('../services/cleanup');
const { peopleOf } = require('../lib/brands');
const affiliates = require('../services/affiliates');
const referrals = require('../services/referrals');

const r = router();
r.use(signedIn, staff());

const paise = z.number().int().min(0).max(100_000_000_000);

r.get('/me', (req, res) => res.json({ role: req.staffRole, user_id: req.auth.userId }));
r.use(require('./people'));
r.use('/offers', require('./offers').admin);

r.get('/overview', async (req, res) => {
  const money = await one(`
    SELECT
      (SELECT coalesce(sum(creator_pool_paise+service_fee_paise+operations_paise),0)::bigint FROM ctmarket.campaigns
         WHERE brand_approved_at IS NOT NULL AND status NOT IN ('cancelled','rejected')) AS bookings_paise,
      (SELECT coalesce(sum(amount_paise),0)::bigint FROM ctmarket.funding_entries WHERE kind='receipt' AND status='approved') AS cash_collected_paise,
      (SELECT coalesce(sum(amount_paise),0)::bigint FROM ctmarket.funding_entries WHERE kind='refund' AND status='approved') AS refunds_paise,
      (SELECT coalesce(sum(e.amount_paise),0)::bigint FROM ctmarket.reward_entries e LEFT JOIN ctmarket.payouts y ON y.id=e.payout_id
         WHERE y.status IS DISTINCT FROM 'paid') AS reward_liability_paise,
      (SELECT coalesce(sum(amount_paise),0)::bigint FROM ctmarket.payouts WHERE status='paid') AS payouts_paid_paise,
      (SELECT coalesce(sum(creator_pool_paise-accrued_paise),0)::bigint FROM ctmarket.campaigns
         WHERE status IN ('funded','active','paused','capped')) AS unearned_pool_paise,
      (SELECT coalesce(sum(amount_paise),0)::bigint FROM ctmarket.cost_entries) AS recorded_costs_paise,
      (SELECT coalesce(sum(tds_paise),0)::bigint FROM ctmarket.payouts WHERE status<>'failed') AS tax_deducted_paise,
      (SELECT coalesce(sum(service_fee_paise+operations_paise),0)::bigint FROM ctmarket.campaigns
         WHERE status IN ('completed','reconciled','settled')) AS earned_fees_paise`);
  const work = await one(`
    SELECT (SELECT count(*)::int FROM ctmarket.social_accounts WHERE status='pending') AS accounts_to_check,
           (SELECT count(*)::int FROM ctmarket.creators WHERE kyc_status='submitted') AS kyc_to_check,
           (SELECT count(*)::int FROM ctmarket.brands WHERE status='pending') AS brands_to_check,
           (SELECT count(*)::int FROM ctmarket.campaigns WHERE status='review') AS campaigns_to_price,
           (SELECT count(*)::int FROM ctmarket.participations WHERE status='applied') AS applications,
           (SELECT count(*)::int FROM ctmarket.posts WHERE status='submitted') AS posts_to_review,
           (SELECT count(*)::int FROM ctmarket.snapshots WHERE status='pending') AS views_to_verify,
           (SELECT count(*)::int FROM ctmarket.disputes WHERE status='open') AS open_disputes,
           (SELECT count(*)::int FROM ctmarket.post_flags WHERE status='open') AS unusual_views,
           (SELECT count(*)::int FROM ctmarket.enquiries WHERE status='new') AS new_enquiries,
           (SELECT count(*)::int FROM ctmarket.campaigns WHERE status='active') AS active_campaigns,
           (SELECT count(*)::int FROM ctmarket.creators WHERE status='active') AS creators,
           (SELECT count(*)::int FROM ctmarket.brands WHERE status='verified') AS brands,
           (SELECT count(*)::int FROM ctmarket.offers WHERE status='accepted') AS offers_to_pay,
           (SELECT count(*)::int FROM ctmarket.offers o WHERE status='approved' AND NOT EXISTS (SELECT 1 FROM ctmarket.payouts y WHERE y.offer_id=o.id AND y.status<>'failed')) AS offers_to_payout,
           (SELECT count(*)::int FROM ctmarket.affiliates WHERE status='pending') AS affiliates_to_decide,
           (SELECT count(DISTINCT c.affiliate_id)::int FROM ctmarket.affiliate_commissions c WHERE ${affiliates.PAYABLE}) AS affiliates_to_pay`);
  const seesMoney = ['admin', 'finance'].includes(req.staffRole);
  res.json({ money: seesMoney ? { ...money, contribution_paise: money.earned_fees_paise - money.recorded_costs_paise } : null, work });
});

const LISTS = {
  accounts: `SELECT a.id, a.platform, a.url, a.check_code, a.status, c.handle, c.display_name FROM ctmarket.social_accounts a
             JOIN ctmarket.creators c ON c.user_id=a.creator_id ORDER BY a.status='pending' DESC, a.id DESC LIMIT 200`,
  creators: `SELECT user_id, handle, display_name, email, country, language, status, kyc_status, payout_hint, created_at FROM ctmarket.creators ORDER BY created_at DESC LIMIT 500`,
  brands: 'SELECT * FROM ctmarket.brands ORDER BY status=\'pending\' DESC, id DESC LIMIT 500',
  campaigns: `SELECT c.*, b.name AS brand, b.status AS brand_status FROM ctmarket.campaigns c JOIN ctmarket.brands b ON b.id=c.brand_id ORDER BY c.id DESC LIMIT 500`,
  applications: `SELECT p.id, p.status, c.title AS campaign, k.handle, k.country, k.language FROM ctmarket.participations p
                 JOIN ctmarket.campaigns c ON c.id=p.campaign_id JOIN ctmarket.creators k ON k.user_id=p.creator_id
                 ORDER BY p.status='applied' DESC, p.id DESC LIMIT 500`,
  posts: `SELECT p.id, p.url, p.platform, p.status, p.published_at, c.title AS campaign, c.disclosure_tag, k.handle FROM ctmarket.posts p
          JOIN ctmarket.campaigns c ON c.id=p.campaign_id JOIN ctmarket.creators k ON k.user_id=p.creator_id
          ORDER BY p.status='submitted' DESC, p.id DESC LIMIT 500`,
  views: `SELECT s.id, s.views, s.status, s.evidence_url, s.taken_at, p.url, p.status AS post_status, c.title AS campaign, k.handle
          FROM ctmarket.snapshots s JOIN ctmarket.posts p ON p.id=s.post_id JOIN ctmarket.campaigns c ON c.id=p.campaign_id
          JOIN ctmarket.creators k ON k.user_id=p.creator_id ORDER BY s.status='pending' DESC, s.id DESC LIMIT 500`,
  funding: `SELECT f.*, c.title AS campaign FROM ctmarket.funding_entries f JOIN ctmarket.campaigns c ON c.id=f.campaign_id ORDER BY f.id DESC LIMIT 500`,
  payouts: `SELECT y.*, k.handle, k.payout_hint FROM ctmarket.payouts y JOIN ctmarket.creators k ON k.user_id=y.creator_id ORDER BY y.id DESC LIMIT 500`,
  balances: `SELECT k.user_id, k.handle, k.kyc_status, (coalesce(e.t,0) + coalesce(b.t,0))::bigint AS unpaid_paise FROM ctmarket.creators k
             LEFT JOIN (SELECT creator_id, sum(amount_paise) AS t FROM ctmarket.reward_entries WHERE payout_id IS NULL GROUP BY 1) e ON e.creator_id=k.user_id
             LEFT JOIN (SELECT referrer_id, sum(amount_paise) AS t FROM ctmarket.creator_referral_bonuses WHERE status='held' AND payout_id IS NULL GROUP BY 1) b ON b.referrer_id=k.user_id
             WHERE coalesce(e.t,0) + coalesce(b.t,0) <> 0 ORDER BY 4 DESC`,
  disputes: `SELECT d.*, k.handle, p.url FROM ctmarket.disputes d JOIN ctmarket.creators k ON k.user_id=d.creator_id
             JOIN ctmarket.posts p ON p.id=d.post_id ORDER BY d.status='open' DESC, d.id DESC LIMIT 500`,
  enquiries: 'SELECT * FROM ctmarket.enquiries ORDER BY id DESC LIMIT 500',
  staff: 'SELECT * FROM ctmarket.staff ORDER BY created_at',
  audit: 'SELECT * FROM ctmarket.audit_events ORDER BY id DESC LIMIT 300',
  flags: `SELECT f.*, p.url, p.platform, c.title AS campaign, k.handle FROM ctmarket.post_flags f JOIN ctmarket.posts p ON p.id=f.post_id
          JOIN ctmarket.campaigns c ON c.id=p.campaign_id JOIN ctmarket.creators k ON k.user_id=p.creator_id
          ORDER BY f.status='open' DESC, f.id DESC LIMIT 500`,
  invoices: 'SELECT * FROM ctmarket.invoices ORDER BY id DESC LIMIT 500',
  affiliates: `SELECT a.id, a.name, a.email, a.channel, a.website, a.code, a.status, a.status_note, a.visits, a.payout_hint, a.created_at,
                (SELECT count(*)::int FROM ctmarket.brands WHERE referred_by=a.id) AS signups,
                (SELECT count(*)::int FROM ctmarket.affiliate_commissions WHERE affiliate_id=a.id AND status='held') AS paying
                FROM ctmarket.affiliates a ORDER BY a.status='pending' DESC, a.id DESC LIMIT 500`,
  affiliate_commissions: `SELECT c.id, c.amount_paise, c.base_paise, c.status, c.releases_at, c.payout_id, c.void_reason, c.created_at, a.name AS affiliate, b.name AS company
                FROM ctmarket.affiliate_commissions c JOIN ctmarket.affiliates a ON a.id=c.affiliate_id JOIN ctmarket.brands b ON b.id=c.brand_id ORDER BY c.id DESC LIMIT 500`,
  affiliate_balances: `SELECT a.id, a.name, a.payout_hint, sum(c.amount_paise)::bigint AS payable_paise FROM ctmarket.affiliate_commissions c
                JOIN ctmarket.affiliates a ON a.id=c.affiliate_id WHERE ${affiliates.PAYABLE} GROUP BY a.id ORDER BY 4 DESC`,
  creator_referrals: `SELECT k.user_id AS id, k.handle AS friend, i.handle AS inviter, k.referred_at AS joined_at, k.referral_bps,
                coalesce(sum(b.amount_paise) FILTER (WHERE b.status='held'),0)::bigint AS earned_paise
                FROM ctmarket.creators k JOIN ctmarket.creators i ON i.user_id=k.referred_by LEFT JOIN ctmarket.creator_referral_bonuses b ON b.referred_id=k.user_id
                GROUP BY k.user_id, i.user_id ORDER BY k.referred_at DESC LIMIT 500`,
  creator_referral_bonuses: `SELECT b.id, i.handle AS inviter, k.handle AS friend, b.base_paise, b.percent_bps, b.amount_paise, b.status, b.releases_at, b.payout_id, b.void_reason, b.created_at
                FROM ctmarket.creator_referral_bonuses b JOIN ctmarket.creators i ON i.user_id=b.referrer_id JOIN ctmarket.creators k ON k.user_id=b.referred_id ORDER BY b.id DESC LIMIT 500`,
  affiliate_payouts: `SELECT y.*, a.name, a.payout_hint FROM ctmarket.affiliate_payouts y JOIN ctmarket.affiliates a ON a.id=y.affiliate_id ORDER BY y.id DESC LIMIT 500`,
};
const LIST_ROLES = {
  funding: ['finance'], payouts: ['finance'], balances: ['finance'], invoices: ['finance'], staff: [], audit: [],
  affiliates: ['campaign_manager', 'finance'], affiliate_commissions: ['finance'], affiliate_balances: ['finance'], affiliate_payouts: ['finance'], creator_referrals: ['finance'], creator_referral_bonuses: ['finance'],
};

r.get('/list/:name', async (req, res) => {
  const { name } = req.params;
  if (!Object.hasOwn(LISTS, name)) fail(404, 'NOT_FOUND', 'No such list');
  const roles = LIST_ROLES[name];
  if (roles && req.staffRole !== 'admin' && !roles.includes(req.staffRole)) fail(403, 'ROLE', 'Your role cannot see this');
  res.json(await q(LISTS[name]));
});

const act = async (req, action, subject, detail) => audit(db, req.auth.userId, action, subject, detail);

const accountNews = (platform, status) => [`${platform} account ${status}`, status === 'verified' ? 'You can now apply to campaigns on it.' : 'We could not confirm you own it.'];

// Deciding several at once changes only what is still waiting, so an earlier decision is never overwritten.
const picked = (req, decisions) => body({ ids: z.array(z.number().int().positive()).min(1).max(500), status: z.enum(decisions) }, req);
const tally = (ids, done) => ({ done, skipped: new Set(ids).size - done });

r.post('/accounts/bulk', staff('moderator', 'campaign_manager'), async (req, res) => {
  const { ids, status } = picked(req, ['verified', 'rejected']);
  const done = await tx(async (t) => {
    const rows = await t.q("UPDATE ctmarket.social_accounts SET status=$2 WHERE id = ANY($1) AND status='pending' RETURNING id, creator_id, platform", [ids, status]);
    for (const row of rows) {
      await audit(t, req.auth.userId, `account.${status}`, `account:${row.id}`);
      await notify(t, row.creator_id, ...accountNews(row.platform, status));
    }
    return rows.length;
  });
  res.json(tally(ids, done));
});

r.post('/accounts/:id', staff('moderator', 'campaign_manager'), async (req, res) => {
  const { status } = body({ status: z.enum(['verified', 'rejected']) }, req);
  const row = found(await one('UPDATE ctmarket.social_accounts SET status=$2 WHERE id=$1 RETURNING creator_id, platform', [id(req.params.id), status]), 'Account');
  await act(req, `account.${status}`, `account:${req.params.id}`);
  await notify(db, row.creator_id, ...accountNews(row.platform, status));
  res.json({ status });
});

r.get('/creators/:userId/payout-details', staff('finance'), async (req, res) => {
  const creator = found(await one('SELECT payout_encrypted FROM ctmarket.creators WHERE user_id=$1', [req.params.userId]), 'Creator');
  if (!creator.payout_encrypted) fail(404, 'NOT_FOUND', 'No payout details saved');
  await act(req, 'payout_details.viewed', `creator:${req.params.userId}`);
  res.set('Cache-Control', 'no-store').json(decrypt(creator.payout_encrypted));
});

r.post('/creators/:userId', staff('finance', 'moderator'), async (req, res) => {
  const input = body({ status: z.enum(['active', 'suspended']).optional(), kyc_status: z.enum(['verified', 'rejected']).optional() }, req);
  if (input.kyc_status && !['admin', 'finance'].includes(req.staffRole)) fail(403, 'ROLE', 'Only finance can decide identity checks');
  found(await one('UPDATE ctmarket.creators SET status=coalesce($2,status), kyc_status=coalesce($3,kyc_status) WHERE user_id=$1 RETURNING user_id',
    [req.params.userId, input.status ?? null, input.kyc_status ?? null]), 'Creator');
  await act(req, 'creator.updated', `creator:${req.params.userId}`, input);
  res.json(input);
});

r.post('/brands/:id', staff('campaign_manager', 'finance'), async (req, res) => {
  const { status } = body({ status: z.enum(['verified', 'rejected']) }, req);
  const brand = found(await one('UPDATE ctmarket.brands SET status=$2 WHERE id=$1 RETURNING owner_user_id', [id(req.params.id), status]), 'Brand');
  await act(req, `brand.${status}`, `brand:${req.params.id}`);
  for (const userId of await peopleOf(db, id(req.params.id))) await notify(db, userId, `Company ${status}`, status === 'verified' ? 'Your company is verified.' : 'We could not verify your company.');
  res.json({ status });
});

const lockCampaign = async (t, req) => found(await t.one(
  'SELECT c.*, b.owner_user_id, b.status AS brand_status FROM ctmarket.campaigns c JOIN ctmarket.brands b ON b.id=c.brand_id WHERE c.id=$1 FOR UPDATE OF c',
  [id(req.params.id)]), 'Campaign');

r.post('/campaigns/:id/price', staff('campaign_manager'), async (req, res) => {
  const input = body({
    creator_pool_paise: paise.min(1), service_fee_paise: paise, operations_paise: paise,
    activation_minimum_paise: paise.optional(), rate_paise_per_million: paise.min(1).default(1_000_000), settle_days: z.number().int().min(0).max(90).default(7),
  }, req);
  const budget = input.creator_pool_paise + input.service_fee_paise + input.operations_paise;
  const minimum = input.activation_minimum_paise ?? budget;
  if (minimum > budget) fail(400, 'INVALID', 'The activation payment cannot exceed the budget');
  if (minimum <= 0) fail(400, 'INVALID', 'An activation payment is required');
  await tx(async (t) => {
    const c = await lockCampaign(t, req);
    if (!['review', 'priced'].includes(c.status)) fail(409, 'STATE', `Campaign is ${c.status}`);
    if (c.funded_paise > 0) fail(409, 'FUNDED', 'Money has been received; the price can no longer change');
    await t.q(`UPDATE ctmarket.campaigns SET creator_pool_paise=$2, service_fee_paise=$3, operations_paise=$4, activation_minimum_paise=$5,
               rate_paise_per_million=$6, settle_days=$7, status='priced', brand_approved_at=NULL WHERE id=$1`,
      [c.id, input.creator_pool_paise, input.service_fee_paise, input.operations_paise, minimum, input.rate_paise_per_million, input.settle_days]);
    await audit(t, req.auth.userId, 'campaign.priced', `campaign:${c.id}`, input);
    for (const userId of await peopleOf(t, c.brand_id)) await notify(t, userId, 'Your campaign price is ready', `${c.title}: review and approve it in your brand dashboard.`);
  });
  res.json({ status: 'priced' });
});

const MOVES = {
  activate: { from: ['funded', 'paused', 'capped'], to: 'active' },
  pause: { from: ['active'], to: 'paused' },
  complete: { from: ['active', 'paused', 'capped'], to: 'completed' },
  reconcile: { from: ['completed'], to: 'reconciled' },
  settle: { from: ['reconciled'], to: 'settled' },
  reject: { from: ['review'], to: 'rejected' },
  cancel: { from: ['draft', 'review', 'priced'], to: 'cancelled' },
};

r.post('/campaigns/:id/move', staff('campaign_manager'), async (req, res) => {
  const { action, note } = body({ action: z.enum(Object.keys(MOVES)), note: text(1000, 0).optional() }, req);
  const move = MOVES[action];
  await tx(async (t) => {
    const c = await lockCampaign(t, req);
    if (!move.from.includes(c.status)) fail(409, 'STATE', `A ${c.status} campaign cannot be moved to ${move.to}`);
    if (action === 'activate') {
      if (c.brand_status !== 'verified') fail(409, 'BRAND', 'Verify the company first');
      if (!c.brand_approved_at) fail(409, 'NOT_APPROVED', 'The brand has not approved the price and terms');
      if (c.funded_paise < c.activation_minimum_paise) fail(409, 'NOT_FUNDED', 'The agreed payment has not been received');
      if (c.ends_at <= new Date()) fail(409, 'ENDED', 'The end date has passed');
      if (c.accrued_paise >= accrualCap(c)) fail(409, 'CAPPED', 'The funded reward pool is used up');
    }
    if (action === 'reconcile') {
      const open = await t.one(`SELECT
        (SELECT count(*)::int FROM ctmarket.snapshots s JOIN ctmarket.posts p ON p.id=s.post_id WHERE p.campaign_id=$1 AND s.status='pending') AS views,
        (SELECT count(*)::int FROM ctmarket.disputes d JOIN ctmarket.posts p ON p.id=d.post_id WHERE p.campaign_id=$1 AND d.status='open') AS disputes`, [c.id]);
      if (open.views || open.disputes) fail(409, 'OPEN_ITEMS', `${open.views} view reports and ${open.disputes} disputes are still open`);
      if (Date.now() < c.completed_at.getTime() + c.settle_days * 86_400_000) fail(409, 'DISPUTE_WINDOW', 'The dispute window is still open');
    }
    await t.q(`UPDATE ctmarket.campaigns SET status=$2, status_note=$3, completed_at=CASE WHEN $2='completed' THEN now() ELSE completed_at END WHERE id=$1`,
      [c.id, move.to, note || null]);
    await audit(t, req.auth.userId, `campaign.${action}`, `campaign:${c.id}`, { note });
    for (const userId of await peopleOf(t, c.brand_id)) await notify(t, userId, `Campaign ${move.to}`, c.title);
  });
  res.json({ status: move.to });
});

r.post('/campaigns/:id/funds', staff('finance'), async (req, res) => {
  const input = body({ kind: z.enum(['receipt', 'refund']), amount_paise: paise.min(1), method: z.enum(['bank', 'upi', 'gateway', 'cheque']), reference: text(100, 4) }, req);
  await tx(async (t) => {
    const c = await lockCampaign(t, req);
    if (input.kind === 'receipt') {
      if (['rejected', 'cancelled'].includes(c.status)) fail(409, 'STATE', `Money cannot be received for a ${c.status} campaign`);
      if (!c.brand_approved_at) fail(409, 'NOT_APPROVED', 'The brand has not approved the price yet');
      if (c.funded_paise + input.amount_paise > c.creator_pool_paise + c.service_fee_paise + c.operations_paise) fail(409, 'OVERPAID', 'That is more than the agreed budget');
    }
    if (await t.one('SELECT 1 FROM ctmarket.funding_entries WHERE kind=$1 AND reference=$2', [input.kind, input.reference])) {
      fail(409, 'DUPLICATE', 'That reference is already recorded');
    }
    // Money in is recorded at once. Money out waits for a second person.
    const status = input.kind === 'receipt' ? 'approved' : 'pending';
    const entry = await t.one('INSERT INTO ctmarket.funding_entries (campaign_id, kind, amount_paise, method, reference, status, recorded_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
      [c.id, input.kind, input.amount_paise, input.method, input.reference, status, req.auth.userId]);
    if (input.kind === 'receipt') {
      await invoices.issue(t, { source: `funding:${entry.id}`, brandId: c.brand_id, totalPaise: input.amount_paise, description: `Creator campaign: ${c.title}` });
      await t.q("UPDATE ctmarket.campaigns SET funded_paise=funded_paise+$2, status=CASE WHEN status='priced' AND funded_paise+$2 >= activation_minimum_paise THEN 'funded' ELSE status END WHERE id=$1",
        [c.id, input.amount_paise]);
    }
    await audit(t, req.auth.userId, `funds.${input.kind}`, `campaign:${c.id}`, input);
  });
  res.status(201).json({ recorded: true });
});

r.post('/refunds/:id', staff('finance'), async (req, res) => {
  const { decision } = body({ decision: z.enum(['approve', 'reject']) }, req);
  await tx(async (t) => {
    const entry = found(await t.one("SELECT * FROM ctmarket.funding_entries WHERE id=$1 AND kind='refund'", [id(req.params.id)]), 'Refund');
    const c = found(await t.one('SELECT * FROM ctmarket.campaigns WHERE id=$1 FOR UPDATE', [entry.campaign_id]), 'Campaign');
    const fresh = await t.one('SELECT status, recorded_by FROM ctmarket.funding_entries WHERE id=$1 FOR UPDATE', [entry.id]);
    if (fresh.status !== 'pending') fail(409, 'STATE', `Refund is already ${fresh.status}`);
    if (fresh.recorded_by === req.auth.userId) fail(409, 'TWO_PEOPLE', 'A second person must approve this refund');
    if (decision === 'approve') {
      const funded = c.funded_paise - entry.amount_paise;
      if (funded < 0 || accrualCap({ ...c, funded_paise: funded }) < c.accrued_paise) {
        fail(409, 'OWED_TO_CREATORS', 'That money is already owed to creators');
      }
      await t.q('UPDATE ctmarket.campaigns SET funded_paise=$2 WHERE id=$1', [c.id, funded]);
      await invoices.issue(t, { kind: 'credit_note', source: `funding:${entry.id}`, brandId: c.brand_id, totalPaise: entry.amount_paise, description: `Refund, creator campaign: ${c.title}` });
    }
    await t.q('UPDATE ctmarket.funding_entries SET status=$2, approved_by=$3 WHERE id=$1', [entry.id, decision === 'approve' ? 'approved' : 'rejected', req.auth.userId]);
    await audit(t, req.auth.userId, `refund.${decision}`, `funding:${entry.id}`);
  });
  res.json({ decision });
});

r.post('/campaigns/:id/costs', staff('finance'), async (req, res) => {
  const input = body({ amount_paise: paise.min(1), note: text(300, 3) }, req);
  found(await one('SELECT 1 FROM ctmarket.campaigns WHERE id=$1', [id(req.params.id)]), 'Campaign');
  await q('INSERT INTO ctmarket.cost_entries (campaign_id, amount_paise, note, recorded_by) VALUES ($1,$2,$3,$4)',
    [id(req.params.id), input.amount_paise, input.note, req.auth.userId]);
  await act(req, 'cost.recorded', `campaign:${req.params.id}`, input);
  res.status(201).json({ recorded: true });
});

r.post('/applications/bulk', staff('campaign_manager'), async (req, res) => {
  const { ids, status } = picked(req, ['accepted', 'rejected']);
  const done = await tx(async (t) => {
    const rows = await t.q(`UPDATE ctmarket.participations p SET status=$2 FROM ctmarket.campaigns c
      WHERE c.id=p.campaign_id AND p.id = ANY($1) AND p.status='applied' RETURNING p.id, p.creator_id, c.title`, [ids, status]);
    for (const row of rows) {
      await audit(t, req.auth.userId, `application.${status}`, `participation:${row.id}`);
      await notify(t, row.creator_id, `Application ${status}`, row.title);
    }
    return rows.length;
  });
  res.json(tally(ids, done));
});

r.post('/applications/:id', staff('campaign_manager'), async (req, res) => {
  const { status } = body({ status: z.enum(['accepted', 'rejected']) }, req);
  const row = found(await one('UPDATE ctmarket.participations SET status=$2 WHERE id=$1 RETURNING creator_id, campaign_id', [id(req.params.id), status]), 'Application');
  await act(req, `application.${status}`, `participation:${req.params.id}`);
  const c = await one('SELECT title FROM ctmarket.campaigns WHERE id=$1', [row.campaign_id]);
  await notify(db, row.creator_id, `Application ${status}`, c.title);
  res.json({ status });
});

r.post('/posts/:id', staff('moderator', 'campaign_manager'), async (req, res) => {
  const { status, note } = body({ status: z.enum(['approved', 'rejected']), note: text(1000, 0).optional() }, req);
  const postRow = await tx(async (t) => {
    const post = found(await t.one('SELECT * FROM ctmarket.posts WHERE id=$1 FOR UPDATE', [id(req.params.id)]), 'Post');
    if (await t.one('SELECT 1 FROM ctmarket.reward_entries WHERE post_id=$1', [post.id])) {
      fail(409, 'HAS_REWARDS', 'This post already earned a reward. Correct it by verifying a new view count.');
    }
    if (post.status === 'rejected') fail(409, 'STATE', 'This post was already rejected');
    await t.q('UPDATE ctmarket.posts SET status=$2, review_note=$3 WHERE id=$1', [post.id, status, note || null]);
    if (status === 'rejected') {
      await t.q("UPDATE ctmarket.snapshots SET status='rejected', reviewed_by=$2, reviewed_at=now(), review_note='the post was not accepted' WHERE post_id=$1 AND status='pending'",
        [post.id, req.auth.userId]);
    }
    await audit(t, req.auth.userId, `post.${status}`, `post:${post.id}`, { note });
    return post;
  });
  await notify(db, postRow.creator_id, `Post ${status}`, note || postRow.url);
  res.json({ status });
});

r.post('/views/:id', staff('campaign_manager', 'moderator'), async (req, res) => {
  const input = body({ decision: z.enum(['verify', 'reject']), views: z.number().int().min(0).max(5_000_000_000).optional(), note: text(1000, 0).optional() }, req);
  res.json(await rewards.reviewSnapshot(req.auth.userId, id(req.params.id), input));
});

r.post('/payouts', staff('finance'), async (req, res) => {
  const { creator_id: creatorId } = body({ creator_id: text(100) }, req);
  res.status(201).json(await rewards.preparePayout(req.auth.userId, creatorId));
});
r.post('/payouts/:id', staff('finance'), async (req, res) => {
  const input = body({ action: z.enum(['approve', 'paid', 'fail']), reference: text(100, 4).optional(), note: text(1000, 0).optional() }, req);
  res.json(await rewards.movePayout(req.auth.userId, id(req.params.id), input));
});

r.post('/affiliates/:id', staff('campaign_manager'), async (req, res) => {
  const input = body({ status: z.enum(['approved', 'rejected', 'suspended']), note: text(1000, 0).optional() }, req);
  const a = await affiliates.decide(req.auth.userId, id(req.params.id), input);
  res.json({ status: a.status, code: a.code });
});
r.get('/affiliates/:id/payout-details', staff('finance'), async (req, res) => {
  const a = found(await one('SELECT payout_encrypted FROM ctmarket.affiliates WHERE id=$1', [id(req.params.id)]), 'Affiliate');
  if (!a.payout_encrypted) fail(404, 'NOT_FOUND', 'No payout details saved');
  await act(req, 'affiliate_payout_details.viewed', `affiliate:${req.params.id}`);
  res.set('Cache-Control', 'no-store').json(decrypt(a.payout_encrypted));
});
r.post('/creator-referrals/:id/void', staff('finance'), async (req, res) => {
  const { reason } = body({ reason: text(300, 3) }, req);
  res.json(await referrals.voidBonus(req.auth.userId, id(req.params.id), reason));
});
r.post('/affiliate-commissions/:id/void', staff('finance'), async (req, res) => {
  const { reason } = body({ reason: text(500, 5) }, req);
  res.json(await affiliates.voidCommission(req.auth.userId, id(req.params.id), reason));
});
r.post('/affiliate-payouts', staff('finance'), async (req, res) => {
  const { affiliate_id: affiliateId } = body({ affiliate_id: z.number().int().positive() }, req);
  res.status(201).json(await affiliates.preparePayout(req.auth.userId, affiliateId));
});
r.post('/affiliate-payouts/:id', staff('finance'), async (req, res) => {
  const input = body({ action: z.enum(['approve', 'paid', 'fail']), reference: text(100, 4).optional(), note: text(1000, 0).optional() }, req);
  res.json(await affiliates.movePayout(req.auth.userId, id(req.params.id), input));
});

// Dismiss: the numbers are fine. Confirm: they are not, and the post's money stays held.
r.post('/flags/:id', staff('moderator', 'campaign_manager'), async (req, res) => {
  const { decision } = body({ decision: z.enum(['dismiss', 'confirm']) }, req);
  const status = decision === 'dismiss' ? 'dismissed' : 'confirmed';
  found(await one('UPDATE ctmarket.post_flags SET status=$2, decided_by=$3, decided_at=now() WHERE id=$1 RETURNING id', [id(req.params.id), status, req.auth.userId]), 'Flag');
  await act(req, `flag.${status}`, `flag:${req.params.id}`);
  res.json({ status });
});

r.post('/disputes/:id', staff('moderator', 'campaign_manager'), async (req, res) => {
  const { resolution } = body({ resolution: text(2000, 5) }, req);
  const row = found(await one("UPDATE ctmarket.disputes SET status='resolved', resolution=$2, resolved_by=$3 WHERE id=$1 AND status='open' RETURNING creator_id",
    [id(req.params.id), resolution, req.auth.userId]), 'Open dispute');
  await act(req, 'dispute.resolved', `dispute:${req.params.id}`);
  await notify(db, row.creator_id, 'Your dispute was answered', resolution);
  res.json({ status: 'resolved' });
});

r.post('/enquiries/:id', staff('campaign_manager'), async (req, res) => {
  const input = body({ status: z.enum(['new', 'contacted', 'proposal', 'won', 'lost']), note: text(2000, 0).optional() }, req);
  found(await one('UPDATE ctmarket.enquiries SET status=$2, note=coalesce($3,note) WHERE id=$1 RETURNING id', [id(req.params.id), input.status, input.note ?? null]), 'Enquiry');
  await act(req, 'enquiry.updated', `enquiry:${req.params.id}`, input);
  res.json(input);
});

r.post('/staff', staff('admin'), async (req, res) => {
  const input = body({ user_id: text(100), name: text(100), role: z.enum(['admin', 'campaign_manager', 'moderator', 'finance']) }, req);
  await q('INSERT INTO ctmarket.staff (user_id, name, role) VALUES ($1,$2,$3) ON CONFLICT (user_id) DO UPDATE SET name=$2, role=$3',
    [input.user_id, input.name, input.role]);
  await act(req, 'staff.saved', `user:${input.user_id}`, { role: input.role });
  res.status(201).json(input);
});

// Deletes the files of campaigns closed longer than the set number of days. It also runs by itself once a day.
r.post('/media/cleanup', staff('admin'), async (req, res) => {
  if (!(config.mediaKeepDays > 0)) fail(409, 'OFF', 'Removal of old videos is not switched on');
  const result = await cleanup.run();
  await act(req, 'media.cleanup', 'media', result);
  res.json(result);
});

r.get('/settings', async (req, res) => res.json({
  media_keep_days: config.mediaKeepDays,
  min_payout_paise: config.minPayoutPaise, terms_version: config.termsVersion,
  email: config.email.on, invoices: invoices.enabled(), tax_percent: config.tds.percent, gateway_payouts: bankpayouts.enabled(), suggestions: await ai.enabled(),
}));

module.exports = r;
