'use strict';
// Reward arithmetic. Integers only: paise in, paise out, rounded down.

const MILLION = 1_000_000n;

/** Reward for a number of eligible views at a rate expressed in paise per million views. */
function rewardFor(views, ratePaisePerMillion) {
  if (!Number.isSafeInteger(views) || views < 0) throw new RangeError('views must be a whole number of 0 or more');
  if (!Number.isSafeInteger(ratePaisePerMillion) || ratePaisePerMillion <= 0) throw new RangeError('rate must be a positive whole number of paise');
  return Number((BigInt(views) * BigInt(ratePaisePerMillion)) / MILLION);
}

/**
 * The most that may be accrued right now: the creator pool, and never more than the share of
 * the money actually received that belongs to the pool.
 */
function accrualCap({ creator_pool_paise: pool, service_fee_paise: fee, operations_paise: ops, funded_paise: funded }) {
  const budget = pool + fee + ops;
  if (budget <= 0) return 0;
  const fundedShare = Number((BigInt(funded) * BigInt(pool)) / BigInt(budget));
  return Math.min(pool, fundedShare);
}

/** How much to add (or take back) for a post, given what it has already earned. */
function rewardDelta({ views, rate, earned, cap, accrued }) {
  const delta = rewardFor(views, rate) - earned;
  if (delta <= 0) return delta;
  return Math.max(0, Math.min(delta, cap - accrued));
}

module.exports = { rewardFor, accrualCap, rewardDelta };
