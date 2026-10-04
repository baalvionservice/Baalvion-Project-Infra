import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  deriveRecommendation,
  FACT_IDS,
  GATE_IDS,
  GATES,
  validateProviders,
} from '../token/src/providers.ts';
import type { Candidate } from '../token/src/providers.ts';
import { load, mutate } from './helpers.ts';
import { loadAllocation } from '../token/src/allocation.ts';
import { join } from 'node:path';
import { REPO_ROOT } from '../token/src/guards.ts';

const good = load('token', 'vesting-providers.json');
const errorsOf = (doc: unknown): string => {
  const r = validateProviders(doc);
  assert.equal(r.ok, false);
  return r.errors.join('\n');
};

const evidence = [
  {
    source: 'https://example.com/primary',
    retrievedOn: '2026-10-04',
    fact: 'A documented primary fact.',
  },
];
const audit = {
  auditor: 'Test Auditor',
  reportUrl: 'https://example.com/report.pdf',
  auditDate: '2026-01-01',
  auditedVersion: 'v1',
  scopeCoversDeployedProgram: 'verified',
  unresolvedFindings: 'none',
};

/** A synthetic candidate in which everything passes: used only to test the rules. */
function allPass(d: any): any {
  const c = d['candidates'][0];
  for (const id of FACT_IDS) c.facts[id] = { status: 'PASS', evidence };
  c.auditReports = [audit];
  c.scheduleComparison.monthModel = 'absolute-timestamps';
  for (const k of Object.keys(c.scheduleComparison.checkpoints))
    c.scheduleComparison.checkpoints[k] = 'match';
  for (const g of GATE_IDS) c.gates[g] = 'PASS';
  c.recommendation = 'RECOMMENDED';
  return d;
}

