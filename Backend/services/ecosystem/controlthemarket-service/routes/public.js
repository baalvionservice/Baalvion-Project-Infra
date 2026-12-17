'use strict';
// No sign-in. Totals are aggregates of verified views only; nothing about people or money paid.
const config = require('../config');
const { q, one, found, db, audit } = require('../lib/core');
const { router, body, limit, text, z } = require('../lib/http');

const r = router();

const VERIFIED = `
  SELECT DISTINCT ON (s.post_id) s.post_id, s.views, s.reviewed_at, p.platform, p.campaign_id, p.creator_id
  FROM ctmarket.snapshots s JOIN ctmarket.posts p ON p.id=s.post_id
  WHERE s.status='verified' AND p.status='approved'
  ORDER BY s.post_id, s.taken_at DESC`;

r.get('/stats', async (req, res) => {
  const [totals, platforms, counts] = await Promise.all([
    one(`SELECT coalesce(sum(views),0)::bigint AS views, count(*)::int AS videos,
                count(DISTINCT creator_id)::int AS creators, max(reviewed_at) AS updated_at, min(reviewed_at) AS since FROM (${VERIFIED}) v`),
    q(`SELECT platform, sum(views)::bigint AS views FROM (${VERIFIED}) v GROUP BY platform ORDER BY 2 DESC`),
    one(`SELECT (SELECT count(*)::int FROM ctmarket.creators WHERE status='active') AS registered_creators,
                (SELECT count(*)::int FROM ctmarket.campaigns WHERE status='active') AS active_campaigns,
                (SELECT count(*)::int FROM ctmarket.campaigns WHERE status IN ('completed','reconciled','settled')) AS completed_campaigns`),
  ]);
  res.json({ ...totals, ...counts, platforms });
});

const CASE = `
  SELECT c.slug, c.title, c.objective, b.name AS brand, c.starts_at, c.ends_at, c.status,
         coalesce(sum(v.views),0)::bigint AS views, count(v.post_id)::int AS videos,
         count(DISTINCT v.creator_id)::int AS creators, count(DISTINCT v.platform)::int AS platforms,
         max(v.reviewed_at) AS updated_at
  FROM ctmarket.campaigns c JOIN ctmarket.brands b ON b.id=c.brand_id
  LEFT JOIN (${VERIFIED}) v ON v.campaign_id=c.id
  WHERE c.public_listed AND c.status IN ('active','paused','capped','completed','reconciled','settled')`;

r.get('/campaigns', async (req, res) => {
  res.json(await q(`${CASE} GROUP BY c.id, b.name ORDER BY views DESC LIMIT 100`));
});
r.get('/campaigns/:slug', async (req, res) => {
  res.json(found(await one(`${CASE} AND c.slug=$1 GROUP BY c.id, b.name`, [req.params.slug]), 'Campaign'));
});

// Creators who chose to be listed, ranked by verified views. Handle, country and counts only.
// No sign-in: a visitor opened a creator's invite link. The website asks whether the code is real.
r.post('/creator-referrals/:code/visit', limit(1, 120), async (req, res) => {
  if (!/^[a-z0-9]{3,30}$/i.test(req.params.code)) return res.json({ valid: false });
  return res.json({ valid: await require('../services/referrals').visit(req.params.code) });
});

r.get('/leaderboard', limit(1, 120), async (req, res) => {
  const recent = req.query.period === '30d';
  res.json(await q(
    `SELECT k.handle, k.country, count(v.post_id)::int AS videos, sum(v.views)::bigint AS views
     FROM (${VERIFIED}) v JOIN ctmarket.creators k ON k.user_id=v.creator_id
     JOIN ctmarket.posts p ON p.id=v.post_id
     WHERE k.on_leaderboard AND k.status='active' AND (NOT $1::boolean OR p.published_at > now() - interval '30 days')
     GROUP BY k.user_id, k.handle, k.country HAVING sum(v.views) > 0 ORDER BY views DESC, k.handle LIMIT 50`, [recent]));
});

r.get('/rules', (req, res) => {
  res.json({ rate_paise_per_million: 1_000_000, min_payout_paise: config.minPayoutPaise, terms_version: config.termsVersion,
    affiliate_percent: config.affiliateBps / 100, affiliate_hold_days: config.affiliateHoldDays,
    creator_referral_percent: config.referralBps / 100, creator_referral_window_days: config.referralWindowDays, creator_referral_hold_days: config.referralHoldDays });
});

r.post('/enquiries', limit(60, 5), async (req, res) => {
  const input = body({
    name: text(100), email: z.string().trim().email().max(200), company: text(150, 0).optional(),
    topic: z.enum(['brand', 'creator', 'support', 'privacy', 'enterprise']), message: text(4000, 10),
    website: z.string().max(200).optional(), // left empty by people, filled in by bots
  }, req);
  if (!input.website) {
    const row = await one('INSERT INTO ctmarket.enquiries (name, email, company, topic, message) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [input.name, input.email, input.company || null, input.topic, input.message]);
    await audit(db, 'public', 'enquiry.received', `enquiry:${row.id}`);
  }
  res.status(201).json({ received: true });
});

module.exports = r;
