'use strict';
const crypto = require('crypto');
const config = require('../config');
const { q, one, tx, fail, found, db, audit, encrypt } = require('../lib/core');
const { router, signedIn, body, id, limit, text, webUrl, z } = require('../lib/http');
const { postId, profileUrl, PLATFORMS } = require('../lib/platforms');
const { accrualCap, rewardFor } = require('../lib/money');
const { PAYABLE, GRACE_HOURS } = require('../services/rewards');
const flags = require('../services/flags');
const referrals = require('../services/referrals');

const DAY = 86_400_000;

const r = router();
r.use(signedIn);

const profile = (userId) => one(
  `SELECT user_id, display_name, handle, email, phone, country, language, categories, status, kyc_status, payout_hint, terms_version, open_to_offers, offer_bio, on_leaderboard
   FROM ctmarket.creators WHERE user_id=$1`, [userId]);
const me = async (req) => (await profile(req.auth.userId)) || fail(409, 'NO_PROFILE', 'Create your creator profile first');
const activeMe = async (req) => {
  const creator = await me(req);
  if (creator.status !== 'active') fail(403, 'SUSPENDED', 'Your creator account is suspended');
  return creator;
};

r.get('/me', async (req, res) => res.json({ profile: (await profile(req.auth.userId)) || null }));

// Shows the handle and the verified views on the public leaderboard, or takes them off again.
r.put('/leaderboard', limit(60, 30), async (req, res) => {
  await activeMe(req);
  const { show } = body({ show: z.boolean() }, req);
  await q('UPDATE ctmarket.creators SET on_leaderboard=$2 WHERE user_id=$1', [req.auth.userId, show]);
  await audit(db, req.auth.userId, show ? 'leaderboard.joined' : 'leaderboard.left', `creator:${req.auth.userId}`);
  res.json({ on_leaderboard: show });
});