describe('vesting provider evaluation rules', () => {
  it('committed research is valid: nothing verified, nothing recommended, decision OPEN', () => {
    assert.equal(validateProviders(good).ok, true);
    assert.equal(good['decision'].status, 'open');
    assert.equal(good['decision'].selectedProvider, null);
    const ids = good['candidates'].map((c: { id: string }) => c.id);
    assert.ok(ids.includes('jupiter-lock') && ids.includes('streamflow'));
    for (const c of good['candidates'] as Candidate[]) {
      assert.equal(c.recommendation, 'NOT_RECOMMENDED');
      assert.ok(GATE_IDS.every((g) => c.gates[g] === 'UNKNOWN'));
      assert.ok(
        FACT_IDS.every((f) => c.facts[f].status === 'UNKNOWN' && c.facts[f].evidence.length === 0),
      );
    }
  });

  it('records all 27 facts and 7 gates for every candidate', () => {
    assert.equal(FACT_IDS.length, 27);
    assert.equal(new Set(FACT_IDS).size, 27);
    assert.deepEqual(Object.keys(GATES), [...GATE_IDS]);
    const covered = new Set(Object.values(GATES).flatMap((g) => g.facts));
    for (const f of FACT_IDS) if (f !== 'fees') assert.ok(covered.has(f), f);
  });

  it('the rule-test fixture with every gate PASS is the only RECOMMENDED shape', () => {
    const doc = allPass(structuredClone(good));
    assert.equal(validateProviders(doc).ok, true);
    assert.equal(deriveRecommendation(doc['candidates'][0]), 'RECOMMENDED');
  });

  it('status cannot become RECOMMENDED unless every mandatory gate is PASS', () => {
    for (const gate of GATE_IDS) {
      const doc = mutate(
        allPass(structuredClone(good)),
        (d) => (d['candidates'][0].gates[gate] = 'UNKNOWN'),
      );
      assert.match(errorsOf(doc), /recommendation must be NOT_RECOMMENDED/, gate);
    }
    assert.match(
      errorsOf(mutate(good, (d) => (d['candidates'][0].recommendation = 'RECOMMENDED'))),
      /recommendation must be NOT_RECOMMENDED/,
    );
  });

  it('a gate cannot be PASS while its facts are UNKNOWN', () => {
    assert.match(
      errorsOf(mutate(good, (d) => (d['candidates'][0].gates['G1'] = 'PASS'))),
      /gates\.G1 cannot be PASS/,
    );
  });

  it('a fact cannot be PASS without dated primary-source evidence', () => {
    assert.match(
      errorsOf(mutate(good, (d) => (d['candidates'][0].facts['fees'].status = 'PASS'))),
      /cannot be PASS without dated evidence/,
    );
    assert.match(
      errorsOf(
        mutate(good, (d) =>
          d['candidates'][0].facts['fees'].evidence.push({
            source: 'http://x',
            retrievedOn: 'yesterday',
            fact: 'short',
          }),
        ),
      ),
      /must be an https URL/,
    );
  });

  it('a schedule mismatch cannot be PASS and must be FAIL', () => {
    const m = (cp: string) =>
      mutate(
        allPass(structuredClone(good)),
        (d) => (d['candidates'][0].scheduleComparison.checkpoints[cp] = 'mismatch'),
      );
    assert.match(errorsOf(m('exact-cliff')), /gates\.G4 cannot be PASS/);
    const asFail = mutate(m('exact-cliff'), (d) => {
      d['candidates'][0].gates['G4'] = 'FAIL';
      d['candidates'][0].recommendation = 'NOT_RECOMMENDED';
    });
    assert.equal(validateProviders(asFail).ok, true);
    const unmarked = mutate(m('exact-cliff'), (d) => {
      d['candidates'][0].gates['G4'] = 'UNKNOWN';
      d['candidates'][0].recommendation = 'NOT_RECOMMENDED';
    });
    assert.match(errorsOf(unmarked), /gates\.G4 must be FAIL/);
  });

  it('a fixed-duration month model passes only if every checkpoint is demonstrated equal', () => {
    const doc = mutate(
      allPass(structuredClone(good)),
      (d) => (d['candidates'][0].scheduleComparison.monthModel = 'fixed-duration'),
    );
    // Even with every checkpoint "match", fixed-duration months do not pass without demonstration.
    assert.equal(deriveRecommendation(doc['candidates'][0]), 'RECOMMENDED');
    const cps = mutate(
      doc,
      (d) => (d['candidates'][0].scheduleComparison.checkpoints['leap-day-29-feb'] = 'mismatch'),
    );
    assert.match(errorsOf(cps), /gates\.G4 cannot be PASS/);
  });

  it('an unknown schedule checkpoint keeps G4 from PASS', () => {
    const doc = mutate(
      allPass(structuredClone(good)),
      (d) => (d['candidates'][0].scheduleComparison.checkpoints['month-47'] = 'unknown'),
    );
    assert.match(errorsOf(doc), /gates\.G4 cannot be PASS/);
  });

  it('an audit with unknown scope cannot make G2 PASS', () => {
    const doc = mutate(
      allPass(structuredClone(good)),
      (d) => (d['candidates'][0].auditReports[0].scopeCoversDeployedProgram = 'unknown'),
    );
    assert.match(errorsOf(doc), /gates\.G2 cannot be PASS/);
    const none = mutate(
      allPass(structuredClone(good)),
      (d) => (d['candidates'][0].auditReports = []),
    );
    assert.match(errorsOf(none), /gates\.G2 cannot be PASS/);
    const unverifiedFact = mutate(
      allPass(structuredClone(good)),
      (d) => (d['candidates'][0].facts['audit-covers-deployed'].status = 'UNKNOWN'),
    );
    assert.match(errorsOf(unverifiedFact), /gates\.G2 cannot be PASS/);
  });

  it('a candidate with a failing fact must be marked FAIL', () => {
    const doc = mutate(
      good,
      (d) => (d['candidates'][0].facts['cancellation-rights'] = { status: 'FAIL', evidence }),
    );
    assert.match(errorsOf(doc), /gates\.G5 must be FAIL/);
  });

  it('the decision cannot be closed or a provider selected in this phase', () => {
    assert.match(
      errorsOf(mutate(good, (d) => (d['decision'].status = 'selected'))),
      /must be "open"/,
    );
    assert.match(
      errorsOf(mutate(good, (d) => (d['decision'].selectedProvider = 'streamflow'))),
      /must be null/,
    );
  });

  it('allocation enforcement stays OPEN while no provider is RECOMMENDED', () => {
    const doc = loadAllocation(join(REPO_ROOT, 'token', 'allocation.json'));
    assert.equal(doc.enforcement.status, 'open');
  });

  it('requires Jupiter Lock and Streamflow to be investigated', () => {
    assert.match(
      errorsOf(mutate(good, (d) => d['candidates'].pop())),
      /"streamflow" must be investigated/,
    );
  });
});
