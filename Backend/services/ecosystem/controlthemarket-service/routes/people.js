'use strict';
// Staff pages about people: one creator, one company, the staff list, personal data and downloads.
// Mounted inside the admin router, so every request here is already from signed-in staff.
const crypto = require('crypto');
const { q, one, tx, fail, found, db, audit } = require('../lib/core');
const { router, staff, body, id, text, z } = require('../lib/http');
const social = require('../services/social');

const r = router();
const seesMoney = (req) => ['admin', 'finance'].includes(req.staffRole);

/* ---------- One creator ---------- */

r.get('/creators/:userId', async (req, res) => {
  const userId = req.params.userId;
  const creator = found(await one(
    `SELECT user_id, handle, display_name, email, phone, country, language, categories, status, kyc_status, payout_hint, created_at
     FROM ctmarket.creators WHERE user_id=$1`, [userId]), 'Creator');
  const [accounts, connected, campaigns, posts, disputes] = await Promise.all([
    q('SELECT id, platform, url, check_code, status FROM ctmarket.social_accounts WHERE creator_id=$1 ORDER BY id DESC', [userId]),
    q('SELECT platform, title FROM ctmarket.connections WHERE creator_id=$1 ORDER BY platform', [userId]),
    q(`SELECT p.id, p.status, c.id AS campaign_id, c.title, b.name AS brand FROM ctmarket.participations p
       JOIN ctmarket.campaigns c ON c.id=p.campaign_id JOIN ctmarket.brands b ON b.id=c.brand_id WHERE p.creator_id=$1 ORDER BY p.id DESC`, [userId]),
    q(`SELECT p.id, p.url, p.platform, p.status, p.published_at, c.title AS campaign,
         (SELECT s.views FROM ctmarket.snapshots s WHERE s.post_id=p.id AND s.status='verified' ORDER BY s.taken_at DESC LIMIT 1) AS verified_views,
         (SELECT coalesce(sum(e.amount_paise),0)::bigint FROM ctmarket.reward_entries e WHERE e.post_id=p.id) AS earned_paise
       FROM ctmarket.posts p JOIN ctmarket.campaigns c ON c.id=p.campaign_id WHERE p.creator_id=$1 ORDER BY p.id DESC`, [userId]),
    q('SELECT id, message, status, resolution, created_at FROM ctmarket.disputes WHERE creator_id=$1 ORDER BY id DESC', [userId]),
  ]);
  let money = null;
  if (seesMoney(req)) {
    const sums = await one(
      `SELECT coalesce(sum(e.amount_paise) FILTER (WHERE y.status IS DISTINCT FROM 'paid'),0)::bigint AS unpaid_paise,
              coalesce(sum(e.amount_paise) FILTER (WHERE y.status='paid'),0)::bigint AS paid_paise
       FROM ctmarket.reward_entries e LEFT JOIN ctmarket.payouts y ON y.id=e.payout_id WHERE e.creator_id=$1`, [userId]);
    const payouts = await q('SELECT id, amount_paise, tds_paise, status, reference, created_at FROM ctmarket.payouts WHERE creator_id=$1 ORDER BY id DESC', [userId]);
    money = { ...sums, payouts };
  }
  res.json({ creator, accounts, connected, campaigns, posts, disputes, money });
});

/* ---------- One company ---------- */

r.get('/brands/:id', async (req, res) => {
  const brandId = id(req.params.id);
  const brand = found(await one('SELECT * FROM ctmarket.brands WHERE id=$1', [brandId]), 'Company');
  const [members, campaigns, credits, history] = await Promise.all([
    q('SELECT id, email, status, created_at FROM ctmarket.brand_members WHERE brand_id=$1 ORDER BY id', [brandId]),
    q(`SELECT id, title, status, brand_approved_at, starts_at, ends_at, funded_paise, accrued_paise, creator_pool_paise
       FROM ctmarket.campaigns WHERE brand_id=$1 ORDER BY id DESC`, [brandId]),
    one('SELECT coalesce(sum(credits),0)::int AS balance FROM ctmarket.credit_entries WHERE brand_id=$1', [brandId]),
    q('SELECT id, credits, reason, created_at FROM ctmarket.credit_entries WHERE brand_id=$1 ORDER BY id DESC LIMIT 20', [brandId]),
  ]);
  const money = seesMoney(req) ? await q(
    `SELECT f.id, f.kind, f.amount_paise, f.reference, f.status, f.created_at, c.title AS campaign FROM ctmarket.funding_entries f
     JOIN ctmarket.campaigns c ON c.id=f.campaign_id WHERE c.brand_id=$1 ORDER BY f.id DESC`, [brandId]) : null;
  res.json({ brand, members, campaigns, credits: { balance: credits.balance, history }, money });
});

