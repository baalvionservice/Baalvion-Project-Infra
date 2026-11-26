import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { loadAllocation } from '../token/src/allocation.ts';
import {
  loadOptions,
  model,
  renderOptionsMarkdown,
  unlockedBps,
} from '../token/src/circulation.ts';
import { REPO_ROOT } from '../token/src/guards.ts';

describe('vesting schedule options (decision support, not decisions)', () => {
  const file = loadOptions(REPO_ROOT);
  const alloc = loadAllocation(join(REPO_ROOT, 'token', 'allocation.json'));

  it('is labelled as options, and the allocation file still marks the six schedules TBD', () => {
    assert.equal(file.status, 'OPTIONS-NOT-APPROVED');
    const tbd = alloc.allocations.filter((a) => a.vesting.status === 'tbd').map((a) => a.id);
    assert.equal(tbd.length, 6);
    assert.ok(!tbd.includes('founder-team'));
  });

  it('every option covers every allocation and keeps the approved founder schedule', () => {
    for (const o of file.options) {
      for (const a of alloc.allocations) assert.ok(o.schedules[a.id], `${o.id}: ${a.id}`);
      assert.deepEqual(o.schedules['founder-team'], { cliffMonths: 12, linearMonths: 36 }, o.id);
    }
  });

  it('unlock arithmetic: zero before the cliff, linear after, all by the end', () => {
    const s = { cliffMonths: 12, linearMonths: 36 };
    assert.equal(unlockedBps(s, 0), 0n);
    assert.equal(unlockedBps(s, 12), 0n);
    assert.equal(unlockedBps(s, 30), 5000n);
    assert.equal(unlockedBps(s, 48), 10000n);
    assert.equal(unlockedBps(s, 120), 10000n);
    assert.equal(unlockedBps({ cliffMonths: 0, linearMonths: 0 }, 0), 10000n);
  });

  it('every option reaches exactly 100% of supply and never decreases', () => {
    for (const o of file.options) {
      const rows = model(
        REPO_ROOT,
        o,
        Array.from({ length: 61 }, (_, i) => i),
      );
      assert.equal(rows[60]?.totalBps, 10000, o.id);
      for (let i = 1; i < rows.length; i++) {
        assert.ok(
          (rows[i]?.totalBps ?? 0) >= (rows[i - 1]?.totalBps ?? 0),
          `${o.id} month ${String(i)}`,
        );
      }
    }
  });

  it("today's specification leaves exactly the founder allocation locked at month 0", () => {
    const today = file.options.find((o) => o.id === 'today-no-locks');
    assert.ok(today);
    const m0 = model(REPO_ROOT, today, [0])[0];
    assert.ok(m0);
    assert.equal(m0.totalBps, 8500);
    assert.equal(m0.founderBps, 0);
  });

  it('the generated document matches the generator (no drift)', () => {
    assert.equal(
      readFileSync(join(REPO_ROOT, 'docs', '03-tokenomics', 'schedule-options.md'), 'utf8'),
      renderOptionsMarkdown(REPO_ROOT),
    );
  });
});
