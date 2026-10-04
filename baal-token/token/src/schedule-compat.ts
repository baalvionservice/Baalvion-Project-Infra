// Schedule-compatibility oracle (specification and test use only).
//
// Compares a candidate vesting model against the BAAL founder formula
// V(t) = floor(A * (t - c) / (e - c)), zero for t <= c, at fixed checkpoints.
// The candidate models below are generic mathematical shapes, NOT claims about
// any real provider: what a provider actually does is UNKNOWN until verified.

import { addMonthsUtc, vestedAmount } from './vesting.ts';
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

export function referenceVested(allocation: bigint, tge: number, at: number): bigint {
  return vestedAmount(allocation, FOUNDER_PARAMS, tge, at);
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
 * calendar and supplied to a per-second linear release with floor rounding.
 * This is the only shape that can be exactly equivalent.
 */
export const absoluteLinearModel: ScheduleModel = (tge, allocation) => {
  const c = cliff(tge);
  const e = end(tge);
  return (at) => {
    if (at <= c) return 0n;
    if (at >= e) return allocation;
    return (allocation * BigInt(at - c)) / BigInt(e - c);
  };
};

/** Fixed-duration months (e.g. 30.4 days) instead of calendar months. */
export const fixedDurationMonthModel =
  (monthSeconds: number): ScheduleModel =>
  (tge, allocation) => {
    const c = tge + 12 * monthSeconds;
    const e = tge + 48 * monthSeconds;
    return (at) => {
      if (at <= c) return 0n;
      if (at >= e) return allocation;
      return (allocation * BigInt(at - c)) / BigInt(e - c);
    };
  };

/** Calendar boundaries, but releases only in whole periods (steps). */
export const periodicUnlockModel =
  (periodSeconds: number): ScheduleModel =>
  (tge, allocation) => {
    const c = cliff(tge);
    const e = end(tge);
    return (at) => {
      if (at <= c) return 0n;
      if (at >= e) return allocation;
      const stepped = Math.floor((at - c) / periodSeconds) * periodSeconds;
      return (allocation * BigInt(stepped)) / BigInt(e - c);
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
