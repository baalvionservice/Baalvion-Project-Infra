'use strict';
// Videos, versions, the creator queue, plans, payments, connected accounts and publishing.
const crypto = require('crypto');
const fs = require('fs');
const { pipeline } = require('stream/promises');
const { Transform } = require('stream');
const express = require('express');
const config = require('../config');
const { q, one, tx, fail, found, audit, db } = require('../lib/core');
const invoices = require('../services/invoices');
const { router, signedIn, staff, body, id, limit, text, z } = require('../lib/http');
const video = require('../lib/video');
const versions = require('../services/versions');
const billing = require('../services/billing');
const { yearlyPrice } = require('../lib/money');
const rewards = require('../services/rewards');
const social = require('../services/social');
const { validMediaLink } = require('../lib/media-link');
const publishing = require('../services/publishing');
const bankpayouts = require('../services/bankpayouts');
const ai = require('../services/ai');
const { brandFor, requireBrand, requireOwner } = require('../lib/brands');

const r = router();

const ownCampaign = async (req) => {
  const brand = await requireBrand(req);
  const campaign = found(await one('SELECT * FROM ctmarket.campaigns WHERE id=$1 AND brand_id=$2', [id(req.params.id), brand.id]), 'Campaign');
  return { brand, campaign };
};
const creatorOf = async (req) => {
  const creator = found(await one('SELECT * FROM ctmarket.creators WHERE user_id=$1', [req.auth.userId]), 'Creator profile');
  if (creator.status !== 'active') fail(403, 'SUSPENDED', 'Your creator account is suspended');
  return creator;
};

// ---- Brand: upload and versions ----
r.post('/brand/campaigns/:id/videos', signedIn, limit(60, 30), async (req, res) => {
  const { campaign } = await ownCampaign(req);
  if (['completed', 'reconciled', 'settled', 'rejected', 'cancelled'].includes(campaign.status)) fail(409, 'STATE', `Campaign is ${campaign.status}`);
  if (!req.is('application/octet-stream')) fail(400, 'INVALID', 'Send the video file');
  if (req.query.rights !== '1') fail(400, 'RIGHTS', 'Confirm that you own this video and allow it to be edited and posted');
  const name = `source-${crypto.randomBytes(12).toString('hex')}.mp4`;
  const target = versions.mediaPath(name);
  let size = 0;
  const meter = new Transform({
    transform(chunk, encoding, done) {
      size += chunk.length;
      done(size > config.maxUploadBytes ? new Error('TOO_BIG') : null, chunk);
    },
  });
  try {
    await pipeline(req, meter, fs.createWriteStream(target));
    const info = await video.probe(target).catch(() => fail(400, 'NOT_VIDEO', 'Upload an MP4 or MOV video'));
    if (!(info.duration >= 2 && info.duration <= 180)) fail(400, 'LENGTH', 'The video must be between 2 seconds and 3 minutes');
    const row = await one(
      'INSERT INTO ctmarket.videos (campaign_id, original_name, file, size_bytes, duration_seconds, rights_confirmed_at, ai_content) VALUES ($1,$2,$3,$4,$5, now(), $6) RETURNING id, original_name, duration_seconds, ai_content',
      [campaign.id, String(req.query.name || 'video.mp4').slice(0, 200), name, size, info.duration, req.query.ai === '1']);
    await audit(db, req.auth.userId, 'video.uploaded', `video:${row.id}`, { size });
    res.status(201).json(row);
  } catch (err) {
    fs.rmSync(target, { force: true });
    if (err.message === 'TOO_BIG') fail(413, 'TOO_BIG', `The video must be under ${Math.round(config.maxUploadBytes / 1048576)} MB`);
    throw err;
  }
});

