'use strict';
const crypto = require('crypto');
const fs = require('fs');
const config = require('../config');
const { q, one, tx, fail, found, audit, notify } = require('../lib/core');
const { loginProfile, router, signedIn, body, id, limit, text, webUrl, z } = require('../lib/http');
const { PLATFORMS } = require('../lib/platforms');
const { brandFor, requireBrand, requireOwner } = require('../lib/brands');
const mail = require('../services/mail');
const affiliates = require('../services/affiliates');
const { mediaPath } = require('../services/versions');

const r = router();
r.use(signedIn);

r.get('/me', async (req, res) => res.json({ brand: (await brandFor(req.auth.userId)) || null }));

r.put('/me', limit(60, 30), async (req, res) => {
  const input = body({
    name: text(100), legal_name: text(200), website: webUrl.optional(), gstin: text(15, 15).optional(),
    contact_email: z.string().trim().email().max(200), contact_phone: text(20, 0).optional(),
    ref: z.string().trim().regex(/^[a-z0-9]{3,30}$/i).optional(), // affiliate link code, used only when the company is first created
  }, req);
  if (config.requireVerifiedEmail && req.auth.emailVerified !== true) fail(403, 'VERIFY_EMAIL', 'Verify your email address first');
  if ((await brandFor(req.auth.userId))?.my_role === 'member') fail(403, 'OWNER_ONLY', 'Only the account owner can change the company');
  const values = [req.auth.userId, input.name, input.legal_name, input.website || null, input.gstin || null, input.contact_email, input.contact_phone || null];
  const saved = await one(
    `INSERT INTO ctmarket.brands (owner_user_id, name, legal_name, website, gstin, contact_email, contact_phone) VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (owner_user_id) DO UPDATE SET name=$2, legal_name=$3, website=$4, gstin=$5, contact_email=$6, contact_phone=$7,
       -- Saving after a refusal is applying again.
       status = CASE WHEN ctmarket.brands.status='rejected' OR ctmarket.brands.legal_name IS DISTINCT FROM $3 OR ctmarket.brands.gstin IS DISTINCT FROM $5 THEN 'pending' ELSE ctmarket.brands.status END
     RETURNING *, (xmax = 0) AS created`, values);
  const { created, ...brand } = saved;
  if (created && input.ref) await affiliates.attribute({ q, one }, brand, input.ref);
  res.json({ brand });
});

const campaignFields = {
  title: text(120, 5), objective: text(300, 5), brief: text(5000, 20), asset_url: webUrl.optional(), landing_url: webUrl.optional(),
  allowed_edits: text(2000, 0).default(''), disclosure_tag: z.enum(['#Ad', '#Sponsored', 'Paid partnership']).default('#Ad'),
  prohibited_claims: text(2000, 0).default(''), platforms: z.array(z.enum(PLATFORMS)).min(1),
  country: z.string().trim().length(2).default('IN'), language: text(40, 0).default(''),
  starts_at: z.coerce.date(), ends_at: z.coerce.date(),
  requested_budget_paise: z.number().int().min(100_000).max(100_000_000_000),
};
const COLUMNS = Object.keys(campaignFields);

const slugify = (title) => `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'campaign'}-${crypto.randomBytes(3).toString('hex')}`;
const checkDates = (c) => { if (c.ends_at <= c.starts_at || c.ends_at <= new Date()) fail(400, 'DATES', 'The end date must be in the future and after the start'); };

const owned = async (req, db = { one }) => {
  const brand = await requireBrand(req);
  return found(await db.one('SELECT * FROM ctmarket.campaigns WHERE id=$1 AND brand_id=$2', [id(req.params.id), brand.id]), 'Campaign');
};

r.get('/campaigns', async (req, res) => {
  const brand = await requireBrand(req);
  res.json(await q(`${REPORT} WHERE c.brand_id=$1 GROUP BY c.id ORDER BY c.id DESC`, [brand.id]));
});

const REPORT = `
  SELECT c.id, c.slug, c.title, c.status, c.status_note, c.platforms, c.starts_at, c.ends_at, c.requested_budget_paise,
         c.creator_pool_paise, c.service_fee_paise, c.operations_paise, c.activation_minimum_paise, c.funded_paise, c.accrued_paise,
         c.rate_paise_per_million, c.brand_approved_at, c.public_listed,
         coalesce(sum(v.views),0)::bigint AS views, count(v.post_id)::int AS videos, count(DISTINCT v.creator_id)::int AS creators
  FROM ctmarket.campaigns c
  LEFT JOIN (
    SELECT DISTINCT ON (s.post_id) s.post_id, s.views, p.campaign_id, p.creator_id
    FROM ctmarket.snapshots s JOIN ctmarket.posts p ON p.id=s.post_id WHERE s.status='verified' AND p.status='approved'
    ORDER BY s.post_id, s.taken_at DESC
  ) v ON v.campaign_id=c.id`;

