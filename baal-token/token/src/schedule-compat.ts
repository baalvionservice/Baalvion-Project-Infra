// Schedule-compatibility oracle (specification and test use only).
//
// Compares a candidate vesting model against the approved BAAL founder schedule
// (ADR-013 Option A): W(t) = r * (t - c) with r = floor(A / (e - c)), zero for t <= c, and the
// remainder released at e. The superseded ADR-006 formula V(t) = floor(A * (t - c) / (e - c))
// is kept only as legacyReferenceVested to measure the discrepancy.
// The candidate models below are generic mathematical shapes, NOT claims about
// any real provider: what a provider actually does is UNKNOWN until verified.

import { addMonthsUtc, adr006ContinuousVested, vestedAmount } from './vesting.ts';
import type { VestingParams } from './vesting.ts';

export const FOUNDER_PARAMS: VestingParams = {
  cliffMonths: 12,
  linearMonths: 36,
  tgeUnlockBps: 0n,
};

export const CHECKPOINT_IDS = [
  'tge',
  'one-second-before-cliff',
  'exact-cliff',
  'one-second-after-cliff',
  'leap-day-29-feb',
  'thirty-day-month',
  'thirty-one-day-month',
  'thirtieth-august',
  'month-24',
  'month-36',
  'month-47',
  'final-vesting-timestamp',
] as const;

export type CheckpointId = (typeof CHECKPOINT_IDS)[number];

/** A candidate: given the TGE, returns its vested amount as a function of time. */
export type ScheduleModel = (tge: number, allocation: bigint) => (at: number) => bigint;

const utc = (iso: string): number => Date.parse(iso) / 1000;

interface Scenario {
  readonly id: CheckpointId;
  readonly tge: number;
  readonly at: (tge: number) => number;
}

const month = (n: number) => (tge: number) => addMonthsUtc(tge, n);
const cliff = (tge: number): number => addMonthsUtc(tge, FOUNDER_PARAMS.cliffMonths);
const end = (tge: number): number =>
  addMonthsUtc(tge, FOUNDER_PARAMS.cliffMonths + FOUNDER_PARAMS.linearMonths);

export const SCENARIOS: readonly Scenario[] = [
  { id: 'tge', tge: utc('2026-10-04T00:00:00Z'), at: (t) => t },
  { id: 'one-second-before-cliff', tge: utc('2026-10-04T00:00:00Z'), at: (t) => cliff(t) - 1 },
  { id: 'exact-cliff', tge: utc('2026-10-04T00:00:00Z'), at: cliff },
  { id: 'one-second-after-cliff', tge: utc('2026-10-04T00:00:00Z'), at: (t) => cliff(t) + 1 },
  // TGE on 29 Feb: month 12 clamps to 28 Feb; probe the clamped boundary 24 months in.
  { id: 'leap-day-29-feb', tge: utc('2028-02-29T00:00:00Z'), at: month(24) },
  // 1 Apr: April has 30 days, so cliff -> month 13 is a 30-day step.
  { id: 'thirty-day-month', tge: utc('2026-04-01T00:00:00Z'), at: month(13) },
  // 1 Mar: March has 31 days, so cliff -> month 13 is a 31-day step.
  { id: 'thirty-one-day-month', tge: utc('2026-03-01T00:00:00Z'), at: month(13) },
  // 30 Aug + 18 months = 29 Feb 2028 (clamped); no drift afterwards.
  { id: 'thirtieth-august', tge: utc('2026-08-30T00:00:00Z'), at: month(18) },
  { id: 'month-24', tge: utc('2026-01-31T12:00:00Z'), at: month(24) },
  { id: 'month-36', tge: utc('2026-01-31T12:00:00Z'), at: month(36) },
  { id: 'month-47', tge: utc('2026-01-31T12:00:00Z'), at: month(47) },
  { id: 'final-vesting-timestamp', tge: utc('2026-10-04T00:00:00Z'), at: end },
];

export interface CheckpointResult {
  readonly id: CheckpointId;
  readonly tge: number;
  readonly at: number;
  readonly reference: bigint;
  readonly candidate: bigint;
  readonly match: boolean;
}

/** The authoritative schedule: ADR-013 Option A. */
export function referenceVested(allocation: bigint, tge: number, at: number): bigint {
  return vestedAmount(allocation, FOUNDER_PARAMS, tge, at);
}

/** The superseded ADR-006 continuous formula; never used as a gate reference. */
export function legacyReferenceVested(allocation: bigint, tge: number, at: number): bigint {
  return adr006ContinuousVested(allocation, FOUNDER_PARAMS, tge, at);
}

export function compareModel(model: ScheduleModel, allocation: bigint): CheckpointResult[] {
  return SCENARIOS.map((s) => {
    const at = s.at(s.tge);
    const reference = referenceVested(allocation, s.tge, at);
    const candidate = model(s.tge, allocation)(at);
    return { id: s.id, tge: s.tge, at, reference, candidate, match: reference === candidate };
  });
}

export const isFullMatch = (results: readonly CheckpointResult[]): boolean =>
  results.length === CHECKPOINT_IDS.length && results.every((r) => r.match);

/**
 * Absolute-timestamp model: start c and end e are computed offline from the
 * calendar and supplied to a 1-second constant-rate release with the remainder
 * at e. This is the only shape that equals the approved schedule (Option A).
 */
export const absoluteConstantRateModel: ScheduleModel = (tge, allocation) => {
  const c = cliff(tge);
  const e = end(tge);
  const rate = allocation / BigInt(e - c);
  return (at) => {
    if (at <= c) return 0n;
    if (at >= e) return allocation;
    return rate * BigInt(at - c);
  };
};