// Takes an uploaded video back, with the versions made from it. Not once a creator holds or has posted one.
r.delete('/brand/campaigns/:id/videos/:videoId', signedIn, limit(60, 30), async (req, res) => {
  const { campaign } = await ownCampaign(req);
  const videoId = id(req.params.videoId);
  const files = await tx(async (t) => {
    const source = found(await t.one('SELECT id, file FROM ctmarket.videos WHERE id=$1 AND campaign_id=$2 AND removed_at IS NULL FOR UPDATE', [videoId, campaign.id]), 'Video');
    const made = await t.q('SELECT id, file, status, assigned_to, assigned_at FROM ctmarket.versions WHERE video_id=$1 FOR UPDATE', [source.id]);
    if (made.some((v) => ['queued', 'rendering'].includes(v.status))) fail(409, 'BUSY', 'Versions are still being made from this video. Try again in a few minutes.');
    const used = await t.one(
      `SELECT 1 FROM ctmarket.versions v WHERE v.video_id=$1 AND (v.assigned_at > now() - make_interval(hours => $2)
         OR EXISTS (SELECT 1 FROM ctmarket.posts p WHERE p.version_id=v.id AND p.status<>'rejected'))`, [source.id, versions.HOLD_HOURS]);
    if (used) fail(409, 'IN_USE', 'A creator already holds or has posted a version of this video, so it cannot be removed. Write to support.');
    await t.q("UPDATE ctmarket.versions SET file=NULL, review='rejected', assigned_to=NULL, assigned_at=NULL WHERE video_id=$1", [source.id]);
    await t.q('UPDATE ctmarket.videos SET removed_at=now() WHERE id=$1', [source.id]);
    await audit(t, req.auth.userId, 'video.removed', `video:${source.id}`);
    return [source.file, ...made.map((v) => v.file)].filter(Boolean);
  });
  for (const file of files) fs.rmSync(versions.mediaPath(file), { force: true });
  res.json({ removed: true });
});

const listing = async (campaignId) => {
  const [videos, list] = await Promise.all([
    q('SELECT id, original_name, duration_seconds, ai_content, rights_confirmed_at, created_at FROM ctmarket.videos WHERE campaign_id=$1 AND removed_at IS NULL ORDER BY id DESC', [campaignId]),
    q(`SELECT v.id, v.shape, v.style, v.hook, v.caption, v.status, v.review, v.error, (v.status='ready' AND v.file IS NULL) AS removed,
              CASE WHEN v.assigned_at > now() - make_interval(hours => $2)
                     OR EXISTS (SELECT 1 FROM ctmarket.posts p WHERE p.version_id=v.id AND p.status<>'rejected') THEN k.handle END AS held_by,
              (SELECT url FROM ctmarket.posts p WHERE p.version_id=v.id AND p.status<>'rejected') AS post_url
       FROM ctmarket.versions v LEFT JOIN ctmarket.creators k ON k.user_id=v.assigned_to WHERE v.campaign_id=$1 ORDER BY v.id DESC`, [campaignId, versions.HOLD_HOURS]),
  ]);
  const styles = Object.entries(video.STYLES).map(([id, s]) => [id, s.label]);
  return { videos, versions: list, styles, max_versions: versions.MAX_AT_ONCE, suggestions: await ai.enabled() };
};
r.get('/brand/campaigns/:id/videos', signedIn, async (req, res) => {
  const { brand, campaign } = await ownCampaign(req);
  res.json({ ...await listing(campaign.id), credits: await versions.balance(db, brand.id), credits_per_version: config.creditsPerVersion });
});

