import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  constantRateSchedule,
  constantRateVested,
  founderConstantRate,
  maxDiscrepancyBound,
} from '../token/src/constant-rate.ts';
import { vestedAmount } from '../token/src/vesting.ts';
import { FOUNDER_PARAMS } from '../token/src/schedule-compat.ts';
import { ALLOCATION, VECTORS } from './constant-rate-vectors.ts';

const utc = (iso: string): number => Date.parse(iso) / 1000;

describe('Option A (ADR-013): constant-rate schedule, remainder at e', () => {
  it('matches the independently generated golden vectors', () => {
    for (const v of VECTORS) {
      const tge = utc(v.tge);
      const s = founderConstantRate(ALLOCATION, tge);
      assert.equal(s.start, v.c, v.tge);
      assert.equal(s.end, v.e, v.tge);
      assert.equal(s.duration, BigInt(v.durationSeconds), v.tge);
      assert.equal(s.perSecond, v.perSecond, v.tge);
      assert.equal(s.remainder, v.remainder, v.tge);
      for (const p of v.points) {
        assert.equal(constantRateVested(s, p.at), p.w, `${v.tge} W ${p.label}`);
        assert.equal(
          vestedAmount(ALLOCATION, FOUNDER_PARAMS, tge, p.at),
          p.v,
          `${v.tge} V ${p.label}`,
        );
      }
    }
  });

  it('covers leap years, February, and 29th/30th/31st TGE dates', () => {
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
      'February TGE',
    );
    assert.ok(
      tges.some((t) => t.startsWith('2026-08-30')),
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
    assert.ok(
      VECTORS.some((v) => v.durationSeconds === 1095 * 86_400) &&
        VECTORS.some((v) => v.durationSeconds === 1096 * 86_400),
      'both possible window lengths (1095 and 1096 days)',
    );
  });

  it('boundary behaviour: nothing before c or at c, one rate unit at c+1, all of A at e', () => {
    for (const v of VECTORS) {
      const s = constantRateSchedule(ALLOCATION, v.c, v.e);
      assert.equal(constantRateVested(s, 0), 0n);
      assert.equal(constantRateVested(s, v.c - 1), 0n);
      assert.equal(constantRateVested(s, v.c), 0n);
      assert.equal(constantRateVested(s, v.c + 1), s.perSecond);
      assert.equal(constantRateVested(s, v.e - 1), s.perSecond * (s.duration - 1n));
      assert.equal(constantRateVested(s, v.e), ALLOCATION);
      assert.equal(constantRateVested(s, v.e + 1), ALLOCATION);
      assert.equal(constantRateVested(s, v.e + 10 ** 9), ALLOCATION);
    }
  });

  it('the last second releases the rate plus the whole remainder', () => {
    for (const v of VECTORS) {
      const s = constantRateSchedule(ALLOCATION, v.c, v.e);
      assert.equal(
        constantRateVested(s, v.e) - constantRateVested(s, v.e - 1),
        s.perSecond + s.remainder,
      );
    }
  });

  it('never exceeds the ADR-006 reference, and the gap is floor(R*s/D) and at most R-1', () => {
    for (const v of VECTORS) {
      const tge = utc(v.tge);
      const s = founderConstantRate(ALLOCATION, tge);
      const bound = maxDiscrepancyBound(s);
      let worst = 0n;
      const step = 9_973; // prime stride: sampled sweep across the whole window
      for (let at = v.c - 5; at <= v.e + 5; at += step) {
        const w = constantRateVested(s, at);
        const ref = vestedAmount(ALLOCATION, FOUNDER_PARAMS, tge, at);
        assert.ok(w <= ref, `W exceeds V at ${at}`);
        const gap = ref - w;
        if (at > v.c && at < v.e)
          assert.equal(gap, (s.remainder * BigInt(at - v.c)) / s.duration, `gap formula at ${at}`);
        if (gap > worst) worst = gap;
      }
      assert.ok(worst <= bound, `${v.tge}: ${worst} > ${bound}`);
      // The extreme is reached one second before e.
      const lastGap =
        vestedAmount(ALLOCATION, FOUNDER_PARAMS, tge, v.e - 1) - constantRateVested(s, v.e - 1);
      assert.equal(lastGap, bound);
    }
  });

  it('maximum discrepancy is under 0.0560 BAAL (1096-day window) and 0.0179 BAAL (1095-day window)', () => {
    const long = VECTORS.find((v) => v.durationSeconds === 1096 * 86_400)!;
    const short = VECTORS.find((v) => v.durationSeconds === 1095 * 86_400)!;
    assert.equal(
      maxDiscrepancyBound(constantRateSchedule(ALLOCATION, long.c, long.e)),
      55_910_399n,
    );
    assert.equal(
      maxDiscrepancyBound(constantRateSchedule(ALLOCATION, short.c, short.e)),
      17_807_999n,
    );
  });

  it('is exactly equal to ADR-006 only when D divides A, which never happens for 36 calendar months', () => {
    for (const d of [1095n, 1096n]) assert.notEqual(ALLOCATION % (d * 86_400n), 0n);
    const exact = constantRateSchedule(1_000n, 0, 10);
    assert.equal(exact.remainder, 0n);
    assert.equal(maxDiscrepancyBound(exact), 0n);
  });

  it('is monotonic, and every value fits in a u64', () => {
    const v = VECTORS[0]!;
    const s = constantRateSchedule(ALLOCATION, v.c, v.e);
    let prev = 0n;
    for (let at = v.c - 3; at <= v.e + 3; at += 100_003) {
      const w = constantRateVested(s, at);
      assert.ok(w >= prev);
      assert.ok(w <= 2n ** 64n - 1n);
      prev = w;
    }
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

  it('small hand-checkable case: A=10, c=0, e=3 gives 3,6,10 (rate 3, remainder 1 at e)', () => {
    const s = constantRateSchedule(10n, 0, 3);
    assert.deepEqual(
      [1, 2, 3, 4].map((t) => constantRateVested(s, t)),
      [3n, 6n, 10n, 10n],
    );
    // ADR-006 would give floor(10/3)=3, floor(20/3)=6, 10.
  });
});