r.post('/campaigns', limit(60, 20), async (req, res) => {
  const brand = await requireBrand(req);
  const input = body(campaignFields, req);
  checkDates(input);
  const names = ['brand_id', 'slug', ...COLUMNS];
  const values = [brand.id, slugify(input.title), ...COLUMNS.map((c) => input[c] ?? null)];
  res.status(201).json(await one(
    `INSERT INTO ctmarket.campaigns (${names.join(',')}) VALUES (${names.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id, status`, values));
});

r.get('/campaigns/:id', async (req, res) => {
  const campaign = await owned(req);
  const [report, content] = await Promise.all([
    one(`${REPORT} WHERE c.id=$1 GROUP BY c.id`, [campaign.id]),
    q(`SELECT p.url, p.platform, p.status, p.published_at, k.handle,
              (SELECT views FROM ctmarket.snapshots s WHERE s.post_id=p.id AND s.status='verified' ORDER BY taken_at DESC LIMIT 1) AS views
       FROM ctmarket.posts p JOIN ctmarket.creators k ON k.user_id=p.creator_id WHERE p.campaign_id=$1 ORDER BY p.id DESC`, [campaign.id]),
  ]);
  const fields = Object.fromEntries(COLUMNS.map((c) => [c, campaign[c]]));
  res.json({ ...report, ...fields, content });
});

// Until it is sent for review a campaign is the brand's own draft, to change or throw away.
const draftOf = async (req, t) => {
  const brand = await requireBrand(req);
  const campaign = found(await t.one('SELECT * FROM ctmarket.campaigns WHERE id=$1 AND brand_id=$2 FOR UPDATE', [id(req.params.id), brand.id]), 'Campaign');
  if (campaign.status !== 'draft') fail(409, 'STATE', 'Only a draft can be changed or deleted');
  return campaign;
};

r.put('/campaigns/:id', limit(60, 60), async (req, res) => {
  const input = body(campaignFields, req);
  checkDates(input);
  await tx(async (t) => {
    const campaign = await draftOf(req, t);
    await t.q(`UPDATE ctmarket.campaigns SET ${COLUMNS.map((c, i) => `${c}=$${i + 2}`).join(', ')} WHERE id=$1`, [campaign.id, ...COLUMNS.map((c) => input[c] ?? null)]);
  });
  res.json({ saved: true });
});

r.delete('/campaigns/:id', limit(60, 30), async (req, res) => {
  const files = await tx(async (t) => {
    const campaign = await draftOf(req, t);
    const busy = await t.one("SELECT 1 FROM ctmarket.versions WHERE campaign_id=$1 AND status IN ('queued','rendering')", [campaign.id]);
    if (busy) fail(409, 'BUSY', 'Videos are still being made. Try again in a few minutes.');
    const rows = [
      ...await t.q('DELETE FROM ctmarket.versions WHERE campaign_id=$1 RETURNING file', [campaign.id]),
      ...await t.q('DELETE FROM ctmarket.videos WHERE campaign_id=$1 RETURNING file', [campaign.id]),
    ];
    await t.q('DELETE FROM ctmarket.campaigns WHERE id=$1', [campaign.id]);
    await audit(t, req.auth.userId, 'campaign.draft_deleted', `campaign:${campaign.id}`, { title: campaign.title });
    return rows.map((row) => row.file).filter(Boolean);
  });
  // Only after the records are gone for good.
  for (const file of files) fs.rmSync(mediaPath(file), { force: true });
  res.json({ deleted: true });
});

r.post('/campaigns/:id/submit', async (req, res) => {
  const campaign = await owned(req);
  if (campaign.status !== 'draft') fail(409, 'STATE', `Campaign is ${campaign.status}`);
  checkDates(campaign);
  await q("UPDATE ctmarket.campaigns SET status='review' WHERE id=$1", [campaign.id]);
  res.json({ status: 'review' });
});

r.post('/campaigns/:id/approve-price', async (req, res) => {
  const input = body({ accept_terms: z.literal(true), allow_public_case_study: z.boolean().default(false) }, req);
  await requireOwner(req);
  await tx(async (t) => {
    const campaign = await owned(req, t);
    if (campaign.status !== 'priced') fail(409, 'STATE', `Campaign is ${campaign.status}`);
    await t.q('UPDATE ctmarket.campaigns SET brand_approved_at=now(), public_listed=$2 WHERE id=$1', [campaign.id, input.allow_public_case_study]);
    await audit(t, req.auth.userId, 'campaign.price_approved', `campaign:${campaign.id}`, {
      pool_paise: campaign.creator_pool_paise, fee_paise: campaign.service_fee_paise, operations_paise: campaign.operations_paise, terms: config.termsVersion,
    });
  });
  res.json({ approved: true });
});

// ---- Team: the owner adds people who work on campaigns. They cannot touch money or the company. ----
const TEAM_LIMIT = 10;
const INVITE_DAYS = 7;
const hashOf = (token) => crypto.createHash('sha256').update(token).digest('hex');