const line = z.string().trim().min(2).max(90).refine(video.canDraw, 'use English, Hindi or another Latin, Greek or Cyrillic language, without emoji');
const versionInput = (req) => body({
  hooks: z.array(line).min(1).max(50), captions: z.array(line).max(50).default([]),
  shapes: z.array(z.enum(['9:16', '1:1', '16:9'])).min(1),
  styles: z.array(z.enum(Object.keys(video.STYLES))).min(1).default(['classic']), start_offsets: z.array(z.number().min(0).max(170)).min(1).max(10).default([0]),
}, req);
const review = async (req, campaign) => {
  const { ids, decision } = body({ ids: z.array(z.number().int().positive()).min(1).max(1000), decision: z.enum(['approved', 'rejected']) }, req);
  // A video a creator already holds cannot be withdrawn from under them.
  const rows = await q(
    `UPDATE ctmarket.versions v SET review=$3, assigned_to=NULL, assigned_at=NULL
     WHERE v.campaign_id=$1 AND v.id = ANY($2) AND v.status='ready' AND v.file IS NOT NULL AND (v.assigned_to IS NULL OR v.assigned_at <= now() - make_interval(hours => $4))
       AND NOT EXISTS (SELECT 1 FROM ctmarket.posts p WHERE p.version_id=v.id AND p.status<>'rejected')
     RETURNING v.id`,
    [campaign.id, ids, decision, versions.HOLD_HOURS]);
  await audit(db, req.auth.userId, `versions.${decision}`, `campaign:${campaign.id}`, { count: rows.length });
  return { changed: rows.length };
};
r.post('/brand/campaigns/:id/videos/:videoId/versions', signedIn, limit(60, 30), async (req, res) => {
  const { brand, campaign } = await ownCampaign(req);
  res.status(201).json(await versions.queue(req.auth.userId, brand, campaign.id, id(req.params.videoId), versionInput(req)));
});
r.post('/brand/campaigns/:id/versions/review', signedIn, async (req, res) => {
  const { campaign } = await ownCampaign(req);
  res.json(await review(req, campaign));
});
// Suggested lines cost money per request, so each brand gets a daily number.
r.post('/brand/campaigns/:id/suggest', signedIn, limit(60, 30), async (req, res) => {
  const { brand, campaign } = await ownCampaign(req);
  const { n } = await one("SELECT count(*)::int AS n FROM ctmarket.audit_events WHERE action='ai.suggest' AND subject=$1 AND created_at > now() - interval '24 hours'", [`brand:${brand.id}`]);
  if (n >= config.ai.dailyPerBrand) fail(429, 'AI_LIMIT', 'You have used today\'s suggestions. Try again tomorrow.');
  const lines = await ai.suggest(campaign);
  await audit(db, req.auth.userId, 'ai.suggest', `brand:${brand.id}`, { campaign: campaign.id });
  res.json(lines);
});
r.post('/brand/campaigns/:id/pay', signedIn, limit(60, 10), async (req, res) => {
  await requireOwner(req);
  const { brand, campaign } = await ownCampaign(req);
  res.status(201).json(await billing.checkoutCampaign(req.auth.userId, brand, campaign.id));
});

// ---- Staff: watch what was submitted, make and approve versions, publish ----
const anyCampaign = async (req) => found(await one('SELECT * FROM ctmarket.campaigns WHERE id=$1', [id(req.params.id)]), 'Campaign');
const handlers = staff('campaign_manager', 'moderator');
r.get('/admin/campaigns/:id/videos', signedIn, staff(), async (req, res) => {
  const campaign = await anyCampaign(req);
  res.json({ ...await listing(campaign.id), payments: billing.enabled() });
});
r.post('/admin/campaigns/:id/videos/:videoId/versions', signedIn, handlers, async (req, res) => {
  const campaign = await anyCampaign(req);
  if (['completed', 'reconciled', 'settled', 'rejected', 'cancelled'].includes(campaign.status)) fail(409, 'STATE', `Campaign is ${campaign.status}`);
  res.status(201).json(await versions.queue(req.auth.userId, { id: campaign.brand_id }, campaign.id, id(req.params.videoId), versionInput(req), { free: true }));
});
r.post('/admin/campaigns/:id/suggest', signedIn, handlers, async (req, res) => {
  const campaign = await anyCampaign(req);
  const lines = await ai.suggest(campaign);
  await audit(db, req.auth.userId, 'ai.suggest', `staff:${campaign.id}`);
  res.json(lines);
});
r.post('/admin/campaigns/:id/versions/review', signedIn, handlers, async (req, res) => res.json(await review(req, await anyCampaign(req))));
r.get('/admin/campaigns/:id/publish', signedIn, staff(), async (req, res) => res.json(await publishing.overview(id(req.params.id))));
r.post('/admin/campaigns/:id/publish', signedIn, staff('campaign_manager'), async (req, res) => {
  res.status(202).json(await publishing.enqueue(req.auth.userId, id(req.params.id)));
});

