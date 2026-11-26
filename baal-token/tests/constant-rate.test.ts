import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  constantRateSchedule,
  constantRateVested,
  founderConstantRate,
  maxDiscrepancyBound,
} from '../token/src/constant-rate.ts';
import { addMonthsUtc, adr006ContinuousVested, vestedAmount } from '../token/src/vesting.ts';
import { FOUNDER_PARAMS } from '../token/src/schedule-compat.ts';
import { ALLOCATION, VECTORS } from './constant-rate-vectors.ts';

const utc = (iso: string): number => Date.parse(iso) / 1000;
const authoritative = (tge: number, at: number): bigint =>
  vestedAmount(ALLOCATION, FOUNDER_PARAMS, tge, at);
const legacy = (tge: number, at: number): bigint =>
  adr006ContinuousVested(ALLOCATION, FOUNDER_PARAMS, tge, at);
const DAY = 86_400;

describe('Option A (ADR-013, approved): authoritative constant-rate schedule', () => {
  it('matches the independently generated golden vectors, in both implementations', () => {
    for (const v of VECTORS) {
      const tge = utc(v.tge);
      const s = founderConstantRate(ALLOCATION, tge);
      assert.equal(s.start, v.c, v.tge);
      assert.equal(s.end, v.e, v.tge);
      assert.equal(s.duration, BigInt(v.durationSeconds), v.tge);
      assert.equal(s.perSecond, v.perSecond, v.tge);
      assert.equal(s.remainder, v.remainder, v.tge);
      for (const p of v.points) {
        assert.equal(constantRateVested(s, p.at), p.w, `${v.tge} model ${p.label}`);
        assert.equal(authoritative(tge, p.at), p.w, `${v.tge} calculator ${p.label}`);
        assert.equal(legacy(tge, p.at), p.v, `${v.tge} legacy ${p.label}`);
      }
    }
  });

  it('covers leap years, February 28/29, and 29th, 30th and 31st calendar dates', () => {
    const tges = VECTORS.map((v) => v.tge);
    assert.ok(
      tges.some((t) => t.startsWith('2028-02-29')),
      'leap-day TGE',
    );
    assert.ok(
      tges.some((t) => t.startsWith('2024-02-29')),
      'leap-day TGE, last second of day',
    );
    assert.ok(
      tges.some((t) => t.startsWith('2027-02-28')),
      'February 28 TGE',
    );
    assert.ok(
      tges.some((t) => /-30T/.test(t)),
      '30th',
    );
    assert.ok(
      tges.some((t) => /-31T/.test(t)),
      '31st',
    );
    assert.ok(
      VECTORS.some((v) => v.points.some((p) => p.label === 'feb29')),
      'a 29 February falls inside a vesting window',
    );
  });

  it('covers both possible window lengths: 1095 days and 1096 days', () => {
    const lengths = new Set(VECTORS.map((v) => v.durationSeconds / DAY));
    assert.deepEqual([...lengths].sort(), [1095, 1096]);
  });

  it('no release before c, and none at any earlier second', () => {
    for (const v of VECTORS) {
      const tge = utc(v.tge);
      for (const at of [0, tge - 1, tge, tge + 1, v.c - DAY, v.c - 2, v.c - 1])
        assert.equal(authoritative(tge, at), 0n, `${v.tge} @${at}`);
    }
  });

  it('zero release at exactly c (the formula gives r x 0), and no lump sum at the cliff', () => {
    for (const v of VECTORS) {
      assert.equal(authoritative(utc(v.tge), v.c), 0n, v.tge);
      assert.equal(authoritative(utc(v.tge), v.c + 1), v.perSecond, v.tge);
    }
  });

  it('one-second increments: exactly r per second for the first and last seconds of the window', () => {
    for (const v of VECTORS) {
      const tge = utc(v.tge);
      for (let k = 0; k < 5; k++) {
        assert.equal(authoritative(tge, v.c + k + 1) - authoritative(tge, v.c + k), v.perSecond);
        const at = v.e - 2 - k;
        assert.equal(authoritative(tge, at + 1) - authoritative(tge, at), v.perSecond);
      }
      assert.equal(authoritative(tge, v.c + 1), 1n * v.perSecond);
      assert.equal(authoritative(tge, v.c + 2), 2n * v.perSecond);
    }
  });

  it('at e - 1: r x (D - 1), strictly below the allocation', () => {
    for (const v of VECTORS) {
      const at = authoritative(utc(v.tge), v.e - 1);
      assert.equal(at, v.perSecond * BigInt(v.durationSeconds - 1), v.tge);
      assert.ok(at < ALLOCATION);
    }
  });

  it('at exactly e: the whole allocation, including the final remainder', () => {
    for (const v of VECTORS) {
      const tge = utc(v.tge);
      assert.equal(authoritative(tge, v.e), ALLOCATION, v.tge);
      assert.equal(
        authoritative(tge, v.e) - authoritative(tge, v.e - 1),
        v.perSecond + v.remainder,
        v.tge,
      );
    }
  });

  it('at e + 1 and long after: still exactly the allocation (never more)', () => {
    for (const v of VECTORS)
      for (const d of [1, 2, 3600, 10 * 365 * DAY])
        assert.equal(authoritative(utc(v.tge), v.e + d), ALLOCATION);
  });

  it('final remainder: R is unreleased inside the window and non-zero for every BAAL window', () => {
    for (const v of VECTORS) {
      assert.ok(v.remainder > 0n && v.remainder < BigInt(v.durationSeconds));
      assert.equal(v.perSecond * BigInt(v.durationSeconds) + v.remainder, ALLOCATION);
    }
  });

  it('no over-release: never above the allocation, never decreasing, never above the ideal line', () => {
    for (const v of VECTORS) {
      const tge = utc(v.tge);
      let prev = 0n;
      for (let at = v.c - 7; at <= v.e + 7; at += 9_973) {
        const w = authoritative(tge, at);
        assert.ok(w <= ALLOCATION, `over allocation at ${at}`);
        assert.ok(w >= prev, `decreased at ${at}`);
        if (at > v.c && at < v.e)
          assert.ok(
            w * BigInt(v.durationSeconds) <= ALLOCATION * BigInt(at - v.c),
            `above the ideal continuous line at ${at}`,
          );
        prev = w;
      }
    }
  });

  it('the full allocation is released by e, for every vector', () => {
    for (const v of VECTORS) assert.equal(authoritative(utc(v.tge), v.e), ALLOCATION);
  });

  it('is deterministic: identical timestamps give identical results, in any call order', () => {
    const v = VECTORS[0]!;
    const tge = utc(v.tge);
    const ats = [v.e, v.c + 12_345, v.c, v.e - 1, v.c + 12_345, v.e + 5];
    const first = ats.map((a) => authoritative(tge, a));
    const second = [...ats]
      .reverse()
      .map((a) => authoritative(tge, a))
      .reverse();
    assert.deepEqual(first, second);
    assert.deepEqual(
      first,
      ats.map((a) => constantRateVested(founderConstantRate(ALLOCATION, tge), a)),
    );
  });

  it('the calculator and the stand-alone model agree on a sweep of every vector window', () => {
    for (const v of VECTORS) {
      const tge = utc(v.tge);
      const s = founderConstantRate(ALLOCATION, tge);
      for (let at = v.c - 3; at <= v.e + 3; at += 99_991)
        assert.equal(authoritative(tge, at), constantRateVested(s, at));
    }
  });
});

