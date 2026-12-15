'use strict';
// Direct offers between a brand and one creator. The creator's fee and the fee on top are both
// shown to both sides. Money moves only through staff: the brand pays Control The Market, staff
// record it, and the creator's fee goes out as a normal payout after the brand approves the post.
const config = require('../config');
const { q, one, tx, fail, found, audit, notify } = require('../lib/core');
const { peopleOf } = require('../lib/brands');
const { postId } = require('../lib/platforms');
const invoices = require('./invoices');
const rewards = require('./rewards');

const EXPIRY_DAYS = 7;
const MIN_FEE_PAISE = 100_000;
const MAX_FEE_PAISE = 1_000_000_000;
const rupees = (p) => `Rs ${(p / 100).toLocaleString('en-IN')}`;
const CLOSED = ['declined', 'withdrawn', 'cancelled', 'completed'];

const feeOn = (fee, bps) => Math.round((fee * bps) / 10_000);

/** What each side sees: the fee, the fee on top, and what the brand pays. */
function shape(o) {
  const fee = Number(o.fee_paise);
  const platform = feeOn(fee, o.platform_fee_bps);
  const out = { ...o, platform_fee_paise: platform, total_paise: fee + platform, expired: ['sent', 'countered'].includes(o.status) && new Date(o.expires_at) < new Date() };
  if (o.counter_fee_paise) {
    const counterFee = Number(o.counter_fee_paise);
    const counterPlatform = feeOn(counterFee, o.platform_fee_bps);
    Object.assign(out, { counter_platform_fee_paise: counterPlatform, counter_total_paise: counterFee + counterPlatform });
  }
  return out;
}

const event = (t, offerId, actorId, role, kind, amount, note) =>
  t.q('INSERT INTO ctmarket.offer_events (offer_id, actor_id, actor_role, kind, amount_paise, note) VALUES ($1,$2,$3,$4,$5,$6)', [offerId, actorId, role, kind, amount ?? null, note || null]);
const touch = (t, id, status, extra = '') => t.q(`UPDATE ctmarket.offers SET status=$2, updated_at=now()${extra} WHERE id=$1`, [id, status]);

const lock = async (t, id, where, params) => found(await t.one(`SELECT * FROM ctmarket.offers WHERE id=$1 AND ${where} FOR UPDATE`, [id, ...params]), 'Offer');
const needStatus = (o, ...allowed) => { if (!allowed.includes(o.status)) fail(409, 'STATE', `This offer is ${o.status}`); };
const notExpired = (o) => { if (new Date(o.expires_at) < new Date()) fail(409, 'EXPIRED', 'This offer has expired. Ask for a new one.'); };
const tellBrand = async (t, o, title, body) => { for (const userId of await peopleOf(t, o.brand_id)) await notify(t, userId, title, body); };

/* ---------- Who can be offered work ---------- */

async function setOpen(creatorId, { open, bio }) {
  if (open && !await one("SELECT 1 FROM ctmarket.social_accounts WHERE creator_id=$1 AND status='verified'", [creatorId])) {
    fail(409, 'NO_VERIFIED_ACCOUNT', 'Get one social account verified first, so brands can see where you post');
  }
  await q('UPDATE ctmarket.creators SET open_to_offers=$2, offer_bio=$3 WHERE user_id=$1', [creatorId, open, bio]);
}