// ---- A submitted video's file: for its owner or staff ----
const isStaff = async (req) => (req.auth.roles || []).includes('super_admin') || Boolean(await one('SELECT 1 FROM ctmarket.staff WHERE user_id=$1', [req.auth.userId]));
r.get('/videos/:id/file', signedIn, async (req, res) => {
  const row = found(await one(
    'SELECT s.file, c.brand_id FROM ctmarket.videos s JOIN ctmarket.campaigns c ON c.id=s.campaign_id WHERE s.id=$1 AND s.removed_at IS NULL', [id(req.params.id)]), 'Video');
  if ((await brandFor(req.auth.userId))?.id !== row.brand_id && !await isStaff(req)) fail(404, 'NOT_FOUND', 'Video not found');
  res.set('Cache-Control', 'private, no-store').type('video/mp4').sendFile(versions.mediaPath(row.file), { dotfiles: 'allow' });
});

// ---- A version's file: for the brand that made it, the creator holding it, or staff ----
r.get('/versions/:id/file', signedIn, async (req, res) => {
  const row = found(await one(
    "SELECT v.file, v.assigned_to, c.brand_id FROM ctmarket.versions v JOIN ctmarket.campaigns c ON c.id=v.campaign_id WHERE v.id=$1 AND v.status='ready' AND v.file IS NOT NULL", [id(req.params.id)]), 'Video');
  const allowed = row.assigned_to === req.auth.userId || (await brandFor(req.auth.userId))?.id === row.brand_id || await isStaff(req);
  if (!allowed) fail(404, 'NOT_FOUND', 'Video not found');
  res.set('Cache-Control', 'private, no-store').type('video/mp4').sendFile(versions.mediaPath(row.file), { dotfiles: 'allow' });
});

// ---- Creator: queue ----
r.get('/creator/queue', signedIn, async (req, res) => {
  await creatorOf(req);
  const list = await q(
    `SELECT v.id, v.shape, v.hook, v.caption, v.assigned_at, c.id AS campaign_id, c.title AS campaign, c.platforms, c.disclosure_tag, c.status AS campaign_status
     FROM ctmarket.versions v JOIN ctmarket.campaigns c ON c.id=v.campaign_id
     WHERE v.assigned_to=$1 AND v.status='ready' AND v.assigned_at > now() - make_interval(hours => $2)
       AND NOT EXISTS (SELECT 1 FROM ctmarket.posts p WHERE p.version_id=v.id AND p.status<>'rejected')
     ORDER BY v.assigned_at`, [req.auth.userId, versions.HOLD_HOURS]);
  res.json({ videos: list, connections: await social.status(req.auth.userId), hold_hours: versions.HOLD_HOURS });
});
r.post('/creator/campaigns/:id/claim', signedIn, limit(60, 60), async (req, res) => {
  await creatorOf(req);
  res.status(201).json(await versions.claim(req.auth.userId, id(req.params.id)));
});