/* ---------- A person asks for their data to be deleted ---------- */

// Money, tax and dispute records stay, as the privacy policy says. Everything that names or
// contacts the person goes. The account on the central login is not part of this.
r.delete('/creators/:userId/personal-data', staff('admin'), async (req, res) => {
  const userId = req.params.userId;
  const { handle } = body({ handle: text(100) }, req);
  const creator = found(await one('SELECT handle, email FROM ctmarket.creators WHERE user_id=$1', [userId]), 'Creator');
  if (handle !== creator.handle) fail(400, 'CONFIRM', 'Type the creator’s handle exactly to confirm');
  const open = await one(
    `SELECT
       (SELECT coalesce(sum(e.amount_paise),0)::bigint FROM ctmarket.reward_entries e LEFT JOIN ctmarket.payouts y ON y.id=e.payout_id
          WHERE e.creator_id=$1 AND y.status IS DISTINCT FROM 'paid') AS unpaid,
       (SELECT count(*)::int FROM ctmarket.payouts WHERE creator_id=$1 AND status IN ('prepared','approved','sending')) AS payouts,
       (SELECT count(*)::int FROM ctmarket.posts p JOIN ctmarket.campaigns c ON c.id=p.campaign_id
          WHERE p.creator_id=$1 AND p.status<>'rejected' AND c.status NOT IN ('settled','cancelled','rejected')) AS posts,
       (SELECT count(*)::int FROM ctmarket.disputes WHERE creator_id=$1 AND status='open') AS disputes`, [userId]);
  if (open.unpaid !== 0 || open.payouts) fail(409, 'MONEY_OPEN', 'This creator is still owed money or has a payout in progress. Finish that first.');
  if (open.posts) fail(409, 'CAMPAIGN_OPEN', 'This creator has posts in a campaign that is not settled yet.');
  if (open.disputes) fail(409, 'DISPUTE_OPEN', 'Answer this creator’s open dispute first.');

  // Withdraw the permission at each platform first. A platform that does not answer must not stop the deletion.
  for (const link of await q('SELECT platform FROM ctmarket.connections WHERE creator_id=$1', [userId])) {
    await social.disconnect(userId, link.platform).catch((err) => console.error(JSON.stringify({ level: 'error', message: `disconnect during deletion failed: ${err.message}` })));
  }
  await tx(async (t) => {
    await t.q(
      `UPDATE ctmarket.creators SET display_name='Deleted creator', handle=$2, email='deleted@deleted.invalid', phone=NULL,
         categories='{}', payout_encrypted=NULL, payout_hint=NULL, kyc_status='none', status='suspended' WHERE user_id=$1`,
      [userId, `deleted_${crypto.randomBytes(5).toString('hex')}`]);
    await t.q("UPDATE ctmarket.social_accounts SET url='https://deleted.invalid/' || id, check_code='deleted', status='rejected' WHERE creator_id=$1", [userId]);
    await t.q('DELETE FROM ctmarket.connections WHERE creator_id=$1', [userId]);
    await t.q('DELETE FROM ctmarket.oauth_states WHERE user_id=$1', [userId]);
    await t.q('UPDATE ctmarket.participations SET auto_post_at=NULL WHERE creator_id=$1', [userId]);
    await t.q("DELETE FROM ctmarket.publish_jobs WHERE creator_id=$1 AND status='queued'", [userId]);
    await t.q('DELETE FROM ctmarket.notifications WHERE user_id=$1', [userId]);
    await t.q("UPDATE ctmarket.disputes SET message='(removed)' WHERE creator_id=$1", [userId]);
    await t.q('DELETE FROM ctmarket.enquiries WHERE lower(email)=lower($1)', [creator.email]);
    await audit(t, req.auth.userId, 'creator.data_deleted', `creator:${userId}`);
  });
  res.json({ deleted: true });
});