/** The superseded ADR-006 continuous floor formula, as a model (it is NOT the reference). */
export const legacyContinuousModel: ScheduleModel = (tge, allocation) => (at) =>
  legacyReferenceVested(allocation, tge, at);

/** Fixed-duration months (e.g. 30.4 days) instead of calendar months. */
export const fixedDurationMonthModel =
  (monthSeconds: number): ScheduleModel =>
  (tge, allocation) => {
    const c = tge + 12 * monthSeconds;
    const e = tge + 48 * monthSeconds;
    const rate = allocation / BigInt(e - c);
    return (at) => {
      if (at <= c) return 0n;
      if (at >= e) return allocation;
      return rate * BigInt(at - c);
    };
  };

/** Calendar boundaries, but releases only in whole periods (steps). */
export const periodicUnlockModel =
  (periodSeconds: number): ScheduleModel =>
  (tge, allocation) => {
    const c = cliff(tge);
    const e = end(tge);
    const rate = allocation / BigInt(e - c);
    return (at) => {
      if (at <= c) return 0n;
      if (at >= e) return allocation;
      const stepped = Math.floor((at - c) / periodSeconds) * periodSeconds;
      return rate * BigInt(stepped);
    };
  };

/** Calendar boundaries, but a lump sum at the cliff (the reading ADR-006 rejects). */
export const lumpSumAtCliffModel =
  (lumpBps: bigint): ScheduleModel =>
  (tge, allocation) => {
    const c = cliff(tge);
    const e = end(tge);
    return (at) => {
      if (at < c) return 0n;
      const lump = (allocation * lumpBps) / 10_000n;
      if (at >= e) return allocation;
      return lump + ((allocation - lump) * BigInt(at - c)) / BigInt(e - c);
    };
  };

export const THIRTY_POINT_FOUR_DAYS_SECONDS = 2_626_560;

/**
 * Staircase shape common to Jupiter Lock and Streamflow: a constant integer
 * `amountPerPeriod` released every `periodSeconds`, optionally with a one-off
 * `remainder` at the end. `remainder: 'end'` models Streamflow's documented
 * "after end_time everything is claimable"; `remainder: 'second-escrow'`
 * models a second Jupiter Lock escrow that releases the leftover at e;
 * `remainder: 'stranded'` leaves it unreleased.
 */
export const constantStepModel =
  (periodSeconds: number, remainder: 'end' | 'second-escrow' | 'stranded'): ScheduleModel =>
  (tge, allocation) => {
    const c = cliff(tge);
    const e = end(tge);
    const duration = BigInt(e - c);
    const periods = duration / BigInt(periodSeconds);
    const perPeriod = allocation / periods;
    const base = perPeriod * periods;
    return (at) => {
      if (at < c) return 0n;
      const n = BigInt(Math.floor((Math.min(at, e) - c) / periodSeconds));
      const stepped = perPeriod * n;
      if (at >= e) return remainder === 'stranded' ? base : allocation;
      return stepped;
    };
  };

/** Largest absolute error of a model against the reference over a sampled sweep. */
export function maxDeviation(
  model: ScheduleModel,
  allocation: bigint,
  tge: number,
  samples = 20_000,
): bigint {
  const c = cliff(tge);
  const e = end(tge);
  const m = model(tge, allocation);
  let worst = 0n;
  for (let i = 0; i <= samples; i++) {
    const at = c + Math.floor(((e - c) * i) / samples);
    const d = referenceVested(allocation, tge, at) - m(at);
    const abs = d < 0n ? -d : d;
    if (abs > worst) worst = abs;
  }
  return worst;
}

/**
 * True when a constant per-second rate would equal the superseded ADR-006 continuous formula at
 * every second: it needs (e - c) to divide the allocation exactly (it never does for BAAL).
 */
export const constantRateIsExact = (allocation: bigint, tge: number): boolean =>
  allocation % BigInt(end(tge) - cliff(tge)) === 0n;

/** The Phase 4 probe instants, all relative to the cliff c (or TGE for the last). */
export const PHASE4_PROBES: readonly { id: string; at: (tge: number) => number }[] = [
  { id: 'c-1s', at: (t) => cliff(t) - 1 },
  { id: 'c', at: cliff },
  { id: 'c+1s', at: (t) => cliff(t) + 1 },
  { id: 'c+30d', at: (t) => cliff(t) + 30 * 86_400 },
  { id: 'c+31d', at: (t) => cliff(t) + 31 * 86_400 },
  { id: 'c+90d', at: (t) => cliff(t) + 90 * 86_400 },
  { id: 'c+12mo', at: (t) => addMonthsUtc(cliff(t), 12) },
  { id: 'c+24mo', at: (t) => addMonthsUtc(cliff(t), 24) },
  { id: 'c+36mo (=e)', at: (t) => addMonthsUtc(cliff(t), 36) },
  { id: 'TGE+47mo', at: (t) => addMonthsUtc(t, 47) },
  { id: 'e-1s', at: (t) => end(t) - 1 },
  { id: 'e', at: end },
];

export function probeTable(
  model: ScheduleModel,
  allocation: bigint,
  tge: number,
): { id: string; at: number; reference: bigint; candidate: bigint; match: boolean }[] {
  const m = model(tge, allocation);
  return PHASE4_PROBES.map((p) => {
    const at = p.at(tge);
    const reference = referenceVested(allocation, tge, at);
    const candidate = m(at);
    return { id: p.id, at, reference, candidate, match: reference === candidate };
  });
}