// ---- Creator: connected accounts ----
const STATE_COOKIE = 'ctm_oauth_state';
// People connect from creators.<site>, and the platform answers on <site>, so both must receive the cookie.
const siteHost = new URL(config.siteUrl).hostname;
const stateCookie = { path: '/', ...(siteHost.includes('.') && !/^[\d.]+$/.test(siteHost) ? { domain: siteHost } : {}) };
const cookieOf = (req, name) => (req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).find(([k]) => k === name)?.[1];
r.get('/creator/social', signedIn, async (req, res) => {
  await creatorOf(req);
  res.json(await social.status(req.auth.userId));
});
r.post('/creator/social/:platform/connect', signedIn, limit(60, 20), async (req, res) => {
  await creatorOf(req);
  const { url, state } = await social.start(req.auth.userId, req.params.platform);
  // Ties the platform's answer to this browser, so a link sent to someone else cannot join their account to this one.
  res.cookie(STATE_COOKIE, state, { httpOnly: true, secure: config.production, sameSite: 'lax', maxAge: 600_000, ...stateCookie });
  res.json({ url });
});
r.get('/public/social/:platform/callback', limit(60, 30), async (req, res) => {
  const state = String(req.query.state || '');
  let outcome = 'connected';
  try {
    if (!state || cookieOf(req, STATE_COOKIE) !== state || !req.query.code) fail(400, 'STATE', 'cancelled or expired');
    await social.finish(req.params.platform, state, String(req.query.code));
  } catch (err) {
    console.error(JSON.stringify({ level: 'warn', message: `${req.params.platform} connect failed: ${err.message}` }));
    outcome = 'failed';
  }
  res.clearCookie(STATE_COOKIE, stateCookie).redirect(302, `${config.siteUrl}/creator?connect=${outcome}`);
});
// Instagram downloads the video from here. The link is signed and lasts an hour.
r.get('/public/media/:name', limit(60, 120), (req, res) => {
  if (!validMediaLink(req.params.name, req.query.expires, req.query.sig)) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } });
  res.sendFile(versions.mediaPath(req.params.name), { dotfiles: 'allow', headers: { 'Content-Type': 'video/mp4' } }, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } });
  });
});
r.delete('/creator/social/:platform', signedIn, async (req, res) => {
  await social.disconnect(req.auth.userId, req.params.platform);
  res.json({ disconnected: true });
});
r.put('/creator/social/facebook/page', signedIn, limit(60, 30), async (req, res) => {
  await creatorOf(req);
  const { page_id: pageId } = body({ page_id: text(60) }, req);
  await social.choosePage(req.auth.userId, pageId);
  res.json({ chosen: pageId });
});
r.get('/creator/social/tiktok/options', signedIn, limit(60, 60), async (req, res) => {
  await creatorOf(req);
  res.json(await social.PROVIDERS.tiktok.options(await social.session(req.auth.userId, 'tiktok')));
});
r.post('/creator/queue/:id/post/:platform', signedIn, limit(60, 30), async (req, res) => {
  await creatorOf(req);
  const input = body({ title: text(100, 3), confirm: z.literal(true), privacy: text(60).optional() }, req);
  res.status(201).json(await social.publish(req.auth.userId, id(req.params.id), req.params.platform, input));
});
// Permission for staff to post this campaign's approved videos to the creator's connected accounts.
r.put('/creator/campaigns/:id/auto-post', signedIn, async (req, res) => {
  await creatorOf(req);
  const { enabled } = body({ enabled: z.boolean() }, req);
  const row = found(await one(
    'UPDATE ctmarket.participations SET auto_post_at = CASE WHEN $3 THEN now() END WHERE campaign_id=$1 AND creator_id=$2 RETURNING campaign_id',
    [id(req.params.id), req.auth.userId, enabled]), 'Campaign you applied to');
  if (!enabled) await publishing.withdraw(req.auth.userId, row.campaign_id);
  await audit(db, req.auth.userId, enabled ? 'auto_post.allowed' : 'auto_post.stopped', `campaign:${row.campaign_id}`);
  res.json({ enabled });
});