r.delete('/enquiries/:id', staff('admin'), async (req, res) => {
  found(await one('DELETE FROM ctmarket.enquiries WHERE id=$1 RETURNING id', [id(req.params.id)]), 'Enquiry');
  await audit(db, req.auth.userId, 'enquiry.deleted', `enquiry:${req.params.id}`);
  res.json({ deleted: true });
});

/* ---------- Staff ---------- */

const ROLES = ['admin', 'campaign_manager', 'moderator', 'finance'];

r.get('/staff-invites', staff('admin'), async (req, res) => {
  res.json(await q('SELECT email, name, role, expires_at FROM ctmarket.staff_invites WHERE expires_at>now() ORDER BY created_at DESC'));
});

r.post('/staff-invites', staff('admin'), async (req, res) => {
  const input = body({ email: z.string().trim().toLowerCase().email().max(200), name: text(100), role: z.enum(ROLES) }, req);
  await q(
    `INSERT INTO ctmarket.staff_invites (email, name, role, invited_by, expires_at) VALUES ($1,$2,$3,$4, now() + interval '7 days')
     ON CONFLICT (email) DO UPDATE SET name=$2, role=$3, invited_by=$4, expires_at=now() + interval '7 days'`,
    [input.email, input.name, input.role, req.auth.userId]);
  await audit(db, req.auth.userId, 'staff.invited', `email:${input.email}`, { role: input.role });
  res.status(201).json(input);
});

r.delete('/staff-invites/:email', staff('admin'), async (req, res) => {
  const email = req.params.email.toLowerCase();
  found(await one('DELETE FROM ctmarket.staff_invites WHERE email=$1 RETURNING email', [email]), 'Invitation');
  await audit(db, req.auth.userId, 'staff.invite_cancelled', `email:${email}`);
  res.json({ cancelled: true });
});

r.delete('/staff/:userId', staff('admin'), async (req, res) => {
  if (req.params.userId === req.auth.userId) fail(409, 'SELF', 'You cannot remove your own access');
  found(await one('DELETE FROM ctmarket.staff WHERE user_id=$1 RETURNING user_id', [req.params.userId]), 'Staff member');
  await audit(db, req.auth.userId, 'staff.removed', `user:${req.params.userId}`);
  res.json({ removed: true });
});

/* ---------- Downloads ---------- */

// Every row, unlike the on-screen lists. Payout account details are never included.
const EXPORTS = {
  creators: { sql: 'SELECT handle, display_name, email, phone, country, language, status, kyc_status, created_at FROM ctmarket.creators ORDER BY created_at DESC' },
  companies: { sql: 'SELECT name, legal_name, contact_email, contact_phone, website, gstin, status, created_at FROM ctmarket.brands ORDER BY id DESC' },
  payouts: {
    money: true,
    sql: `SELECT y.id, k.handle, y.amount_paise, y.tds_paise, y.status, y.reference, y.created_at, y.paid_at FROM ctmarket.payouts y
          JOIN ctmarket.creators k ON k.user_id=y.creator_id ORDER BY y.id DESC`,
  },
  payments: {
    money: true,
    sql: `SELECT f.id, b.name AS company, c.title AS campaign, f.kind, f.amount_paise, f.method, f.reference, f.status, f.created_at
          FROM ctmarket.funding_entries f JOIN ctmarket.campaigns c ON c.id=f.campaign_id JOIN ctmarket.brands b ON b.id=c.brand_id ORDER BY f.id DESC`,
  },
};

r.get('/export/:name', async (req, res) => {
  const wanted = Object.hasOwn(EXPORTS, req.params.name) ? EXPORTS[req.params.name] : fail(404, 'NOT_FOUND', 'No such download');
  if (wanted.money && !seesMoney(req)) fail(403, 'ROLE', 'Your role cannot see this');
  const rows = await q(wanted.sql);
  await audit(db, req.auth.userId, 'export.downloaded', `list:${req.params.name}`, { rows: rows.length });
  res.set('Cache-Control', 'no-store').json(rows);
});

module.exports = r;
