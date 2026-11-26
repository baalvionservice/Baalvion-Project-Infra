import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  absoluteConstantRateModel,
  CHECKPOINT_IDS,
  compareModel,
  fixedDurationMonthModel,
  isFullMatch,
  lumpSumAtCliffModel,
  periodicUnlockModel,
  SCENARIOS,
  THIRTY_POINT_FOUR_DAYS_SECONDS,
} from '../token/src/schedule-compat.ts';

const A = 150_000_000_000_000_000n;
const failing = (model: Parameters<typeof compareModel>[0]): string[] =>
  compareModel(model, A)
    .filter((r) => !r.match)
    .map((r) => r.id);

describe('schedule compatibility oracle', () => {
  it('covers exactly the twelve required checkpoints', () => {
    assert.deepEqual(
      SCENARIOS.map((s) => s.id),
      [...CHECKPOINT_IDS],
    );
    assert.equal(CHECKPOINT_IDS.length, 12);
  });

  it('reference values at the cliff boundary: zero before and at, positive after', () => {
    const r = Object.fromEntries(compareModel(absoluteConstantRateModel, A).map((x) => [x.id, x]));
    assert.equal(r['tge']!.reference, 0n);
    assert.equal(r['one-second-before-cliff']!.reference, 0n);
    assert.equal(r['exact-cliff']!.reference, 0n);
    assert.ok(r['one-second-after-cliff']!.reference > 0n);
    assert.equal(r['final-vesting-timestamp']!.reference, A);
  });

  it('absolute calendar-derived timestamps with per-second floor release match at every checkpoint', () => {
    assert.equal(isFullMatch(compareModel(absoluteConstantRateModel, A)), true);
  });

  it('a fixed 30.4-day month is a mismatch and is detected', () => {
    const bad = failing(fixedDurationMonthModel(THIRTY_POINT_FOUR_DAYS_SECONDS));
    assert.ok(bad.length > 0);
    assert.ok(bad.includes('final-vesting-timestamp') || bad.includes('exact-cliff'));
    assert.equal(
      isFullMatch(compareModel(fixedDurationMonthModel(THIRTY_POINT_FOUR_DAYS_SECONDS), A)),
      false,
    );
  });

  it('a fixed 30-day month is a mismatch', () => {
    assert.equal(isFullMatch(compareModel(fixedDurationMonthModel(30 * 86400), A)), false);
  });

  it('stepped (periodic) release is a mismatch one second after the cliff', () => {
    for (const period of [60, 3600, 86_400]) {
      assert.ok(
        failing(periodicUnlockModel(period)).includes('one-second-after-cliff'),
        String(period),
      );
    }
  });

  it('a lump sum at the cliff is a mismatch at the exact cliff', () => {
    assert.ok(failing(lumpSumAtCliffModel(1000n)).includes('exact-cliff'));
  });

  it('calendar edge scenarios use the intended dates', () => {
    const at = (id: string) => {
      const s = SCENARIOS.find((x) => x.id === id)!;
      return new Date(s.at(s.tge) * 1000).toISOString();
    };
    assert.equal(at('leap-day-29-feb'), '2030-02-28T00:00:00.000Z');
    assert.equal(at('thirtieth-august'), '2028-02-29T00:00:00.000Z');
    assert.equal(at('thirty-day-month'), '2027-05-01T00:00:00.000Z');
    assert.equal(at('thirty-one-day-month'), '2027-04-01T00:00:00.000Z');
  });
});