/** Creators who said yes, with only what they chose to show. No email, phone or user id. */
async function directory(filters) {
  return q(
    `SELECT k.handle, k.display_name, k.country, k.language, k.categories, k.offer_bio,
            (SELECT coalesce(json_agg(json_build_object('platform', a.platform, 'url', a.url) ORDER BY a.id), '[]') FROM ctmarket.social_accounts a
              WHERE a.creator_id=k.user_id AND a.status='verified') AS accounts,
            (SELECT coalesce(sum(v.views),0)::bigint FROM ctmarket.posts p
               JOIN LATERAL (SELECT views FROM ctmarket.snapshots s WHERE s.post_id=p.id AND s.status='verified' ORDER BY taken_at DESC LIMIT 1) v ON true
              WHERE p.creator_id=k.user_id AND p.status='approved') AS verified_views
     FROM ctmarket.creators k
     WHERE k.open_to_offers AND k.status='active'
       AND EXISTS (SELECT 1 FROM ctmarket.social_accounts a WHERE a.creator_id=k.user_id AND a.status='verified' AND ($1::text IS NULL OR a.platform=$1))
       AND ($2::text IS NULL OR $2 = ANY(k.categories))
       AND ($3::text IS NULL OR k.country=$3)
       AND ($4::text IS NULL OR k.language=$4)
       AND ($5::text IS NULL OR k.handle ILIKE '%' || $5 || '%' OR k.display_name ILIKE '%' || $5 || '%')
     ORDER BY k.created_at DESC LIMIT 60`,
    [filters.platform ?? null, filters.category ?? null, filters.country ?? null, filters.language ?? null, filters.find ?? null]);
}

/* ---------- Brand side ---------- */

async function send(brand, userId, input) {
  if (brand.status !== 'verified') fail(409, 'BRAND_NOT_VERIFIED', 'We must verify your company before you send offers');
  if (input.deadline.getTime() < Date.now() + 2 * 86_400_000) fail(400, 'DEADLINE', 'Give the creator at least two days');
  const created = await tx(async (t) => {
    const creator = found(await t.one(
      `SELECT user_id, handle FROM ctmarket.creators k WHERE lower(k.handle)=lower($1) AND k.open_to_offers AND k.status='active'
         AND EXISTS (SELECT 1 FROM ctmarket.social_accounts a WHERE a.creator_id=k.user_id AND a.status='verified' AND a.platform=$2)`, [input.handle, input.platform]),
    'Creator who takes offers on that platform');
    const open = await t.one("SELECT count(*)::int AS n FROM ctmarket.offers WHERE brand_id=$1 AND creator_id=$2 AND status IN ('sent','countered')", [brand.id, creator.user_id]);
    if (open.n >= 1) fail(409, 'OPEN_OFFER', 'You already have an offer waiting for this creator');
    const o = await t.one(
      `INSERT INTO ctmarket.offers (brand_id, creator_id, title, brief, platform, deliverable, disclosure_tag, deadline, fee_paise, platform_fee_bps, expires_at, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now() + make_interval(days => $11), $12) RETURNING *`,
      [brand.id, creator.user_id, input.title, input.brief, input.platform, input.deliverable, input.disclosure_tag, input.deadline, input.fee_paise, config.offerFeeBps, EXPIRY_DAYS, userId]);
    await event(t, o.id, userId, 'brand', 'sent', o.fee_paise, null);
    await notify(t, creator.user_id, `New offer from ${brand.name}`, `${input.title}: you would receive ${rupees(input.fee_paise)}. Open Offers to accept, decline or ask for a different fee.`);
    await audit(t, userId, 'offer.sent', `offer:${o.id}`, { fee_paise: input.fee_paise });
    return o;
  });
  return shape(created);
}