// ---- Views: what platforms report, and what staff have checked ----
const reach = async (column, value) => {
  const rows = await q(
    `SELECT p.platform, count(*)::int AS posts, coalesce(sum(latest.views),0)::bigint AS reported, coalesce(sum(checked.views),0)::bigint AS verified
     FROM ctmarket.posts p JOIN ctmarket.campaigns c ON c.id=p.campaign_id JOIN ctmarket.brands b ON b.id=c.brand_id
     LEFT JOIN LATERAL (SELECT views FROM ctmarket.snapshots s WHERE s.post_id=p.id AND s.status<>'rejected' ORDER BY taken_at DESC LIMIT 1) latest ON true
     LEFT JOIN LATERAL (SELECT views FROM ctmarket.snapshots s WHERE s.post_id=p.id AND s.status='verified' ORDER BY taken_at DESC LIMIT 1) checked ON true
     WHERE p.status<>'rejected' AND p.external_id NOT LIKE 'uploading-%' AND ($1::text IS NULL OR ${column}=$1)
     GROUP BY p.platform ORDER BY p.platform`, [value]);
  const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
  return { platforms: rows, posts: sum('posts'), reported: sum('reported'), verified: sum('verified') };
};
r.get('/brand/reach', signedIn, async (req, res) => {
  const brand = await requireBrand(req);
  res.json(await reach('b.id::text', String(brand.id)));
});
r.get('/creator/reach', signedIn, async (req, res) => {
  await creatorOf(req);
  res.json(await reach('p.creator_id', req.auth.userId));
});
r.get('/admin/reach', signedIn, staff(), async (req, res) => {
  const connected = await q('SELECT platform, count(*)::int AS accounts FROM ctmarket.connections GROUP BY platform ORDER BY platform');
  res.json({ ...await reach('p.creator_id', null), connected });
});
r.post('/admin/views/sync', signedIn, handlers, async (req, res) => res.json(await social.syncViews()));
// Confirms every count read straight from a platform in one go. Counts typed in by creators are still checked one by one.
r.post('/admin/views/verify-platform', signedIn, handlers, async (req, res) => {
  const waiting = await q(
    `SELECT s.id FROM ctmarket.snapshots s JOIN ctmarket.posts p ON p.id=s.post_id
     WHERE s.status='pending' AND s.source='platform_api' AND p.status='approved'
       -- Anything flagged as unusual is left for a person to decide one by one.
       AND NOT EXISTS (SELECT 1 FROM ctmarket.post_flags f WHERE f.post_id=p.id AND f.status IN ('open','confirmed'))
     ORDER BY s.id LIMIT 2000`);
  let verified = 0;
  const failed = [];
  for (const row of waiting) {
    try {
      await rewards.reviewSnapshot(req.auth.userId, row.id, { decision: 'verify' });
      verified += 1;
    } catch (err) {
      failed.push({ id: row.id, reason: err.message });
    }
  }
  res.json({ verified, failed });
});

// ---- Plans and credits ----
r.get('/public/plans', async (req, res) => {
  const plans = (await q('SELECT id, name, price_minor, currency, credits, kind, bonus_credits FROM ctmarket.plans WHERE active ORDER BY kind, price_minor'))
    .map((p) => (p.kind === 'monthly' ? { ...p, yearly_price_minor: yearlyPrice(p.price_minor, config.yearlyDiscountPercent), yearly_credits: p.credits * 12 } : p));
  res.json({ plans, yearly_discount_percent: config.yearlyDiscountPercent, card_payments: billing.enabled(), tax_included: invoices.enabled(), credits_per_version: config.creditsPerVersion });
});
r.get('/brand/credits', signedIn, async (req, res) => {
  const brand = await requireBrand(req);
  res.json({
    balance: await versions.balance(db, brand.id), subscription: (await billing.current(brand.id)) ?? null,
    history: await q('SELECT id, credits, reason, created_at FROM ctmarket.credit_entries WHERE brand_id=$1 ORDER BY id DESC LIMIT 100', [brand.id]),
  });
});
r.post('/brand/subscription', signedIn, limit(60, 10), async (req, res) => {
  const brand = await requireOwner(req);
  const { plan_id: planId, interval } = body({ plan_id: z.number().int().positive(), interval: z.enum(['month', 'year']).default('month') }, req);
  res.status(201).json(await billing.subscribe(req.auth.userId, brand, planId, interval));
});
r.delete('/brand/subscription', signedIn, limit(60, 10), async (req, res) => {
  res.json(await billing.unsubscribe(req.auth.userId, await requireOwner(req)));
});
r.post('/brand/orders', signedIn, limit(60, 10), async (req, res) => {
  const brand = await requireOwner(req);
  const { plan_id: planId } = body({ plan_id: z.number().int().positive() }, req);
  res.status(201).json(await billing.checkout(req.auth.userId, brand, planId));
});
r.get('/public/payments/return', async (req, res) => {
  const paid = await billing.fromReturn(req.query);
  res.redirect(302, `${config.siteUrl}/brand?payment=${paid ? 'received' : 'not-confirmed'}`);
});

