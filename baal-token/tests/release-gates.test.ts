import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';
import { loadAllocation } from '../token/src/allocation.ts';
import { validateEvents } from '../token/src/events.ts';
import { REPO_ROOT } from '../token/src/guards.ts';
import { tgeBlockers } from '../token/src/release-gates.ts';
import type { ProvidersDocument } from '../token/src/providers.ts';
import {
  compareModel,
  constantRateIsExact,
  constantStepModel,
  maxDeviation,
  probeTable,
  PHASE4_PROBES,
  SCENARIOS,
} from '../token/src/schedule-compat.ts';
import { load, mutate } from './helpers.ts';

const A = 150_000_000_000_000_000n;
const providers = load('token', 'vesting-providers.json') as ProvidersDocument;
const events = load('token', 'events.json');
const allocation = loadAllocation(join(REPO_ROOT, 'token', 'allocation.json'));

describe('release gates: nothing is launch-ready', () => {
  it('the TGE is blocked while no provider qualifies and enforcement is open', () => {
    const b = tgeBlockers(providers, allocation.enforcement.status, false);
    assert.ok(b.length >= 3, b.join('; '));
    assert.ok(b.includes('no vesting provider is RECOMMENDED'));
  });

  it('declaring a TGE event as occurred is rejected while prerequisites are unresolved', () => {
    for (const id of ['token-generation', 'allocation-vesting-initialization']) {
      const doc = mutate(events, (d) => {
        d['events'].find((e: { id: string }) => e.id === id).status = 'occurred';
      });
      const r = validateEvents(doc);
      assert.equal(r.ok, false, id);
      assert.match(r.errors.join('\n'), /must be "not-occurred"/);
    }
  });

  it('an UNKNOWN or FAILed provider cannot be flipped to selected or RECOMMENDED', () => {
    const blockedWithFlip = mutate(providers, (d) => {
      d['candidates'][0].recommendation = 'RECOMMENDED';
      d['decision'].selectedProvider = d['candidates'][0].id;
    }) as ProvidersDocument;
    // The gate function reads the claim, but the validator is what rejects it (providers.test.ts);
    // here we assert the claim would at least still report enforcement as open.
    assert.equal(allocation.enforcement.status, 'open');
    assert.ok(
      tgeBlockers(blockedWithFlip, 'open', false).some((x) => /enforcement is open/.test(x)),
    );
  });

  it('the project states production deployment remains blocked, with no launch promise', () => {
    assert.match(providers.decision.note, /Production deployment remains blocked/);
    assert.doesNotMatch(providers.decision.note, /can now launch|launch date|will launch/i);
  });
});

describe('constant-step vesting can never equal the BAAL formula', () => {
  it('(e - c) never divides the founder allocation, for any TGE over six years of daily dates', () => {
    const start = Date.parse('2026-01-01T00:00:00Z') / 1000;
    for (let day = 0; day < 6 * 366; day++) {
      assert.equal(constantRateIsExact(A, start + day * 86_400), false, String(day));
    }
    for (const s of SCENARIOS) assert.equal(constantRateIsExact(A, s.tge), false, s.id);
  });

  it('the best 1-second staircase (remainder released at e) still misses 7 of 12 oracle checkpoints', () => {
    const results = compareModel(constantStepModel(1, 'second-escrow'), A);
    assert.equal(results.filter((r) => !r.match).length, 7);
  });

  it('its error is small but non-zero: under 1e8 base units (0.1 BAAL), never exactly zero', () => {
    const dev = maxDeviation(constantStepModel(1, 'second-escrow'), A, SCENARIOS[0]!.tge);
    assert.ok(dev > 0n);
    assert.ok(dev < 100_000_000n, String(dev));
  });

  it('leaving the remainder unreleased fails the final timestamp as well', () => {
    const failing = compareModel(constantStepModel(1, 'stranded'), A)
      .filter((r) => !r.match)
      .map((r) => r.id);
    assert.ok(failing.includes('final-vesting-timestamp'));
  });

  it('the Phase 4 probe set has the twelve requested instants and the exact boundary cases', () => {
    assert.equal(PHASE4_PROBES.length, 12);
    const tge = SCENARIOS[0]!.tge;
    const table = Object.fromEntries(
      probeTable(constantStepModel(1, 'second-escrow'), A, tge).map((r) => [r.id, r]),
    );
    assert.equal(table['c-1s']!.reference, 0n);
    assert.equal(table['c']!.reference, 0n);
    assert.ok(table['c+1s']!.reference > 0n);
    assert.equal(table['e']!.reference, A);
    assert.equal(table['c+30d']!.match, false);
    assert.equal(table['c+31d']!.match, false);
    assert.equal(table['c+90d']!.match, false);
    assert.equal(table['c+36mo (=e)']!.candidate, A);
    for (const r of Object.values(table)) assert.ok(r.candidate <= A, r.id);
  });
});
