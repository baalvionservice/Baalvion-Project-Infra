'use strict';
// Reward accrual and payouts. Every function locks the row that guards the money first.
const config = require('../config');
const { tx, fail, found, audit, notify, decrypt } = require('../lib/core');
const { accrualCap, rewardDelta } = require('../lib/money');
const { financialYear, taxToDeduct } = require('../lib/tax');
const { peopleOf } = require('../lib/brands');
const referrals = require('./referrals');

const GRACE_HOURS = 48; // view counts reported this long after the end date still count
const rupees = (p) => `Rs ${(p / 100).toLocaleString('en-IN')}`;

/** Staff confirms (or refuses) a reported view count, which is what creates a reward. */
async function reviewSnapshot(actor, snapshotId, { decision, views, note }) {
  return tx(async (db) => {
    const ref = found(await db.one(
      'SELECT p.campaign_id FROM ctmarket.snapshots s JOIN ctmarket.posts p ON p.id=s.post_id WHERE s.id=$1', [snapshotId]), 'View report');
    const campaign = await db.one('SELECT * FROM ctmarket.campaigns WHERE id=$1 FOR UPDATE', [ref.campaign_id]);
    const snapshot = await db.one('SELECT * FROM ctmarket.snapshots WHERE id=$1 FOR UPDATE', [snapshotId]);
    const post = await db.one('SELECT * FROM ctmarket.posts WHERE id=$1', [snapshot.post_id]);
    if (snapshot.status !== 'pending') fail(409, 'ALREADY_REVIEWED', 'This view report was already reviewed');

    if (decision === 'reject') {
      await db.q("UPDATE ctmarket.snapshots SET status='rejected', reviewed_by=$2, reviewed_at=now(), review_note=$3 WHERE id=$1", [snapshotId, actor, note]);
      await audit(db, actor, 'views.rejected', `snapshot:${snapshotId}`, { note });
      await notify(db, post.creator_id, 'View report not accepted', `${campaign.title}: ${note || 'see your content tab'}`);
      return { amount_paise: 0 };
    }

    if (!['active', 'paused', 'capped', 'completed'].includes(campaign.status)) {
      fail(409, 'CAMPAIGN_STATE', `Views cannot be verified while the campaign is ${campaign.status}`);
    }
    if (post.status !== 'approved') fail(409, 'POST_NOT_APPROVED', 'Approve the post before verifying its views');
    if (snapshot.taken_at > new Date(campaign.ends_at.getTime() + GRACE_HOURS * 3_600_000)) {
      fail(409, 'OUT_OF_WINDOW', 'This count was reported after the campaign window closed');
    }
    const newer = await db.one("SELECT 1 FROM ctmarket.snapshots WHERE post_id=$1 AND status='verified' AND taken_at > $2", [post.id, snapshot.taken_at]);
    if (newer) fail(409, 'STALE', 'A newer view count for this post is already verified');

    const eligible = views ?? snapshot.views; // staff may correct the number after checking the platform
    const earned = (await db.one('SELECT coalesce(sum(amount_paise),0)::bigint AS total FROM ctmarket.reward_entries WHERE post_id=$1', [post.id])).total;
    const cap = accrualCap(campaign);
    const amount = rewardDelta({ views: eligible, rate: campaign.rate_paise_per_million, earned, cap, accrued: campaign.accrued_paise });

    if (amount < 0) {
      const unpaid = (await db.one('SELECT coalesce(sum(amount_paise),0)::bigint AS total FROM ctmarket.reward_entries WHERE post_id=$1 AND payout_id IS NULL', [post.id])).total;
      if (unpaid + amount < 0) fail(409, 'ALREADY_PAID', 'This would take back money already paid. Raise it with finance.');
    }

    await db.q(
      "UPDATE ctmarket.snapshots SET status='verified', views=$2, reviewed_by=$3, reviewed_at=now(), review_note=$4, source=CASE WHEN $5 THEN 'staff_checked' ELSE source END WHERE id=$1",
      [snapshotId, eligible, actor, note, views != null && views !== snapshot.views]);
    if (amount !== 0) {
      await db.q(
        `INSERT INTO ctmarket.reward_entries (campaign_id, creator_id, post_id, snapshot_id, amount_paise, views, rate_paise_per_million, formula_version, approved_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [campaign.id, post.creator_id, post.id, snapshotId, amount, eligible, campaign.rate_paise_per_million, campaign.formula_version, actor]);
    }
    const accrued = campaign.accrued_paise + amount;
    const capped = campaign.status === 'active' && accrued >= cap;
    await db.q('UPDATE ctmarket.campaigns SET accrued_paise=$2, status=$3 WHERE id=$1', [campaign.id, accrued, capped ? 'capped' : campaign.status]);
    await audit(db, actor, 'views.verified', `snapshot:${snapshotId}`, { views: eligible, amount_paise: amount });
    await notify(db, post.creator_id, 'Views verified', `${campaign.title}: ${eligible.toLocaleString('en-IN')} views, reward change ${rupees(amount)}`);
    if (capped) {
      await notify(db, post.creator_id, 'Campaign reward pool is used up', `${campaign.title} has stopped adding rewards.`);
      for (const userId of await peopleOf(db, campaign.brand_id)) await notify(db, userId, 'Campaign reached its cap', `${campaign.title} has used its creator reward pool.`);
    }
    return { amount_paise: amount, capped };
  });
}

// Rewards that can be paid: campaign finished, dispute window over, no open dispute or unusual-view flag on the post.
const PAYABLE = `
  FROM ctmarket.reward_entries e JOIN ctmarket.campaigns c ON c.id=e.campaign_id
  WHERE e.creator_id=$1 AND e.payout_id IS NULL
    AND c.status IN ('completed','reconciled','settled')
    AND c.completed_at + make_interval(days => c.settle_days) <= now()
    AND NOT EXISTS (SELECT 1 FROM ctmarket.disputes d WHERE d.post_id=e.post_id AND d.status='open')
    AND NOT EXISTS (SELECT 1 FROM ctmarket.post_flags f WHERE f.post_id=e.post_id AND f.status IN ('open','confirmed'))`;

/** Tax to hold back, counting what was already paid and held back this financial year. */
async function taxFor(db, creator, amount) {
  if (!(config.tds.percent > 0)) return 0;
  const yearStart = new Date(`${financialYear(new Date()).slice(0, 4)}-04-01T00:00:00+05:30`);
  const earlier = await db.one(
    "SELECT coalesce(sum(amount_paise),0)::bigint AS gross, coalesce(sum(tds_paise),0)::bigint AS tax FROM ctmarket.payouts WHERE creator_id=$1 AND status<>'failed' AND created_at >= $2",
    [creator.user_id, yearStart]);
  const hasPan = Boolean(creator.payout_encrypted && decrypt(creator.payout_encrypted).pan);
  return taxToDeduct({
    amount, earlierGross: earlier.gross, earlierTax: earlier.tax,
    percent: hasPan ? config.tds.percent : config.tds.noPanPercent, threshold: config.tds.thresholdPaise,
  });
}

async function preparePayout(actor, creatorId) {
  return tx(async (db) => {
    const creator = found(await db.one('SELECT * FROM ctmarket.creators WHERE user_id=$1 FOR UPDATE', [creatorId]), 'Creator');
    if (creator.status !== 'active') fail(409, 'SUSPENDED', 'This creator is suspended');
    if (creator.kyc_status !== 'verified') fail(409, 'KYC', 'Identity and payout details are not verified yet');
    const entries = await db.q(`SELECT e.id, e.amount_paise ${PAYABLE}`, [creatorId]);
    // Referral bonuses that have finished their hold are paid in the same payout.
    const bonuses = await db.q(`SELECT b.id, b.amount_paise FROM ctmarket.creator_referral_bonuses b WHERE ${referrals.PAYABLE}`, [creatorId]);
    const amount = entries.reduce((sum, e) => sum + e.amount_paise, 0) + bonuses.reduce((sum, b) => sum + b.amount_paise, 0);
    if (amount < config.minPayoutPaise) fail(409, 'BELOW_MINIMUM', `Payable balance ${rupees(amount)} is below the minimum ${rupees(config.minPayoutPaise)}`);
    const tds = await taxFor(db, creator, amount);
    const payout = await db.one('INSERT INTO ctmarket.payouts (creator_id, amount_paise, tds_paise, prepared_by) VALUES ($1,$2,$3,$4) RETURNING *', [creatorId, amount, tds, actor]);
    await db.q('UPDATE ctmarket.reward_entries SET payout_id=$1 WHERE id = ANY($2)', [payout.id, entries.map((e) => e.id)]);
    if (bonuses.length) await db.q('UPDATE ctmarket.creator_referral_bonuses SET payout_id=$1 WHERE id = ANY($2)', [payout.id, bonuses.map((b) => b.id)]);
    await audit(db, actor, 'payout.prepared', `payout:${payout.id}`, { amount_paise: amount, tds_paise: tds });
    return payout;
  });
}

async function movePayout(actor, payoutId, { action, reference, note }) {
  return tx(async (db) => {
    const payout = found(await db.one('SELECT * FROM ctmarket.payouts WHERE id=$1 FOR UPDATE', [payoutId]), 'Payout');
    if (action === 'approve') {
      if (payout.status !== 'prepared') fail(409, 'STATE', `Payout is ${payout.status}`);
      if (payout.prepared_by === actor) fail(409, 'TWO_PEOPLE', 'A second person must approve this payout');
      await db.q("UPDATE ctmarket.payouts SET status='approved', approved_by=$2 WHERE id=$1", [payoutId, actor]);
    } else if (action === 'paid') {
      if (payout.status !== 'approved') fail(409, 'STATE', `Payout is ${payout.status}`);
      if (!reference) fail(400, 'INVALID', 'Enter the bank or UPI transaction reference');
      await db.q("UPDATE ctmarket.payouts SET status='paid', reference=$2, paid_at=now() WHERE id=$1", [payoutId, reference]);
      await require('./offers').payoutPaid(db, payout); // an offer closes when its creator is paid
      await referrals.firstPaid(db, payout); // the first payout of an invited creator earns the inviter a bonus
      await notify(db, payout.creator_id, 'Payout sent', `${rupees(payout.amount_paise - payout.tds_paise)}, reference ${reference}${payout.tds_paise ? `, after ${rupees(payout.tds_paise)} tax deducted` : ''}`);
    } else {
      if (!['prepared', 'approved'].includes(payout.status)) fail(409, 'STATE', `Payout is ${payout.status}`);
      await db.q("UPDATE ctmarket.payouts SET status='failed', note=$2 WHERE id=$1", [payoutId, note]);
      await db.q('UPDATE ctmarket.reward_entries SET payout_id=NULL WHERE payout_id=$1', [payoutId]);
      await db.q('UPDATE ctmarket.creator_referral_bonuses SET payout_id=NULL WHERE payout_id=$1', [payoutId]);
      await notify(db, payout.creator_id, 'Payout did not go through', note || 'The amount is back in your balance.');
    }
    await audit(db, actor, `payout.${action}`, `payout:${payoutId}`, { reference, note });
    return db.one('SELECT * FROM ctmarket.payouts WHERE id=$1', [payoutId]);
  });
}

module.exports = { reviewSnapshot, preparePayout, movePayout, taxFor, PAYABLE, GRACE_HOURS };
