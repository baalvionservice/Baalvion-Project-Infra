'use strict';
// Creator referrals. A creator shares a link. A creator who joins through it and is later paid for the first time
// earns the inviter a flat bonus. The bonus is held for a few days, then paid with the inviter's other earnings.
// It is off until the owner sets CTM_REFERRAL_BONUS_RUPEES, and the amount is fixed when the friend joins.
const crypto = require('crypto');
const config = require('../config');
const { one, q, tx, fail, found, audit, notify } = require('../lib/core');

const slug = (handle) => handle.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 8) || 'creator';
const rupees = (paise) => `Rs ${(Number(paise) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// A bonus that can be paid: held, released, and not yet in a payout. Alias b, referrer in $1.
const RELEASED = "b.status='held' AND b.payout_id IS NULL AND b.releases_at <= now()";
const PAYABLE = `b.referrer_id=$1 AND ${RELEASED}`;

/** The creator's own code. Made the first time it is asked for, then kept. */
async function codeFor(userId) {
  const c = found(await one('SELECT handle, referral_code FROM ctmarket.creators WHERE user_id=$1', [userId]), 'Creator');
  if (c.referral_code) return c.referral_code;
  for (let i = 0; i < 6; i += 1) {
    const candidate = `${slug(c.handle)}${crypto.randomBytes(2).toString('hex')}`;
    try {
      const row = await one('UPDATE ctmarket.creators SET referral_code=$2 WHERE user_id=$1 AND referral_code IS NULL RETURNING referral_code', [userId, candidate]);
      if (row) return row.referral_code;
      return (await one('SELECT referral_code FROM ctmarket.creators WHERE user_id=$1', [userId])).referral_code;
    } catch (err) {
      if (err.code !== '23505') throw err; // that code was taken: try another
    }
  }
  return fail(500, 'CODE', 'Could not make a link code');
}

/** A visitor opened a link. Counts it, and tells the website whether the code is real and the program is open. */
async function visit(code) {
  if (!(config.referralBonusPaise > 0)) return false;
  return Boolean(await one("UPDATE ctmarket.creators SET referral_visits=referral_visits+1 WHERE referral_code=$1 AND status='active' RETURNING user_id", [String(code).toLowerCase()]));
}

/** A creator profile was created through a link. Not the same person, and not counted if the program is off. */
async function attribute(db, creator, code) {
  if (!code || !(config.referralBonusPaise > 0)) return false;
  const inviter = await db.one("SELECT * FROM ctmarket.creators WHERE referral_code=$1 AND status='active'", [String(code).toLowerCase()]);
  if (!inviter || inviter.user_id === creator.user_id) return false;
  if (inviter.email.toLowerCase() === creator.email.toLowerCase() || (inviter.phone && inviter.phone === creator.phone)) return false;
  const done = await db.one(
    'UPDATE ctmarket.creators SET referred_by=$2, referred_at=now(), referral_bonus_paise=$3 WHERE user_id=$1 AND referred_by IS NULL RETURNING user_id',
    [creator.user_id, inviter.user_id, config.referralBonusPaise]);
  if (done) await audit(db, 'system', 'creator_referral.joined', `creator:${creator.user_id}`, { inviter: inviter.user_id });
  return Boolean(done);
}

/** Called when a payout is marked paid. Only the invited creator's first paid payout earns the bonus. */
async function firstPaid(db, payout) {
  const c = await db.one('SELECT user_id, referred_by, referral_bonus_paise FROM ctmarket.creators WHERE user_id=$1', [payout.creator_id]);
  if (!c?.referred_by || c.referral_bonus_paise <= 0) return null;
  if (await db.one("SELECT 1 FROM ctmarket.payouts WHERE creator_id=$1 AND status='paid' AND id<>$2", [c.user_id, payout.id])) return null;
  const inviter = await db.one('SELECT user_id, status FROM ctmarket.creators WHERE user_id=$1', [c.referred_by]);
  if (!inviter || inviter.status !== 'active') return null;
  const count = await db.one("SELECT count(*)::int AS n FROM ctmarket.creator_referral_bonuses WHERE referrer_id=$1 AND status<>'void'", [inviter.user_id]);
  if (count.n >= config.referralMaxPerCreator) {
    await audit(db, 'system', 'creator_referral.skipped', `creator:${c.user_id}`, { reason: 'inviter reached the limit' });
    return null;
  }
  const row = await db.one(
    `INSERT INTO ctmarket.creator_referral_bonuses (referrer_id, referred_id, amount_paise, releases_at)
     VALUES ($1,$2,$3, now() + make_interval(days => $4)) ON CONFLICT DO NOTHING RETURNING *`,
    [inviter.user_id, c.user_id, c.referral_bonus_paise, config.referralHoldDays]);
  if (row) {
    await audit(db, 'system', 'creator_referral.bonus', `creator:${inviter.user_id}`, { referred: c.user_id, amount_paise: row.amount_paise });
    await notify(db, inviter.user_id, 'You earned a referral bonus', `A creator you invited was paid for the first time. ${rupees(row.amount_paise)} is held for ${config.referralHoldDays} days, then it is added to your payable balance.`);
  }
  return row;
}

/** What the inviter sees. Friends are never named. */
async function dashboard(userId) {
  const code = await codeFor(userId);
  const [totals, invited] = await Promise.all([
    one(`SELECT coalesce(sum(b.amount_paise) FILTER (WHERE b.status='held' AND b.payout_id IS NULL AND b.releases_at > now()),0)::bigint AS holding_paise,
                coalesce(sum(b.amount_paise) FILTER (WHERE ${RELEASED}),0)::bigint AS payable_paise,
                coalesce(sum(b.amount_paise) FILTER (WHERE b.status='held' AND y.status IN ('prepared','approved','sending')),0)::bigint AS processing_paise,
                coalesce(sum(b.amount_paise) FILTER (WHERE y.status='paid'),0)::bigint AS paid_paise
         FROM ctmarket.creator_referral_bonuses b LEFT JOIN ctmarket.payouts y ON y.id=b.payout_id WHERE b.referrer_id=$1`, [userId]),
    q(`SELECT k.referred_at AS joined_at, b.amount_paise, b.status AS bonus_status, b.releases_at
       FROM ctmarket.creators k LEFT JOIN ctmarket.creator_referral_bonuses b ON b.referred_id=k.user_id
       WHERE k.referred_by=$1 ORDER BY k.referred_at DESC LIMIT 200`, [userId]),
  ]);
  const visits = (await one('SELECT referral_visits FROM ctmarket.creators WHERE user_id=$1', [userId])).referral_visits;
  return {
    open: config.referralBonusPaise > 0, bonus_paise: config.referralBonusPaise, hold_days: config.referralHoldDays, max: config.referralMaxPerCreator,
    code, link: `${config.siteUrl}/r/${code}`, visits, ...totals, invited,
  };
}

/** For a refund-like finding or fraud. Only a bonus not yet in a payout can be cancelled. */
async function voidBonus(actor, bonusId, reason) {
  return tx(async (db) => {
    const b = found(await db.one('SELECT * FROM ctmarket.creator_referral_bonuses WHERE id=$1 FOR UPDATE', [bonusId]), 'Bonus');
    if (b.status === 'void') fail(409, 'STATE', 'This bonus was already cancelled');
    if (b.payout_id) fail(409, 'STATE', 'This bonus is already in a payout');
    await db.q("UPDATE ctmarket.creator_referral_bonuses SET status='void', void_reason=$2, voided_by=$3 WHERE id=$1", [b.id, reason, actor]);
    await audit(db, actor, 'creator_referral.void', `creator_referral_bonus:${b.id}`, { reason });
    return { status: 'void' };
  });
}

module.exports = { codeFor, visit, attribute, firstPaid, dashboard, voidBonus, PAYABLE, RELEASED };