describe('maximum discrepancy from the superseded ADR-006 formula', () => {
  it('W never exceeds V; the gap is floor(R x (t - c)/D), at most R - 1', () => {
    for (const v of VECTORS) {
      const tge = utc(v.tge);
      const s = founderConstantRate(ALLOCATION, tge);
      const bound = maxDiscrepancyBound(s);
      let worst = 0n;
      for (let at = v.c - 5; at <= v.e + 5; at += 9_973) {
        const w = authoritative(tge, at);
        const ref = legacy(tge, at);
        assert.ok(w <= ref, `W exceeds V at ${at}`);
        const gap = ref - w;
        if (at > v.c && at < v.e)
          assert.equal(gap, (s.remainder * BigInt(at - v.c)) / s.duration, `gap at ${at}`);
        if (gap > worst) worst = gap;
      }
      assert.ok(worst <= bound, `${v.tge}: ${worst} > ${bound}`);
      assert.equal(legacy(tge, v.e - 1) - authoritative(tge, v.e - 1), bound);
      assert.equal(legacy(tge, v.e) - authoritative(tge, v.e), 0n);
    }
  });

  it('exact maxima: 55,910,399 base units (1096-day) and 17,807,999 (1095-day)', () => {
    const long = VECTORS.find((v) => v.durationSeconds === 1096 * DAY)!;
    const short = VECTORS.find((v) => v.durationSeconds === 1095 * DAY)!;
    assert.equal(
      maxDiscrepancyBound(constantRateSchedule(ALLOCATION, long.c, long.e)),
      55_910_399n,
    );
    assert.equal(
      maxDiscrepancyBound(constantRateSchedule(ALLOCATION, short.c, short.e)),
      17_807_999n,
    );
  });

  it('over every TGE midnight from 2026 to 2040 the bound stays below 0.0560 BAAL and below D', () => {
    const start = utc('2026-01-01T00:00:00Z');
    let worst = 0n;
    for (let d = 0; d < 365 * 14; d++) {
      const s = founderConstantRate(ALLOCATION, start + d * DAY);
      const days = s.duration / BigInt(DAY);
      assert.ok(days === 1095n || days === 1096n, `window ${days} days`);
      const b = maxDiscrepancyBound(s);
      assert.ok(b < s.duration);
      if (b > worst) worst = b;
    }
    assert.equal(worst, 55_910_399n);
  });

  it('is exactly equal to ADR-006 only when D divides A, which never happens for 36 calendar months', () => {
    for (const d of [1095n, 1096n]) assert.notEqual(ALLOCATION % (d * 86_400n), 0n);
    const exact = constantRateSchedule(1_000n, 0, 10);
    assert.equal(exact.remainder, 0n);
    assert.equal(maxDiscrepancyBound(exact), 0n);
  });
});