r.put('/me', limit(60, 30), async (req, res) => {
  const input = body({
    display_name: text(100),
    // Written like an Instagram name. "@Allen Krewzz" or a pasted profile link becomes "allenkrewzz".
    handle: z.string().trim().transform((s) => s.replace(/^(https?:\/\/)?(www\.)?(instagram|youtube|facebook|tiktok)\.com\//i, '').split(/[?#]/)[0]
      .replace(/^@+|\/+$/g, '').replace(/\s+/g, '').toLowerCase()).pipe(z.string().regex(/^[a-z0-9_.]{3,30}$/, '3 to 30 letters, numbers, dot or underscore')),
    email: z.string().trim().email().max(200), phone: text(20, 0).optional(), country: z.string().trim().length(2),
    language: text(40), categories: z.array(text(40)).max(8).default([]),
    adult: z.boolean(), accept_terms: z.boolean(),
    ref: z.string().trim().regex(/^[a-z0-9]{3,30}$/i).optional(), // creator link code, used only when the profile is first created
  }, req);
  if (!input.adult) fail(400, 'AGE', 'You must be 18 or older to join');
  if (!input.accept_terms) fail(400, 'TERMS', 'Accept the creator terms to join');
  if (config.requireVerifiedEmail && req.auth.emailVerified !== true) fail(403, 'VERIFY_EMAIL', 'Verify your email address first');
  const clash = await one('SELECT 1 FROM ctmarket.creators WHERE lower(handle)=lower($1) AND user_id<>$2', [input.handle, req.auth.userId]);
  if (clash) fail(409, 'HANDLE_TAKEN', 'That handle is taken');
  const saved = await one(
    `INSERT INTO ctmarket.creators (user_id, display_name, handle, email, phone, country, language, categories, terms_accepted_at, terms_version)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),$9)
     ON CONFLICT (user_id) DO UPDATE SET display_name=$2, handle=$3, email=$4, phone=$5, country=$6, language=$7, categories=$8, terms_accepted_at=now(), terms_version=$9
     RETURNING user_id, email, phone, (xmax = 0) AS created`,
    [req.auth.userId, input.display_name, input.handle, input.email, input.phone || null, input.country.toUpperCase(), input.language, input.categories, config.termsVersion]);
  if (saved.created && input.ref) await referrals.attribute({ q, one }, saved, input.ref);
  res.json({ profile: await profile(req.auth.userId) });
});

// The creator's own link, and what it has earned. Friends are never named.
r.get('/referral', async (req, res) => {
  await me(req);
  res.json(await referrals.dashboard(req.auth.userId));
});

r.get('/accounts', async (req, res) => {
  await me(req);
  res.json(await q('SELECT id, platform, url, check_code, status FROM ctmarket.social_accounts WHERE creator_id=$1 ORDER BY id', [req.auth.userId]));
});
// Official OAuth needs each platform's app review. Until then ownership is checked by hand:
// the creator puts a code in their public bio and staff look for it.
r.post('/accounts', limit(60, 20), async (req, res) => {
  await activeMe(req);
  const input = body({ platform: z.enum(PLATFORMS), url: z.string().trim().min(3).max(500) }, req);
  const url = profileUrl(input.platform, input.url) || fail(400, 'LINK', 'Paste the link to your profile on the platform you chose');
  if (await one("SELECT 1 FROM ctmarket.social_accounts WHERE lower(url)=lower($1) AND status<>'rejected'", [url])) {
    fail(409, 'ACCOUNT_TAKEN', 'That account is already registered');
  }
  const code = `BR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  res.status(201).json(await one(
    'INSERT INTO ctmarket.social_accounts (creator_id, platform, url, check_code) VALUES ($1,$2,$3,$4) RETURNING id, platform, url, check_code, status',
    [req.auth.userId, input.platform, url, code]));
});

// Added by mistake, or no longer theirs. Posts already sent keep their own records.
r.delete('/accounts/:id', limit(60, 30), async (req, res) => {
  await activeMe(req);
  const row = found(await one('DELETE FROM ctmarket.social_accounts WHERE id=$1 AND creator_id=$2 RETURNING id, platform', [id(req.params.id), req.auth.userId]), 'Account');
  // The link is left out: the log is kept after personal data is deleted.
  await audit(db, req.auth.userId, 'account.removed', `account:${row.id}`, { platform: row.platform });
  res.json({ removed: true });
});

r.put('/payout-details', limit(60, 10), async (req, res) => {
  await activeMe(req);
  const input = body({
    legal_name: text(120), pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'enter a valid PAN').optional(),
    method: z.enum(['upi', 'bank', 'international']),
    iban: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6,34}$/).optional(), swift: z.string().trim().toUpperCase().regex(/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/).optional(), upi_id: z.string().trim().regex(/^[\w.-]{2,}@[A-Za-z]{2,}$/).optional(),
    account_number: z.string().trim().regex(/^\d{6,20}$/).optional(), ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/).optional(),
  }, req);
  const needed = { upi: [input.upi_id], bank: [input.account_number, input.ifsc], international: [input.iban, input.swift] }[input.method];
  if (!needed.every(Boolean)) fail(400, 'INVALID', 'Enter the payout account details');
  const hint = input.method === 'upi' ? `UPI ${input.upi_id.replace(/^(.{2}).*(@.*)$/, '$1***$2')}` : `Bank account ending ${(input.account_number || input.iban).slice(-4)}`;
  await q("UPDATE ctmarket.creators SET payout_encrypted=$2, payout_hint=$3, kyc_status='submitted' WHERE user_id=$1", [req.auth.userId, encrypt(input), hint]);
  await audit(db, req.auth.userId, 'payout_details.saved', `creator:${req.auth.userId}`);
  res.json({ payout_hint: hint, kyc_status: 'submitted' });
});

const CAMPAIGN = `
  SELECT c.id, c.slug, c.title, c.objective, c.brief, c.asset_url, c.landing_url, c.allowed_edits, c.disclosure_tag, c.prohibited_claims,
         c.platforms, c.country, c.language, c.starts_at, c.ends_at, c.status, c.rate_paise_per_million, c.settle_days,
         b.name AS brand, p.status AS my_status, (p.auto_post_at IS NOT NULL) AS auto_post
  FROM ctmarket.campaigns c JOIN ctmarket.brands b ON b.id=c.brand_id
  LEFT JOIN ctmarket.participations p ON p.campaign_id=c.id AND p.creator_id=$1`;

r.get('/campaigns', async (req, res) => {
  await me(req);
  res.json(await q(`${CAMPAIGN} WHERE (c.status IN ('funded','active') AND c.ends_at > now()) OR p.id IS NOT NULL ORDER BY c.starts_at DESC`, [req.auth.userId]));
});

r.post('/campaigns/:id/apply', limit(60, 60), async (req, res) => {
  await activeMe(req);
  const campaignId = id(req.params.id);
  const input = body({ accept_campaign_terms: z.literal(true, { error: 'Accept the campaign rules to apply' }), allow_auto_post: z.boolean().default(false) }, req);
  const campaign = found(await one("SELECT platforms FROM ctmarket.campaigns WHERE id=$1 AND status IN ('funded','active') AND ends_at>now()", [campaignId]), 'Open campaign');
  const account = await one("SELECT 1 FROM ctmarket.social_accounts WHERE creator_id=$1 AND status='verified' AND platform = ANY($2)", [req.auth.userId, campaign.platforms]);
  if (!account) fail(409, 'NO_VERIFIED_ACCOUNT', 'You need a verified account on one of the campaign platforms');
  await q('INSERT INTO ctmarket.participations (campaign_id, creator_id, auto_post_at) VALUES ($1,$2, CASE WHEN $3 THEN now() END) ON CONFLICT DO NOTHING', [campaignId, req.auth.userId, input.allow_auto_post]);
  res.status(201).json({ applied: true });
});

r.get('/posts', async (req, res) => {
  await me(req);
  res.json(await q(
    `SELECT p.id, p.url, p.platform, p.published_at, p.status, p.review_note, c.title AS campaign, c.rate_paise_per_million,
            (SELECT coalesce(sum(amount_paise),0)::bigint FROM ctmarket.reward_entries e WHERE e.post_id=p.id) AS earned_paise,
            v.views AS verified_views, v.reviewed_at AS verified_at, w.views AS pending_views
     FROM ctmarket.posts p JOIN ctmarket.campaigns c ON c.id=p.campaign_id
     LEFT JOIN LATERAL (SELECT views, reviewed_at FROM ctmarket.snapshots WHERE post_id=p.id AND status='verified' ORDER BY taken_at DESC LIMIT 1) v ON true
     LEFT JOIN LATERAL (SELECT views FROM ctmarket.snapshots WHERE post_id=p.id AND status='pending' ORDER BY taken_at DESC LIMIT 1) w ON true
     WHERE p.creator_id=$1 ORDER BY p.id DESC`, [req.auth.userId]));
});

r.post('/campaigns/:id/posts', limit(60, 60), async (req, res) => {
  await activeMe(req);
  const campaignId = id(req.params.id);
  const input = body({ platform: z.enum(PLATFORMS), url: webUrl, published_at: z.coerce.date(), disclosed: z.boolean(), version_id: z.number().int().positive().optional() }, req);
  if (!input.disclosed) fail(400, 'DISCLOSURE', 'The post must carry the advertising disclosure');
  const campaign = found(await one(
    "SELECT c.* FROM ctmarket.campaigns c JOIN ctmarket.participations p ON p.campaign_id=c.id WHERE c.id=$1 AND p.creator_id=$2 AND p.status='accepted'",
    [campaignId, req.auth.userId]), 'Campaign you were accepted into');
  if (campaign.status !== 'active') fail(409, 'CAMPAIGN_STATE', `This campaign is ${campaign.status}`);
  if (!campaign.platforms.includes(input.platform)) fail(400, 'PLATFORM', 'The campaign does not run on that platform');
  // Only the day is asked for, so a video posted on the first day counts, whatever the hour or time zone.
  const at = input.published_at.getTime();
  if (at + DAY <= campaign.starts_at.getTime() || at > campaign.ends_at.getTime() || at > Date.now() + 14 * 3_600_000) {
    fail(400, 'WINDOW', 'The post must be published inside the campaign dates');
  }
  if (!await one("SELECT 1 FROM ctmarket.social_accounts WHERE creator_id=$1 AND platform=$2 AND status='verified'", [req.auth.userId, input.platform])) {
    fail(409, 'NO_VERIFIED_ACCOUNT', 'Verify your account on that platform first');
  }
  const externalId = postId(input.platform, input.url) || fail(400, 'LINK', 'That is not a video link for the chosen platform');
  if (await one("SELECT 1 FROM ctmarket.posts WHERE platform=$1 AND external_id=$2 AND status<>'rejected'", [input.platform, externalId])) {
    fail(409, 'DUPLICATE', 'This video has already been submitted');
  }
  if (input.version_id && !await one('SELECT 1 FROM ctmarket.versions WHERE id=$1 AND campaign_id=$2 AND assigned_to=$3', [input.version_id, campaignId, req.auth.userId])) {
    fail(404, 'NOT_FOUND', 'That video is not in your queue');
  }
  res.status(201).json(await one(
    'INSERT INTO ctmarket.posts (campaign_id, creator_id, platform, url, external_id, published_at, version_id) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, status',
    [campaignId, req.auth.userId, input.platform, input.url, externalId, input.published_at, input.version_id ?? null]));
});

r.post('/posts/:id/views', limit(60, 60), async (req, res) => {
  await activeMe(req);
  const input = body({ views: z.number().int().min(0).max(5_000_000_000), evidence_url: webUrl }, req);
  const post = found(await one('SELECT * FROM ctmarket.posts WHERE id=$1 AND creator_id=$2', [id(req.params.id), req.auth.userId]), 'Post');
  if (post.status === 'rejected') fail(409, 'POST_REJECTED', 'This post was not accepted');
  // A count nobody can confirm any more would sit in the queue and stop the campaign from being closed.
  const open = await one(
    "SELECT 1 FROM ctmarket.campaigns WHERE id=$1 AND status IN ('active','paused','capped','completed') AND now() <= ends_at + make_interval(hours => $2)",
    [post.campaign_id, GRACE_HOURS]);
  if (!open) fail(409, 'CAMPAIGN_STATE', 'This campaign is closed to new view counts');
  await tx(async (t) => {
    await t.q('SELECT 1 FROM ctmarket.posts WHERE id=$1 FOR UPDATE', [post.id]);
    // One report waits at a time: a newer one replaces it.
    await t.q("UPDATE ctmarket.snapshots SET status='rejected', review_note='replaced by a newer report' WHERE post_id=$1 AND status='pending'", [post.id]);
    await t.q("INSERT INTO ctmarket.snapshots (post_id, views, source, evidence_url, recorded_by) VALUES ($1,$2,'creator_evidence',$3,$4)",
      [post.id, input.views, input.evidence_url, req.auth.userId]);
    await flags.check(t, post.id);
  });
  res.status(201).json({ pending: true });
});

r.get('/earnings', async (req, res) => {
  await me(req);
  const userId = req.auth.userId;
  const [sums, payable, pendingRows, payouts, bonus] = await Promise.all([
    one(`SELECT coalesce(sum(e.amount_paise),0)::bigint AS approved,
                coalesce(sum(e.amount_paise) FILTER (WHERE y.status='paid'),0)::bigint AS paid,
                coalesce(sum(e.amount_paise) FILTER (WHERE y.status IN ('prepared','approved','sending')),0)::bigint AS processing
         FROM ctmarket.reward_entries e LEFT JOIN ctmarket.payouts y ON y.id=e.payout_id WHERE e.creator_id=$1`, [userId]),
    one(`SELECT coalesce(sum(e.amount_paise),0)::bigint AS total ${PAYABLE}`, [userId]),
    q(`SELECT s.views, c.rate_paise_per_million, c.creator_pool_paise, c.service_fee_paise, c.operations_paise, c.funded_paise, c.accrued_paise,
              (SELECT coalesce(sum(amount_paise),0)::bigint FROM ctmarket.reward_entries e WHERE e.post_id=p.id) AS earned
       FROM ctmarket.snapshots s JOIN ctmarket.posts p ON p.id=s.post_id JOIN ctmarket.campaigns c ON c.id=p.campaign_id
       WHERE p.creator_id=$1 AND s.status='pending'`, [userId]),
    q('SELECT id, amount_paise, tds_paise, status, reference, created_at, paid_at FROM ctmarket.payouts WHERE creator_id=$1 ORDER BY id DESC', [userId]),
    one(`SELECT coalesce(sum(b.amount_paise) FILTER (WHERE b.status='held' AND b.payout_id IS NULL),0)::bigint AS open,
                coalesce(sum(b.amount_paise) FILTER (WHERE ${referrals.RELEASED}),0)::bigint AS payable,
                coalesce(sum(b.amount_paise) FILTER (WHERE b.status='held' AND y.status IN ('prepared','approved','sending')),0)::bigint AS processing,
                coalesce(sum(b.amount_paise) FILTER (WHERE y.status='paid'),0)::bigint AS paid
         FROM ctmarket.creator_referral_bonuses b LEFT JOIN ctmarket.payouts y ON y.id=b.payout_id WHERE b.referrer_id=$1`, [userId]),
  ]);
  const estimate = pendingRows.reduce((sum, row) => sum + Math.max(0,
    Math.min(rewardFor(row.views, row.rate_paise_per_million) - row.earned, accrualCap(row) - row.accrued_paise)), 0);
  res.json({
    estimated_unverified_paise: estimate,
    approved_paise: sums.approved - sums.paid - sums.processing + bonus.open,
    payable_paise: payable.total + bonus.payable,
    processing_paise: sums.processing + bonus.processing,
    paid_paise: sums.paid + bonus.paid,
    min_payout_paise: config.minPayoutPaise,
    payouts,
  });
});

r.post('/disputes', limit(60, 10), async (req, res) => {
  // Open to a suspended creator too: it is how they question a decision.
  await me(req);
  const input = body({ post_id: z.number().int().positive(), message: text(2000, 10) }, req);
  found(await one('SELECT 1 FROM ctmarket.posts WHERE id=$1 AND creator_id=$2', [input.post_id, req.auth.userId]), 'Post');
  res.status(201).json(await one('INSERT INTO ctmarket.disputes (creator_id, post_id, message) VALUES ($1,$2,$3) RETURNING id, status',
    [req.auth.userId, input.post_id, input.message]));
});
r.get('/disputes', async (req, res) => {
  res.json(await q('SELECT id, post_id, message, status, resolution, created_at FROM ctmarket.disputes WHERE creator_id=$1 ORDER BY id DESC', [req.auth.userId]));
});

module.exports = r;
