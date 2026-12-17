'use strict';
// Affiliate program. A person applies, staff approve, and they get a link. A company that signs up through
// the link and pays for its first monthly plan earns the affiliate a share of that first payment. The share
// is held for a few days (in case of a refund) and then paid out by two staff members, like creator payouts.
const crypto = require('crypto');
const config = require('../config');
const { one, q, tx, fail, found, audit, notify, encrypt } = require('../lib/core');

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 10) || 'partner';
const newCode = () => crypto.randomBytes(2).toString('hex');

const rupees = (paise) => `Rs ${(Number(paise) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const view = (a) => a && ({
  id: a.id, name: a.name, email: a.email, channel: a.channel, website: a.website, status: a.status, status_note: a.status_note,
  code: a.code, visits: a.visits, payout_hint: a.payout_hint, created_at: a.created_at,
  link: a.code ? `${config.siteUrl}/a/${a.code}` : null,
});

const mine = async (userId) => one('SELECT * FROM ctmarket.affiliates WHERE user_id=$1', [userId]);

async function apply(userId, input) {
  const existing = await mine(userId);
  if (existing && existing.status !== 'rejected') fail(409, 'ALREADY', 'You have already applied');
  const values = [userId, input.name, input.email, input.channel, input.website || null, config.termsVersion];
  const row = existing
    ? await one("UPDATE ctmarket.affiliates SET name=$2, email=$3, channel=$4, website=$5, terms_version=$6, status='pending', status_note=NULL, decided_by=NULL, decided_at=NULL WHERE user_id=$1 RETURNING *", values)
    : await one('INSERT INTO ctmarket.affiliates (user_id, name, email, channel, website, terms_version) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *', values);
  await audit({ q }, userId, 'affiliate.applied', `affiliate:${row.id}`);
  return view(row);
}

async function decide(actor, affiliateId, { status, note }) {
  return tx(async (db) => {
    const a = found(await db.one('SELECT * FROM ctmarket.affiliates WHERE id=$1 FOR UPDATE', [affiliateId]), 'Affiliate');
    if (status === 'approved' && !a.code) {
      // The code is the person's name plus four random letters, so links cannot be guessed one by one.
      let code;
      for (let i = 0; i < 5 && !code; i += 1) {
        const candidate = `${slug(a.name)}${newCode()}`;
        if (!(await db.one('SELECT 1 FROM ctmarket.affiliates WHERE code=$1', [candidate]))) code = candidate;
      }
      if (!code) fail(500, 'CODE', 'Could not make a link code');
      await db.q('UPDATE ctmarket.affiliates SET code=$2 WHERE id=$1', [a.id, code]);
    }
    await db.q('UPDATE ctmarket.affiliates SET status=$2, status_note=$3, decided_by=$4, decided_at=now() WHERE id=$1', [a.id, status, note || null, actor]);
    await audit(db, actor, `affiliate.${status}`, `affiliate:${a.id}`, { note });
    const words = {
      approved: ['You are in the affiliate program', 'Open the Affiliate page to get your link.'],
      rejected: ['Your affiliate application was not accepted', note || 'You can change it and apply again.'],
      suspended: ['Your affiliate link is switched off', note || 'Contact us if you think this is a mistake.'],
    }[status];
    await notify(db, a.user_id, ...words);
    return db.one('SELECT * FROM ctmarket.affiliates WHERE id=$1', [a.id]);
  });
}

/** A visitor opened a link. Counts the visit; tells the website whether the code is real. */
async function visit(code) {
  const row = await one("UPDATE ctmarket.affiliates SET visits=visits+1 WHERE code=$1 AND status='approved' RETURNING id", [String(code).toLowerCase()]);
  return Boolean(row);
}

/** Saves the payout account. Kept encrypted, the same way creators' are. */
async function savePayout(userId, input, hint) {
  const a = found(await mine(userId), 'Affiliate');
  await one('UPDATE ctmarket.affiliates SET payout_encrypted=$2, payout_hint=$3 WHERE id=$1 RETURNING id', [a.id, encrypt(input), hint]);
  await audit({ q }, userId, 'affiliate.payout_details_saved', `affiliate:${a.id}`);
  return { payout_hint: hint };
}

/** A company was created through a link. Counted only for an approved affiliate who is not the company itself. */
async function attribute(db, brand, code) {
  if (!code) return false;
  const a = await db.one("SELECT * FROM ctmarket.affiliates WHERE code=$1 AND status='approved'", [String(code).toLowerCase()]);
  if (!a || a.user_id === brand.owner_user_id || a.email.toLowerCase() === String(brand.contact_email || '').toLowerCase()) return false;
  const done = await db.one('UPDATE ctmarket.brands SET referred_by=$2, referred_at=now() WHERE id=$1 AND referred_by IS NULL RETURNING id', [brand.id, a.id]);
  if (done) await audit(db, 'system', 'affiliate.referral', `brand:${brand.id}`, { affiliate: a.id });
  return Boolean(done);
}

/** The company's first monthly payment. Later payments, packs, campaigns and offers earn nothing. */
async function firstPayment(db, brandId, paymentId, basePaise) {
  const brand = await db.one('SELECT * FROM ctmarket.brands WHERE id=$1', [brandId]);
  if (!brand?.referred_by) return null;
  const a = await db.one('SELECT * FROM ctmarket.affiliates WHERE id=$1', [brand.referred_by]);
  if (!a || a.status !== 'approved') return null;
  // Checked again: a person cannot earn from their own company, even if it was linked some other way.
  if (a.user_id === brand.owner_user_id || a.email.toLowerCase() === String(brand.contact_email || '').toLowerCase()) return null;
  // Commissions are in rupees. Without the rupee value of the payment, none is made up.
  if (!basePaise) {
    await audit(db, 'system', 'affiliate.skipped', `brand:${brandId}`, { reason: 'no rupee value for the payment', payment: paymentId });
    return null;
  }
  const amount = Math.floor((basePaise * config.affiliateBps) / 10_000);
  if (amount <= 0) return null;
  const row = await db.one(
    `INSERT INTO ctmarket.affiliate_commissions (affiliate_id, brand_id, source, base_paise, percent_bps, amount_paise, releases_at)
     VALUES ($1,$2,$3,$4,$5,$6, now() + make_interval(days => $7)) ON CONFLICT DO NOTHING RETURNING *`,
    [a.id, brandId, `subscription-payment:${paymentId}`, basePaise, config.affiliateBps, amount, config.affiliateHoldDays]);
  if (row) {
    await audit(db, 'system', 'affiliate.commission', `affiliate:${a.id}`, { brand: brandId, amount_paise: amount });
    await notify(db, a.user_id, 'You earned a commission', `A company you referred paid for its first month. ${rupees(amount)} is held for ${config.affiliateHoldDays} days, then it can be paid out.`);
  }
  return row;
}

const PAYABLE = "c.status='held' AND c.payout_id IS NULL AND c.releases_at <= now()";

async function dashboard(a) {
  const [totals, referrals, payouts] = await Promise.all([
    one(`SELECT
           (SELECT count(*)::int FROM ctmarket.brands WHERE referred_by=$1) AS signups,
           (SELECT count(*)::int FROM ctmarket.affiliate_commissions WHERE affiliate_id=$1 AND status='held') AS paying,
           coalesce(sum(c.amount_paise) FILTER (WHERE c.status='held' AND c.payout_id IS NULL AND c.releases_at > now()),0)::bigint AS holding_paise,
           coalesce(sum(c.amount_paise) FILTER (WHERE ${PAYABLE}),0)::bigint AS payable_paise,
           coalesce(sum(c.amount_paise) FILTER (WHERE c.status='held' AND y.status IN ('prepared','approved')),0)::bigint AS in_payout_paise,
           coalesce(sum(c.amount_paise) FILTER (WHERE y.status='paid'),0)::bigint AS paid_paise
         FROM ctmarket.affiliate_commissions c LEFT JOIN ctmarket.affiliate_payouts y ON y.id=c.payout_id WHERE c.affiliate_id=$1`, [a.id]),
    // Companies are not named: a referral shows when it happened and what it earned.
    q(`SELECT b.id, b.referred_at AS signed_up_at, c.amount_paise, c.status AS commission_status, c.releases_at, c.payout_id, y.status AS payout_status
       FROM ctmarket.brands b LEFT JOIN ctmarket.affiliate_commissions c ON c.brand_id=b.id
       LEFT JOIN ctmarket.affiliate_payouts y ON y.id=c.payout_id WHERE b.referred_by=$1 ORDER BY b.referred_at DESC LIMIT 200`, [a.id]),
    q('SELECT id, amount_paise, status, reference, created_at, paid_at FROM ctmarket.affiliate_payouts WHERE affiliate_id=$1 ORDER BY id DESC', [a.id]),
  ]);
  return { ...view(a), ...totals, referrals, payouts };
}

async function preparePayout(actor, affiliateId) {
  return tx(async (db) => {
    const a = found(await db.one('SELECT * FROM ctmarket.affiliates WHERE id=$1 FOR UPDATE', [affiliateId]), 'Affiliate');
    if (a.status !== 'approved') fail(409, 'STATE', 'This affiliate is not active');
    if (!a.payout_encrypted) fail(409, 'DETAILS', 'This affiliate has not added payout details yet');
    const rows = await db.q(`SELECT c.id, c.amount_paise FROM ctmarket.affiliate_commissions c WHERE c.affiliate_id=$1 AND ${PAYABLE} FOR UPDATE`, [a.id]);
    const amount = rows.reduce((sum, r) => sum + Number(r.amount_paise), 0);
    if (amount < config.minPayoutPaise) fail(409, 'BELOW_MINIMUM', `Payable balance ${rupees(amount)} is below the minimum ${rupees(config.minPayoutPaise)}`);
    const payout = await db.one('INSERT INTO ctmarket.affiliate_payouts (affiliate_id, amount_paise, prepared_by) VALUES ($1,$2,$3) RETURNING *', [a.id, amount, actor]);
    await db.q('UPDATE ctmarket.affiliate_commissions SET payout_id=$1 WHERE id = ANY($2)', [payout.id, rows.map((r) => r.id)]);
    await audit(db, actor, 'affiliate_payout.prepared', `affiliate_payout:${payout.id}`, { amount_paise: amount });
    return payout;
  });
}

async function movePayout(actor, payoutId, { action, reference, note }) {
  return tx(async (db) => {
    const p = found(await db.one('SELECT * FROM ctmarket.affiliate_payouts WHERE id=$1 FOR UPDATE', [payoutId]), 'Payout');
    const a = await db.one('SELECT * FROM ctmarket.affiliates WHERE id=$1', [p.affiliate_id]);
    if (action === 'approve') {
      if (p.status !== 'prepared') fail(409, 'STATE', `Payout is ${p.status}`);
      if (p.prepared_by === actor) fail(409, 'TWO_PEOPLE', 'A second person must approve this payout');
      await db.q("UPDATE ctmarket.affiliate_payouts SET status='approved', approved_by=$2 WHERE id=$1", [p.id, actor]);
    } else if (action === 'paid') {
      if (p.status !== 'approved') fail(409, 'STATE', `Payout is ${p.status}`);
      if (!reference) fail(400, 'INVALID', 'Enter the bank or UPI transaction reference');
      await db.q("UPDATE ctmarket.affiliate_payouts SET status='paid', reference=$2, paid_at=now() WHERE id=$1", [p.id, reference]);
      await notify(db, a.user_id, 'Affiliate payout sent', `${rupees(p.amount_paise)}, reference ${reference}`);
    } else {
      if (!['prepared', 'approved'].includes(p.status)) fail(409, 'STATE', `Payout is ${p.status}`);
      await db.q("UPDATE ctmarket.affiliate_payouts SET status='failed', note=$2 WHERE id=$1", [p.id, note]);
      await db.q('UPDATE ctmarket.affiliate_commissions SET payout_id=NULL WHERE payout_id=$1', [p.id]);
      await notify(db, a.user_id, 'Affiliate payout did not go through', note || 'The amount is back in your balance.');
    }
    await audit(db, actor, `affiliate_payout.${action}`, `affiliate_payout:${p.id}`, { reference, note });
    return db.one('SELECT * FROM ctmarket.affiliate_payouts WHERE id=$1', [p.id]);
  });
}

/** For a refund or a fraud finding. Only a commission not yet in a payout can be cancelled. */
async function voidCommission(actor, commissionId, reason) {
  return tx(async (db) => {
    const c = found(await db.one('SELECT * FROM ctmarket.affiliate_commissions WHERE id=$1 FOR UPDATE', [commissionId]), 'Commission');
    if (c.status === 'void') fail(409, 'STATE', 'This commission was already cancelled');
    if (c.payout_id) fail(409, 'STATE', 'This commission is already in a payout');
    await db.q("UPDATE ctmarket.affiliate_commissions SET status='void', void_reason=$2, voided_by=$3 WHERE id=$1", [c.id, reason, actor]);
    await audit(db, actor, 'affiliate_commission.void', `affiliate_commission:${c.id}`, { reason });
    return { status: 'void' };
  });
}

module.exports = { apply, decide, visit, savePayout, attribute, firstPayment, dashboard, preparePayout, movePayout, voidCommission, mine, view, PAYABLE };