// ---- Creator payouts through the gateway, after the second person has approved ----
r.post('/admin/payouts/:id/send', signedIn, staff('finance'), async (req, res) => res.json(await bankpayouts.send(req.auth.userId, id(req.params.id))));
r.post('/admin/payouts/:id/check', signedIn, staff('finance'), async (req, res) => res.json(await bankpayouts.check(id(req.params.id))));

r.get('/admin/plans', signedIn, staff('finance'), async (req, res) => res.json(await q('SELECT * FROM ctmarket.plans ORDER BY id DESC')));
r.post('/admin/plans', signedIn, staff('finance'), async (req, res) => {
  const input = body({ name: text(60), price_minor: z.number().int().min(100).max(100_000_000_00), currency: z.enum(['USD', 'INR']), credits: z.number().int().min(1).max(1_000_000), kind: z.enum(['monthly', 'pack']).default('monthly'), bonus_credits: z.number().int().min(0).max(1_000_000).default(0) }, req);
  const plan = await one('INSERT INTO ctmarket.plans (name, price_minor, currency, credits, kind, bonus_credits) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *', [input.name, input.price_minor, input.currency, input.credits, input.kind, input.bonus_credits]);
  await audit(db, req.auth.userId, 'plan.created', `plan:${plan.id}`, input);
  res.status(201).json(plan);
});
r.post('/admin/plans/:id', signedIn, staff('finance'), async (req, res) => {
  const { active } = body({ active: z.boolean() }, req);
  found(await one('UPDATE ctmarket.plans SET active=$2 WHERE id=$1 RETURNING id', [id(req.params.id), active]), 'Plan');
  await audit(db, req.auth.userId, 'plan.changed', `plan:${req.params.id}`, { active });
  res.json({ active });
});
// Credits for a bank transfer, or to correct a mistake. The reference stops the same money being added twice.
r.post('/admin/brands/:id/credits', signedIn, staff('finance'), async (req, res) => {
  const input = body({ credits: z.number().int().min(-1_000_000).max(1_000_000).refine((n) => n !== 0, 'cannot be zero'), reason: text(200, 3), reference: text(100, 4) }, req);
  const brand = found(await one('SELECT id FROM ctmarket.brands WHERE id=$1', [id(req.params.id)]), 'Brand');
  const row = await one('INSERT INTO ctmarket.credit_entries (brand_id, credits, reason, reference) VALUES ($1,$2,$3,$4) ON CONFLICT (reference) DO NOTHING RETURNING id',
    [brand.id, input.credits, input.reason, `manual:${input.reference}`]);
  if (!row) fail(409, 'DUPLICATE', 'That reference is already recorded');
  await audit(db, req.auth.userId, 'credits.adjusted', `brand:${brand.id}`, input);
  res.status(201).json({ balance: await versions.balance(db, brand.id) });
});

// Razorpay signs the exact bytes it sends, so this one route reads the body unparsed.
const webhook = [express.raw({ type: '*/*', limit: '200kb' }), async (req, res) => {
  await billing.fromWebhook(req.body, req.get('x-razorpay-signature'));
  res.json({ received: true });
}];

module.exports = { router: r, webhook };