async function brandAnswers(brand, userId, offerId, { action, note }) {
  await tx(async (t) => {
    let amount = null;
    const o = await lock(t, offerId, 'brand_id=$2', [brand.id]);
    if (action === 'accept_counter') {
      needStatus(o, 'countered'); notExpired(o);
      await t.q('UPDATE ctmarket.offers SET fee_paise=counter_fee_paise, counter_fee_paise=NULL WHERE id=$1', [o.id]);
      await touch(t, o.id, 'accepted');
      const fee = Number(o.counter_fee_paise);
      amount = fee;
      await notify(t, o.creator_id, 'Your price was accepted', `${o.title}: ${rupees(fee)}. You can start once the brand has paid; we will tell you.`);
      await tellBrand(t, o, 'Pay for your offer', `${o.title}: pay ${rupees(fee + feeOn(fee, o.platform_fee_bps))} to Control The Market. The creator starts after we receive it.`);
    } else if (action === 'decline_counter') {
      needStatus(o, 'countered');
      await touch(t, o.id, 'declined', ', counter_fee_paise=NULL');
      await notify(t, o.creator_id, 'The brand kept its first price', `${o.title}: the offer is closed. You can still take other offers.`);
    } else if (action === 'withdraw') {
      needStatus(o, 'sent', 'countered', 'accepted');
      await touch(t, o.id, 'withdrawn');
      await notify(t, o.creator_id, 'Offer withdrawn', o.title);
    } else if (action === 'approve') {
      needStatus(o, 'delivered');
      await touch(t, o.id, 'approved');
      await notify(t, o.creator_id, 'The brand approved your post', `${o.title}: your ${rupees(Number(o.fee_paise))} goes to payout next.`);
    } else if (action === 'changes') {
      needStatus(o, 'delivered');
      if (!note) fail(400, 'NOTE', 'Say what should change');
      await touch(t, o.id, 'changes');
      await notify(t, o.creator_id, 'The brand asked for a change', `${o.title}: ${note}`);
    } else fail(400, 'INVALID', 'Unknown action');
    await event(t, o.id, userId, 'brand', action, amount, note);
    await audit(t, userId, `offer.${action}`, `offer:${o.id}`);
  });
}

/* ---------- Creator side ---------- */

async function creatorAnswers(userId, offerId, { action, fee_paise: fee, note }) {
  await tx(async (t) => {
    const o = await lock(t, offerId, 'creator_id=$2', [userId]);
    needStatus(o, 'sent'); notExpired(o);
    if (action === 'accept') {
      await touch(t, o.id, 'accepted');
      await tellBrand(t, o, 'Your offer was accepted', `${o.title}: pay ${rupees(Number(o.fee_paise) + feeOn(Number(o.fee_paise), o.platform_fee_bps))} to Control The Market. The creator starts after we receive it.`);
    } else if (action === 'decline') {
      await touch(t, o.id, 'declined');
      await tellBrand(t, o, 'Your offer was declined', o.title + (note ? `: ${note}` : ''));
    } else if (action === 'counter') {
      if (!fee || fee < MIN_FEE_PAISE || fee > MAX_FEE_PAISE) fail(400, 'FEE', `The fee must be between ${rupees(MIN_FEE_PAISE)} and ${rupees(MAX_FEE_PAISE)}`);
      if (fee === Number(o.fee_paise)) fail(400, 'FEE', 'That is the same fee as the offer. Accept it instead.');
      await t.q("UPDATE ctmarket.offers SET counter_fee_paise=$2, expires_at=now() + make_interval(days => $3) WHERE id=$1", [o.id, fee, EXPIRY_DAYS]);
      await touch(t, o.id, 'countered');
      await tellBrand(t, o, 'A creator asked for a different fee', `${o.title}: they ask ${rupees(fee)} instead of ${rupees(Number(o.fee_paise))}. Open Offers to accept or keep your price.`);
    } else fail(400, 'INVALID', 'Unknown action');
    await event(t, o.id, userId, 'creator', action, action === 'counter' ? fee : null, note);
    await audit(t, userId, `offer.${action}`, `offer:${o.id}`);
  });
}

