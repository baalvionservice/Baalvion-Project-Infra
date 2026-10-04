import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../token/src/guards.ts';
import { loadAllocation } from '../token/src/allocation.ts';
import type { ProvidersDocument } from '../token/src/providers.ts';
import { GATE_IDS } from '../token/src/providers.ts';
import { load } from './helpers.ts';

const adrDir = join(REPO_ROOT, 'docs', '01-architecture', 'adr');
const read = (f: string): string => readFileSync(join(adrDir, f), 'utf8');
const adr13 = read('ADR-013-vesting-decision-options.md');

describe('ADR-013: vesting decision options', () => {
  it('is Accepted for Option A only, selects no provider, and keeps enforcement OPEN', () => {
    assert.match(adr13, /\*\*Status:\*\* \*\*Accepted for Option A\*\*/);
    assert.match(adr13, /Provider selection remains OPEN/);
    assert.match(adr13, /Option B .*is required before production/s);
    assert.match(adr13, /not identical/);
    assert.match(
      read('ADR-008-vesting-enforcement-decision-framework.md'),
      /remains OPEN until an actual enforcement mechanism passes every gate/,
    );
    const providers = load('token', 'vesting-providers.json') as ProvidersDocument;
    assert.equal(providers.decision.status, 'open');
    assert.equal(providers.decision.selectedProvider, null);
    const alloc = loadAllocation(join(REPO_ROOT, 'token', 'allocation.json'));
    assert.equal(alloc.enforcement.status, 'open');
  });

  it('compares A, B and C on all 15 required criteria', () => {
    const rows = [...adr13.matchAll(/^\| (\d{1,2}) +\| /gm)].map((m) => Number(m[1]));
    assert.deepEqual(
      rows,
      Array.from({ length: 15 }, (_, i) => i + 1),
    );
    for (const topic of [
      'Exact mathematical behaviour',
      'Compatibility with BAAL founder spec',
      'Continuous or staircase',
      'Maximum rounding discrepancy',
      'Security and trust assumptions',
      'Upgrade / admin authority',
      'Cancellation / seizure powers',
      'Audit requirements',
      'Operational complexity',
      'Estimated implementation timeline',
      'Estimated audit cost',
      'Production risks',
      'Migration / recovery',
      'Requires changing ADR-004 / ADR-008',
      'Exact acceptance criteria',
    ])
      assert.ok(adr13.includes(topic), topic);
  });

  it('invents no prices or durations: cost and timeline are UNKNOWN', () => {
    const row = (n: number): string =>
      adr13.split('\n').find((l) => new RegExp(`^\\| ${n} +\\|`).test(l)) ?? '';
    for (const n of [10, 11]) {
      const line = row(n);
      assert.match(line, /UNKNOWN/, `row ${n}`);
      assert.doesNotMatch(line, /[$€£]|\bUSD\b|\d+\s*(weeks?|months?|days?|k\b)/i, `row ${n}`);
    }
    assert.doesNotMatch(adr13, /[$€£]\s?\d|\bUSD\b/);
  });

  it('defines Option A completely', () => {
    for (const s of [
      'r = floor(A / D)',
      'W(t) = r x (t - c)',
      'W(t) = A',
      'Before `c`',
      'At exactly `c`',
      'At exactly `e`',
      'Remainder handling',
      'Discrepancy vs `V(t)`',
      'tests/constant-rate-vectors.ts',
    ])
      assert.ok(adr13.includes(s), s);
  });

  it('specifies Option B security requirements and Option C gates', () => {
    for (const s of [
      'No unauthorized minting',
      'No arbitrary seizure',
      'Beneficiary authorization',
      'Schedule immutability',
      'Authority model',
      'Upgrade policy',
      'Emergency behavior',
      'Deterministic accounting',
      'Independent audit',
      'Source-to-binary verification',
      'Devnet rehearsal',
      'Mainnet release gates',
    ])
      assert.ok(adr13.includes(`| ${s}`), s);
    for (const g of GATE_IDS) assert.ok(adr13.includes(`(${g}`) || adr13.includes(`${g})`), g);
    for (const s of [
      'Deployed program identified',
      'Source-to-binary verification',
      'Audit of the exact version',
      'Classified upgrade authority',
      'Cancellation/seizure verified',
      'Public verifiability',
      'Exact BAAL schedule',
      'No unresolved critical blocker',
    ])
      assert.ok(adr13.includes(s), s);
  });

  it('does not weaken any gate: the oracle compares against Option A and the superseded formula is never a reference', () => {
    const compat = readFileSync(join(REPO_ROOT, 'token', 'src', 'schedule-compat.ts'), 'utf8');
    assert.match(
      compat,
      /authoritative schedule: ADR-013 Option A\. \*\/\s*export function referenceVested[\s\S]*?vestedAmount\(allocation, FOUNDER_PARAMS/,
    );
    assert.match(compat, /superseded ADR-006 continuous formula; never used as a gate reference/);
    const gates = readFileSync(join(REPO_ROOT, 'token', 'src', 'providers.ts'), 'utf8');
    assert.match(gates, /GATE_IDS = \['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'\]/);
  });

  it('ADR-004, ADR-006 and ADR-008 link to ADR-013 and agree: Option A decided, enforcement open', () => {
    for (const f of [
      'ADR-004-no-custom-program-v1.md',
      'ADR-006-founder-vesting-interpretation.md',
      'ADR-008-vesting-enforcement-decision-framework.md',
    ])
      assert.match(read(f), /ADR-013-vesting-decision-options\.md/, f);
    const adr8 = read('ADR-008-vesting-enforcement-decision-framework.md');
    assert.match(adr8, /remains OPEN until an actual enforcement mechanism passes every gate/);
    assert.match(adr8, /Option B is required before production/);
    assert.match(adr8, /UNKNOWN is not PASS/);
    const adr4 = read('ADR-004-no-custom-program-v1.md');
    assert.match(adr4, /No custom program is written or authorised/);
    assert.match(adr4, /required before production if no existing provider passes every gate/);
    const adr6 = read('ADR-006-founder-vesting-interpretation.md');
    assert.match(adr6, /superseded by \[ADR-013\]/);
    assert.match(adr6, /NOT identical to the continuous formula/);
  });

  it('the vesting docs and website state the schedule is not identical to the continuous formula', () => {
    const vesting = readFileSync(join(REPO_ROOT, 'docs', '03-tokenomics', 'vesting.md'), 'utf8');
    assert.match(vesting, /constant-rate-with-final-remainder schedule/);
    assert.match(vesting, /not identical to the previous continuous formula/);
    assert.match(vesting, /W\(t\) = r \* \(t - c\)/);
  });

  it('the allocation record uses the Option A release shape and keeps enforcement open', () => {
    const alloc = loadAllocation(join(REPO_ROOT, 'token', 'allocation.json'));
    const founder = alloc.allocations.find((a) => a.id === 'founder-team')!;
    assert.equal(
      (founder.vesting as { releaseShape: string }).releaseShape,
      'zero-before-cliff-then-constant-rate-with-final-remainder',
    );
    assert.equal(alloc.enforcement.status, 'open');
  });

  it('the provider evaluation uses the correct reference window (1096 days)', () => {
    const doc = readFileSync(
      join(REPO_ROOT, 'docs', '05-treasury', 'vesting-provider-evaluation.md'),
      'utf8',
    );
    assert.match(doc, /94,694,400 s/);
    assert.doesNotMatch(doc, /94,608,000/);
  });
});