describe('Option A model: inputs and invariants', () => {
  it('every value fits in a u64', () => {
    const v = VECTORS[0]!;
    const s = constantRateSchedule(ALLOCATION, v.c, v.e);
    for (let at = v.c - 3; at <= v.e + 3; at += 100_003)
      assert.ok(constantRateVested(s, at) <= 2n ** 64n - 1n);
    assert.ok(s.perSecond * s.duration <= 2n ** 64n - 1n);
  });

  it('rejects malformed inputs', () => {
    assert.throws(() => constantRateSchedule(-1n, 1, 2), RangeError);
    assert.throws(() => constantRateSchedule(1n, 5, 5), RangeError);
    assert.throws(() => constantRateSchedule(1n, 5, 4), RangeError);
    assert.throws(() => constantRateSchedule(1n, 1.5, 4), RangeError);
    const s = constantRateSchedule(10n, 1, 5);
    assert.throws(() => constantRateVested(s, -1), RangeError);
  });

  it('hand-checkable: A=10, c=0, e=3 gives 3, 6, 10, 10 (rate 3, remainder 1 at e)', () => {
    const s = constantRateSchedule(10n, 0, 3);
    assert.deepEqual(
      [1, 2, 3, 4].map((t) => constantRateVested(s, t)),
      [3n, 6n, 10n, 10n],
    );
  });

  it('the cliff and end boundaries are calendar-derived once, offline', () => {
    const tge = utc('2028-02-29T00:00:00Z');
    const s = founderConstantRate(ALLOCATION, tge);
    assert.equal(s.start, addMonthsUtc(tge, 12));
    assert.equal(s.end, addMonthsUtc(tge, 48));
  });
});
