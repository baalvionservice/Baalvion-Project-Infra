'use strict';
// Creator referrals. A creator shares a link. A creator who joins through it earns the inviter a share of the
// rewards the friend is paid, for a set time (25% for 30 days, counted from the friend's first reward). A share is
// worked out only when the friend's payout is really paid, so it never has to be taken back. It is held for a few
// days, then paid with the inviter's other earnings. The percentage is fixed when the friend joins.
// CTM_REFERRAL_PERCENT=0 switches the program off.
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
  if (!(config.referralBps > 0)) return false;
  return Boolean(await one("UPDATE ctmarket.creators SET referral_visits=referral_visits+1 WHERE referral_code=$1 AND status='active' RETURNING user_id", [String(code).toLowerCase()]));
}

/** A creator profile was created through a link. Not the same person, and not counted if the program is off. */
async function attribute(db, creator, code) {
  if (!code || !(config.referralBps > 0)) return false;
  const inviter = await db.one("SELECT * FROM ctmarket.creators WHERE referral_code=$1 AND status='active'", [String(code).toLowerCase()]);
  if (!inviter || inviter.user_id === creator.user_id) return false;
  if (inviter.email.toLowerCase() === creator.email.toLowerCase() || (inviter.phone && inviter.phone === creator.phone)) return false;
  const done = await db.one(
    'UPDATE ctmarket.creators SET referred_by=$2, referred_at=now(), referral_bps=$3 WHERE user_id=$1 AND referred_by IS NULL RETURNING user_id',
    [creator.user_id, inviter.user_id, config.referralBps]);
  if (done) await audit(db, 'system', 'creator_referral.joined', `creator:${creator.user_id}`, { inviter: inviter.user_id });
  return Boolean(done);
}

/** Called when a payout is marked paid. The rewards in it that fall inside the friend's window earn the inviter a share. */
async function onPaid(db, payout) {
  const c = await db.one('SELECT user_id, referred_by, referral_bps FROM ctmarket.creators WHERE user_id=$1', [payout.creator_id]);
  if (!c?.referred_by || c.referral_bps <= 0) return null;
  const inviter = await db.one('SELECT user_id, status FROM ctmarket.creators WHERE user_id=$1', [c.referred_by]);
  if (!inviter || inviter.status !== 'active') return null;
  const first = await db.one('SELECT min(created_at) AS at FROM ctmarket.reward_entries WHERE creator_id=$1', [c.user_id]);
  if (!first?.at) return null;
  const inside = await db.one(
    'SELECT coalesce(sum(amount_paise),0)::bigint AS base FROM ctmarket.reward_entries WHERE payout_id=$1 AND created_at < $2::timestamptz + make_interval(days => $3)',
    [payout.id, first.at, config.referralWindowDays]);
  const amount = Math.floor((Number(inside.base) * c.referral_bps) / 10_000);
  if (amount <= 0) return null;
  const known = await db.one("SELECT 1 FROM ctmarket.creator_referral_bonuses WHERE referrer_id=$1 AND referred_id=$2 AND status<>'void' LIMIT 1", [inviter.user_id, c.user_id]);
  if (!known) {
    const count = await db.one("SELECT count(DISTINCT referred_id)::int AS n FROM ctmarket.creator_referral_bonuses WHERE referrer_id=$1 AND status<>'void'", [inviter.user_id]);
    if (count.n >= config.referralMaxPerCreator) {
      await audit(db, 'system', 'creator_referral.skipped', `creator:${c.user_id}`, { reason: 'inviter reached the limit' });
      return null;
    }
  }
  const row = await db.one(
    `INSERT INTO ctmarket.creator_referral_bonuses (referrer_id, referred_id, friend_payout_id, base_paise, percent_bps, amount_paise, releases_at)
     VALUES ($1,$2,$3,$4,$5,$6, now() + make_interval(days => $7)) ON CONFLICT DO NOTHING RETURNING *`,
    [inviter.user_id, c.user_id, payout.id, inside.base, c.referral_bps, amount, config.referralHoldDays]);
  if (row) {
    await audit(db, 'system', 'creator_referral.bonus', `creator:${inviter.user_id}`, { referred: c.user_id, amount_paise: row.amount_paise });
    await notify(db, inviter.user_id, 'You earned a referral share', `A creator you invited was paid. Your share is ${rupees(row.amount_paise)}, held for ${config.referralHoldDays} days, then added to your payable balance.`);
  }
  return row;
}

/** What the inviter sees. Friends are never named. */
async function dashboard(userId) {
  const code = await codeFor(userId);
  const [totals, invited, mine] = await Promise.all([
    one(`SELECT coalesce(sum(b.amount_paise) FILTER (WHERE b.status='held' AND b.payout_id IS NULL AND b.releases_at > now()),0)::bigint AS holding_paise,
                coalesce(sum(b.amount_paise) FILTER (WHERE ${RELEASED}),0)::bigint AS payable_paise,
                coalesce(sum(b.amount_paise) FILTER (WHERE b.status='held' AND y.status IN ('prepared','approved','sending')),0)::bigint AS processing_paise,
                coalesce(sum(b.amount_paise) FILTER (WHERE y.status='paid'),0)::bigint AS paid_paise
         FROM ctmarket.creator_referral_bonuses b LEFT JOIN ctmarket.payouts y ON y.id=b.payout_id WHERE b.referrer_id=$1`, [userId]),
    q(`SELECT k.referred_at AS joined_at, k.referral_bps,
              (SELECT min(e.created_at) + make_interval(days => $2) FROM ctmarket.reward_entries e WHERE e.creator_id=k.user_id) AS window_ends,
              coalesce((SELECT sum(b.amount_paise) FROM ctmarket.creator_referral_bonuses b WHERE b.referred_id=k.user_id AND b.status='held'),0)::bigint AS earned_paise
       FROM ctmarket.creators k WHERE k.referred_by=$1 ORDER BY k.referred_at DESC LIMIT 200`, [userId, config.referralWindowDays]),
    one('SELECT referral_visits FROM ctmarket.creators WHERE user_id=$1', [userId]),
  ]);
  return {
    open: config.referralBps > 0, percent: config.referralBps / 100, window_days: config.referralWindowDays, hold_days: config.referralHoldDays, max: config.referralMaxPerCreator,
    code, link: `${config.siteUrl}/r/${code}`, visits: mine.referral_visits, ...totals, invited,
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

module.exports = { codeFor, visit, attribute, onPaid, dashboard, voidBonus, PAYABLE, RELEASED };