r.get('/team', async (req, res) => {
  const brand = await requireBrand(req);
  res.json(await q(
    `SELECT id, email, status, joined_at, (status='invited' AND expires_at < now()) AS expired
     FROM ctmarket.brand_members WHERE brand_id=$1 ORDER BY id`, [brand.id]));
});

r.post('/team', limit(60, 20), async (req, res) => {
  const brand = await requireOwner(req);
  const { email } = body({ email: z.string().trim().toLowerCase().email().max(200) }, req);
  const token = crypto.randomBytes(24).toString('base64url');
  const link = `${config.siteUrl}/brand?invite=${token}`;
  await tx(async (t) => {
    await t.q('SELECT 1 FROM ctmarket.brands WHERE id=$1 FOR UPDATE', [brand.id]);
    const existing = await t.one('SELECT id, status FROM ctmarket.brand_members WHERE brand_id=$1 AND lower(email)=$2', [brand.id, email]);
    if (existing?.status === 'active') fail(409, 'MEMBER', 'That person is already in your team');
    const { n } = await t.one('SELECT count(*)::int AS n FROM ctmarket.brand_members WHERE brand_id=$1', [brand.id]);
    if (!existing && n >= TEAM_LIMIT) fail(409, 'TEAM_FULL', `A team can have up to ${TEAM_LIMIT} people`);
    await t.q(
      `INSERT INTO ctmarket.brand_members (brand_id, email, token_hash, invited_by, expires_at) VALUES ($1,$2,$3,$4, now() + make_interval(days => $5))
       ON CONFLICT (brand_id, lower(email)) DO UPDATE SET token_hash=$3, invited_by=$4, expires_at=now() + make_interval(days => $5)`,
      [brand.id, email, hashOf(token), req.auth.userId, INVITE_DAYS]);
    await audit(t, req.auth.userId, 'team.invited', `brand:${brand.id}`, { email });
  });
  // The link is shown to the owner as well, so an invite works even while email is off.
  let emailed = false;
  if (config.email.on) {
    emailed = await mail.send({ to: email, subject: `Join ${brand.name} on Control The Market`, key: `ctm-invite-${hashOf(token).slice(0, 32)}`,
      text: `You were invited to work on ${brand.name}'s campaigns. Open this link within ${INVITE_DAYS} days and sign in with this email address:\n\n${link}` })
      .then(() => true, (err) => { console.error(`invite email failed: ${err.message}`); return false; });
  }
  res.status(201).json({ link, emailed });
});

r.post('/join', limit(60, 20), async (req, res) => {
  const { token } = body({ token: text(100, 20) }, req);
  if (config.requireVerifiedEmail && req.auth.emailVerified !== true) fail(403, 'VERIFY_EMAIL', 'Verify your email address first');
  if (await brandFor(req.auth.userId)) fail(409, 'HAS_BRAND', 'This account already belongs to a company');
  const address = (await loginProfile(req))?.email?.toLowerCase();
  if (!address) fail(503, 'TRY_AGAIN', 'We could not check your email address. Try again in a moment.');
  const brandName = await tx(async (t) => {
    const invite = await t.one(
      "SELECT m.*, b.name, b.owner_user_id FROM ctmarket.brand_members m JOIN ctmarket.brands b ON b.id=m.brand_id WHERE m.token_hash=$1 AND m.status='invited' AND m.expires_at > now() FOR UPDATE OF m",
      [hashOf(token)]);
    if (!invite) fail(404, 'INVITE', 'This invitation is no longer valid. Ask for a new one.');
    // A forwarded link is useless to anyone signed in with a different address.
    if (address !== invite.email.toLowerCase()) fail(403, 'OTHER_EMAIL', 'Sign in with the email address the invitation was sent to');
    await t.q("UPDATE ctmarket.brand_members SET user_id=$2, status='active', token_hash=NULL, joined_at=now() WHERE id=$1", [invite.id, req.auth.userId]);
    await notify(t, invite.owner_user_id, 'Someone joined your team', `${invite.email} can now work on your campaigns.`);
    await audit(t, req.auth.userId, 'team.joined', `brand:${invite.brand_id}`);
    return invite.name;
  });
  res.json({ joined: brandName });
});

r.delete('/team/:id', async (req, res) => {
  const brand = await requireOwner(req);
  found(await one('DELETE FROM ctmarket.brand_members WHERE id=$1 AND brand_id=$2 RETURNING id', [id(req.params.id), brand.id]), 'Team member');
  await audit({ q }, req.auth.userId, 'team.removed', `brand:${brand.id}`);
  res.json({ removed: true });
});

// ---- Tax invoices for money received ----
r.get('/invoices', async (req, res) => {
  const brand = await requireOwner(req);
  res.json(await q('SELECT * FROM ctmarket.invoices WHERE brand_id=$1 ORDER BY id DESC LIMIT 500', [brand.id]));
});

module.exports = r;