async function deliver(userId, offerId, url) {
  await tx(async (t) => {
    const o = await lock(t, offerId, 'creator_id=$2', [userId]);
    needStatus(o, 'paid', 'changes');
    const externalId = postId(o.platform, url) || fail(400, 'LINK', 'That is not a video link for the platform in the offer');
    const used = await t.one("SELECT 1 FROM ctmarket.posts WHERE platform=$1 AND external_id=$2 AND status<>'rejected'", [o.platform, externalId])
      || await t.one("SELECT 1 FROM ctmarket.offers WHERE platform=$1 AND external_id=$2 AND id<>$3 AND status NOT IN ('declined','withdrawn','cancelled')", [o.platform, externalId, o.id]);
    if (used) fail(409, 'DUPLICATE', 'This video has already been submitted');
    if (!await t.one("SELECT 1 FROM ctmarket.social_accounts WHERE creator_id=$1 AND platform=$2 AND status='verified'", [userId, o.platform])) {
      fail(409, 'NO_VERIFIED_ACCOUNT', 'Verify your account on that platform first');
    }
    await t.q('UPDATE ctmarket.offers SET delivery_url=$2, external_id=$3, delivered_at=now() WHERE id=$1', [o.id, url, externalId]);
    await touch(t, o.id, 'delivered');
    await event(t, o.id, userId, 'creator', 'delivered', null, url);
    await tellBrand(t, o, 'The creator sent the post', `${o.title}: open Offers to check it. Approve it or ask for a change.`);
    await audit(t, userId, 'offer.delivered', `offer:${o.id}`);
  });
}

/* ---------- Staff side: money ---------- */

/** Money in for an offer: the one place a payment moves it to paid, whether finance typed it or the card gateway sent it. */
async function applyPayment(t, o, { amount, method, reference, actor, actorId, invoice = true }) {
  const row = await t.one("INSERT INTO ctmarket.offer_payments (offer_id, kind, amount_paise, method, reference, status, recorded_by) VALUES ($1,'receipt',$2,$3,$4,'approved',$5) RETURNING id", [o.id, amount, method, reference, actorId]);
  if (invoice) await invoices.issue(t, { source: `offerpay:${row.id}`, brandId: o.brand_id, totalPaise: amount, description: `Creator offer: ${o.title}` });
  if (o.status !== 'accepted') {
    // The offer was closed while the card payment was in flight. Keep the receipt and queue the money back.
    await t.q("INSERT INTO ctmarket.offer_payments (offer_id, kind, amount_paise, method, reference, status, recorded_by) VALUES ($1,'refund',$2,$3,$4,'pending',$5)", [o.id, amount, method, `refund-of-${reference}`, actorId]);
    await tellBrand(t, o, 'Payment to be returned', `${o.title}: the offer was closed before your payment arrived. ${rupees(amount)} will be returned to you.`);
    await audit(t, actor, 'offer.payment_after_close', `offer:${o.id}`, { amount_paise: amount, reference });
    return;
  }
  await touch(t, o.id, 'paid');
  await event(t, o.id, actorId, 'staff', 'paid', amount, null);
  await notify(t, o.creator_id, 'The brand has paid. You can start', `${o.title}: post it on ${o.platform} by ${new Date(o.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, label it ${o.disclosure_tag}, then send the link under Offers.`);
  await tellBrand(t, o, 'Payment received', `${o.title}: ${rupees(amount)}. The creator can start now.`);
  await audit(t, actor, 'offer.payment_recorded', `offer:${o.id}`, { amount_paise: amount, reference, method });
}

async function recordPayment(actor, offerId, { amount_paise: amount, method, reference }) {
  await tx(async (t) => {
    const o = shape(await lock(t, offerId, 'true', []));
    needStatus(o, 'accepted');
    if (amount !== o.total_paise) fail(409, 'AMOUNT', `The brand owes exactly ${rupees(o.total_paise)} for this offer`);
    if (await t.one("SELECT 1 FROM ctmarket.offer_payments WHERE kind='receipt' AND reference=$1", [reference])) fail(409, 'DUPLICATE', 'That reference is already recorded');
    await applyPayment(t, o, { amount, method, reference, actor, actorId: actor });
  });
}

