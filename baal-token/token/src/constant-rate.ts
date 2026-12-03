// Option A reference model (ADR-013): 1-second constant-rate vesting with the
// remainder released at the end timestamp. Specification and test use only:
// nothing here signs, sends, or deploys anything, and it is not an
// implementation of any provider.
//
//   D = e - c            r = floor(A / D)            R = A - r * D   (0 <= R < D)
//   W(t) = 0             t <= c
//   W(t) = r * (t - c)   c < t < e
//   W(t) = A             t >= e      (the last second releases r + R)
//
// Against the ADR-006 reference V(t) = floor(A * (t - c) / (e - c)):
//   V(t) - W(t) = floor(R * (t - c) / D), so W never exceeds V, and the gap is
//   at most R - 1 base units (reached at t = e - 1), always below D.

import { addMonthsUtc } from './vesting.ts';

export interface ConstantRateSchedule {
  readonly allocation: bigint;
  readonly start: number;
  readonly end: number;
  readonly duration: bigint;
  readonly perSecond: bigint;
  readonly remainder: bigint;
}

function assertTimestamp(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new RangeError(`${name} must be a non-negative integer (unix seconds)`);
}

export function constantRateSchedule(
  allocation: bigint,
  start: number,
  end: number,
): ConstantRateSchedule {
  if (allocation < 0n) throw new RangeError('allocation must not be negative');
  assertTimestamp(start, 'start');
  assertTimestamp(end, 'end');
  if (end <= start) throw new RangeError('end must be after start');
  const duration = BigInt(end - start);
  const perSecond = allocation / duration;
  return {
    allocation,
    start,
    end,
    duration,
    perSecond,
    remainder: allocation - perSecond * duration,
  };
}

/** The founder schedule's absolute boundaries: c = TGE + 12 months, e = TGE + 48 months (UTC). */
export function founderConstantRate(allocation: bigint, tge: number): ConstantRateSchedule {
  return constantRateSchedule(allocation, addMonthsUtc(tge, 12), addMonthsUtc(tge, 48));
}

/** W(t): amount released at `at` under Option A. */
export function constantRateVested(s: ConstantRateSchedule, at: number): bigint {
  assertTimestamp(at, 'at');
  if (at <= s.start) return 0n;
  if (at >= s.end) return s.allocation;
  return s.perSecond * BigInt(at - s.start);
}

/** Tight upper bound on V(t) - W(t) for any t: R - 1 (0 when R = 0). */
export function maxDiscrepancyBound(s: ConstantRateSchedule): bigint {
  return s.remainder === 0n ? 0n : s.remainder - 1n;
}