/** The card gateway says the order was paid. Called inside the order's own transaction, which also issues the invoice. */
async function cardPaid(t, order, paymentId) {
  const o = shape(await lock(t, order.offer_id, 'true', []));
  if (Number(order.amount_minor) !== o.total_paise) fail(409, 'AMOUNT', 'Amount does not match the offer');
  await applyPayment(t, o, { amount: o.total_paise, method: 'gateway', reference: paymentId || order.provider_link_id, actor: 'razorpay', actorId: 'razorpay', invoice: false });
}

/* ---------- Quiet brands ---------- */

const AUTO_APPROVE_DAYS = 5;
/** A post the brand has not answered for five days counts as approved, so a creator is never left waiting. */
async function sweep() {
  const late = await q("SELECT id FROM ctmarket.offers WHERE status='delivered' AND delivered_at < now() - make_interval(days => $1) ORDER BY id LIMIT 50", [config.offerAutoApproveDays]);
  for (const { id } of late) {
    await tx(async (t) => {
      const o = await t.one("SELECT * FROM ctmarket.offers WHERE id=$1 AND status='delivered' FOR UPDATE", [id]);
      if (!o) return;
      await touch(t, o.id, 'approved');
      await event(t, o.id, 'system', 'staff', 'auto_approved', null, null);
      await notify(t, o.creator_id, 'Your post was approved', `${o.title}: the brand did not answer in ${config.offerAutoApproveDays} days, so it counts as approved. Your payout is next.`);
      await tellBrand(t, o, `Post approved after ${config.offerAutoApproveDays} days`, `${o.title}: you did not answer in time, so the post counts as approved and the creator is paid.`);
    });
  }
}

async function prepareOfferPayout(actor, offerId) {
  return tx(async (t) => {
    const o = await lock(t, offerId, 'true', []);
    needStatus(o, 'approved');
    const creator = found(await t.one('SELECT * FROM ctmarket.creators WHERE user_id=$1 FOR UPDATE', [o.creator_id]), 'Creator');
    if (creator.status !== 'active') fail(409, 'SUSPENDED', 'This creator is suspended');
    if (creator.kyc_status !== 'verified') fail(409, 'KYC', 'Identity and payout details are not verified yet');
    const fee = Number(o.fee_paise);
    const tds = await rewards.taxFor(t, creator, fee);
    const payout = await t.one('INSERT INTO ctmarket.payouts (creator_id, amount_paise, tds_paise, prepared_by, offer_id) VALUES ($1,$2,$3,$4,$5) RETURNING *', [o.creator_id, fee, tds, actor, o.id]);
    await event(t, o.id, actor, 'staff', 'payout_prepared', fee, null);
    await audit(t, actor, 'payout.prepared', `payout:${payout.id}`, { offer: o.id, amount_paise: fee, tds_paise: tds });
    return payout;
  });
}

/** Called when a payout is marked paid. */
async function payoutPaid(t, payout) {
  if (!payout.offer_id) return;
  const o = await t.one('SELECT * FROM ctmarket.offers WHERE id=$1 FOR UPDATE', [payout.offer_id]);
  if (!o || o.status !== 'approved') return;
  await touch(t, o.id, 'completed');
  await event(t, o.id, payout.prepared_by, 'staff', 'completed', null, null);
  await tellBrand(t, o, 'Offer complete', `${o.title}: the creator has been paid.`);
}

async function cancel(actor, offerId, note) {
  await tx(async (t) => {
    const o = shape(await lock(t, offerId, 'true', []));
    if (CLOSED.includes(o.status)) fail(409, 'STATE', `This offer is ${o.status}`);
    if (await t.one("SELECT 1 FROM ctmarket.payouts WHERE offer_id=$1 AND status<>'failed'", [o.id])) fail(409, 'PAYOUT_STARTED', 'The creator payout has already started');
    const paid = await t.one("SELECT 1 FROM ctmarket.offer_payments WHERE offer_id=$1 AND kind='receipt' AND status='approved'", [o.id]);
    if (paid) {
      await t.q("INSERT INTO ctmarket.offer_payments (offer_id, kind, amount_paise, method, reference, status, recorded_by) VALUES ($1,'refund',$2,'bank',$3,'pending',$4)",
        [o.id, o.total_paise, `refund-offer-${o.id}`, actor]);
    }
    await touch(t, o.id, 'cancelled');
    await event(t, o.id, actor, 'staff', 'cancelled', null, note);
    await notify(t, o.creator_id, 'Offer cancelled', `${o.title}${note ? `: ${note}` : ''}`);
    await tellBrand(t, o, 'Offer cancelled', `${o.title}${note ? `: ${note}` : ''}${paid ? ' Your payment will be returned.' : ''}`);
    await audit(t, actor, 'offer.cancelled', `offer:${o.id}`, { note, refund: Boolean(paid) });
  });
}

async function decideRefund(actor, paymentId, decision) {
  await tx(async (t) => {
    const p = found(await t.one("SELECT * FROM ctmarket.offer_payments WHERE id=$1 AND kind='refund' FOR UPDATE", [paymentId]), 'Refund');
    if (p.status !== 'pending') fail(409, 'STATE', `Refund is already ${p.status}`);
    if (p.recorded_by === actor) fail(409, 'TWO_PEOPLE', 'A second person must approve this refund');
    await t.q('UPDATE ctmarket.offer_payments SET status=$2, approved_by=$3 WHERE id=$1', [p.id, decision === 'approve' ? 'approved' : 'rejected', actor]);
    if (decision === 'approve') {
      const o = await t.one('SELECT brand_id, title FROM ctmarket.offers WHERE id=$1', [p.offer_id]);
      await invoices.issue(t, { kind: 'credit_note', source: `offerpay:${p.id}`, brandId: o.brand_id, totalPaise: Number(p.amount_paise), description: `Refund, creator offer: ${o.title}` });
    }
    await audit(t, actor, `refund.${decision}`, `offerpay:${p.id}`);
  });
}

/* ---------- Reading ---------- */

const LIST = `SELECT o.*, b.name AS brand, k.handle, k.display_name FROM ctmarket.offers o
  JOIN ctmarket.brands b ON b.id=o.brand_id JOIN ctmarket.creators k ON k.user_id=o.creator_id`;

const forCreator = async (userId) => (await q(`${LIST} WHERE o.creator_id=$1 ORDER BY o.id DESC LIMIT 200`, [userId])).map(shape);
const forBrand = async (brandId) => (await q(`${LIST} WHERE o.brand_id=$1 ORDER BY o.id DESC LIMIT 200`, [brandId])).map(shape);
const forStaff = async () => (await q(`${LIST} ORDER BY (o.status IN ('accepted','approved')) DESC, o.id DESC LIMIT 500`)).map(shape);

async function detail(where, params, { staff = false } = {}) {
  const o = found(await one(`${LIST} WHERE o.id=$1 AND ${where}`, params), 'Offer');
  const [events, payments, payout] = await Promise.all([
    q('SELECT id, actor_role, kind, amount_paise, note, created_at FROM ctmarket.offer_events WHERE offer_id=$1 ORDER BY id', [o.id]),
    staff ? q('SELECT id, kind, amount_paise, method, reference, status, created_at FROM ctmarket.offer_payments WHERE offer_id=$1 ORDER BY id', [o.id]) : [],
    one('SELECT id, status, amount_paise, tds_paise FROM ctmarket.payouts WHERE offer_id=$1 ORDER BY id DESC LIMIT 1', [o.id]),
  ]);
  return { ...shape(o), events, payments, payout: payout || null };
}

module.exports = {
  EXPIRY_DAYS, MIN_FEE_PAISE, MAX_FEE_PAISE, shape, setOpen, directory, send, brandAnswers, creatorAnswers, deliver,
  recordPayment, cardPaid, sweep, prepareOfferPayout, payoutPaid, cancel, decideRefund, forCreator, forBrand, forStaff, detail,
};
