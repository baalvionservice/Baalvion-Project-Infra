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
import {
  compareModel,
  constantStepModel,
  periodicUnlockModel,
} from '../token/src/schedule-compat.ts';
import type { ScheduleModel } from '../token/src/schedule-compat.ts';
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
    title: 'Example primary source',
    published: '2026-01-01',
    retrievedOn: '2026-10-04',
    fact: 'A documented primary fact.',
    sufficientForPass: true,
  },
];
const audit = {
  auditor: 'Test Auditor',
  reportUrl: 'https://example.com/report.pdf',
  auditDate: '2026-01-01',
  auditedVersion: 'v1',
  scopeBasis:
    'Report page 3 names commit 4560ddc52077673f80ee9af0542a3747fcf899c9, the deployed build.',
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
  it('committed research is valid, verified online, decision OPEN, nothing recommended', () => {
    assert.equal(validateProviders(good).ok, true);
    assert.equal(good['decision'].status, 'open');
    assert.equal(good['decision'].selectedProvider, null);
    const ids = good['candidates'].map((c: { id: string }) => c.id);
    for (const required of ['jupiter-lock', 'streamflow', 'bonfida-token-vesting'])
      assert.ok(ids.includes(required), required);
    for (const c of good['candidates'] as Candidate[]) {
      assert.equal(c.researchStatus, 'verified-online');
      assert.equal(c.recommendation, 'NOT_RECOMMENDED');
      assert.ok(GATE_IDS.some((g) => c.gates[g] !== 'PASS'));
    }
  });

  it('every committed PASS or FAIL fact cites dated https evidence', () => {
    for (const c of good['candidates'] as Candidate[]) {
      for (const f of FACT_IDS) {
        const rec = c.facts[f];
        if (rec.status === 'UNKNOWN') continue;
        assert.ok(rec.evidence.length > 0, `${c.id}.${f}`);
        for (const ev of rec.evidence) {
          assert.match(ev.source, /^https:\/\//);
          assert.match(ev.retrievedOn, /^2026-10-04$/);
        }
      }
    }
  });

  it('records all 27 facts and 8 gates for every candidate', () => {
    assert.equal(FACT_IDS.length, 27);
    assert.equal(new Set(FACT_IDS).size, 27);
    assert.deepEqual(Object.keys(GATES), [...GATE_IDS]);
    assert.equal(GATE_IDS.length, 8);
    const covered = new Set(Object.values(GATES).flatMap((g) => g.facts));
    for (const f of FACT_IDS) if (f !== 'fees') assert.ok(covered.has(f), f);
  });

  describe('verified Phase 4 findings', () => {
    const by = (id: string): Candidate =>
      (good['candidates'] as Candidate[]).find((c) => c.id === id)!;

    it('Jupiter Lock: audited commit is not the deployed program, so G3 FAILs', () => {
      const c = by('jupiter-lock');
      assert.equal(c.gates['G3'], 'FAIL');
      assert.ok(c.auditReports.every((r) => r.scopeCoversDeployedProgram === 'no'));
      assert.deepEqual(c.auditReports.map((r) => r.auditDate).sort(), ['2024-08-05', '2024-08-15']);
      assert.ok(c.auditReports.every((r) => r.auditedVersion.includes('4560ddc')));
    });

    it('no candidate has a resolved upgrade authority, so G4 is never PASS', () => {
      for (const c of good['candidates'] as Candidate[]) {
        assert.equal(c.facts['upgrade-authority'].status, 'UNKNOWN', c.id);
        assert.notEqual(c.gates['G4'], 'PASS', c.id);
      }
    });

    it('no candidate demonstrates the exact Option A schedule (G7 is never PASS)', () => {
      for (const c of good['candidates'] as Candidate[]) {
        assert.notEqual(c.gates['G7'], 'PASS', c.id);
        assert.notEqual(c.facts['exact-option-a-schedule'].status, 'PASS', c.id);
      }
      assert.equal(by('bonfida-token-vesting').gates['G7'], 'FAIL');
      assert.equal(by('jupiter-lock').gates['G7'], 'UNKNOWN');
      assert.equal(by('streamflow').gates['G7'], 'UNKNOWN');
    });

    it('Streamflow: the documented 30.4-day UI month is recorded but no longer decides G7', () => {
      const c = by('streamflow');
      assert.equal(c.facts['calendar-month-support'].status, 'UNKNOWN');
      assert.match(JSON.stringify(c.facts['calendar-month-support']), /30\.4 days/);
      assert.equal(c.scheduleComparison.monthModel, 'absolute-timestamps');
    });

    it('Jupiter Lock and Streamflow fail public verification (no source, no verified build)', () => {
      assert.equal(by('jupiter-lock').gates['G6'], 'FAIL');
      assert.equal(by('streamflow').gates['G6'], 'FAIL');
    });

    it('checkpoint statuses equal what the schedule oracle computes', () => {
      const A = 150_000_000_000_000_000n;
      const expected: Record<string, ScheduleModel> = {
        'jupiter-lock': constantStepModel(1, 'second-escrow'),
        streamflow: constantStepModel(1, 'end'),
        'bonfida-token-vesting': periodicUnlockModel(86_400),
      };
      // Whether Streamflow's remainder is claimable at exactly e is not established.
      const undetermined = new Set(['streamflow.final-vesting-timestamp']);
      for (const [id, model] of Object.entries(expected)) {
        const recorded = by(id).scheduleComparison.checkpoints;
        for (const r of compareModel(model, A))
          assert.equal(
            recorded[r.id],
            undetermined.has(`${id}.${r.id}`) ? 'unknown' : r.match ? 'match' : 'mismatch',
            `${id}.${r.id}`,
          );
      }
    });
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
      errorsOf(mutate(good, (d) => (d['candidates'][0].gates['G4'] = 'PASS'))),
      /gates\.G4 cannot be PASS/,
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
    assert.match(errorsOf(m('exact-cliff')), /gates\.G7 cannot be PASS/);
    const asFail = mutate(m('exact-cliff'), (d) => {
      d['candidates'][0].gates['G7'] = 'FAIL';
      d['candidates'][0].recommendation = 'NOT_RECOMMENDED';
    });
    assert.equal(validateProviders(asFail).ok, true);
    const unmarked = mutate(m('exact-cliff'), (d) => {
      d['candidates'][0].gates['G7'] = 'UNKNOWN';
      d['candidates'][0].recommendation = 'NOT_RECOMMENDED';
    });
    assert.match(errorsOf(unmarked), /gates\.G7 must be FAIL/);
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
    assert.match(errorsOf(cps), /gates\.G7 cannot be PASS/);
  });

  it('an unknown schedule checkpoint keeps G7 from PASS', () => {
    const doc = mutate(
      allPass(structuredClone(good)),
      (d) => (d['candidates'][0].scheduleComparison.checkpoints['month-47'] = 'unknown'),
    );
    assert.match(errorsOf(doc), /gates\.G7 cannot be PASS/);
  });

  it('an audit with unknown scope cannot make G3 PASS', () => {
    const doc = mutate(
      allPass(structuredClone(good)),
      (d) => (d['candidates'][0].auditReports[0].scopeCoversDeployedProgram = 'unknown'),
    );
    assert.match(errorsOf(doc), /gates\.G3 cannot be PASS/);
    const none = mutate(
      allPass(structuredClone(good)),
      (d) => (d['candidates'][0].auditReports = []),
    );
    assert.match(errorsOf(none), /gates\.G3 cannot be PASS/);
    const unverifiedFact = mutate(
      allPass(structuredClone(good)),
      (d) => (d['candidates'][0].facts['audit-covers-deployed'].status = 'UNKNOWN'),
    );
    assert.match(errorsOf(unverifiedFact), /gates\.G3 cannot be PASS/);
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
      errorsOf(
        mutate(
          good,
          (d) =>
            (d['candidates'] = d['candidates'].filter(
              (c: { id: string }) => c.id !== 'streamflow',
            )),
        ),
      ),
      /"streamflow" must be investigated/,
    );
  });
});

describe('evidence record and gate rules (Phase 6)', () => {
  const bad = (fn: (d: any) => void): string => errorsOf(mutate(good, fn));
  const all = (good['candidates'] as Candidate[]).flatMap((c) =>
    Object.values(c.facts).flatMap((f) => f.evidence),
  );

  it('every committed evidence record has https URL, title, publication date or null, retrieval date, claim and sufficiency flag', () => {
    assert.ok(all.length > 50);
    for (const e of all) {
      assert.match(e.source, /^https:\/\//);
      assert.ok(e.title.length >= 3);
      assert.ok(e.published === null || /^\d{4}-\d{2}-\d{2}$/.test(e.published));
      assert.match(e.retrievedOn, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(e.fact.length >= 10);
      assert.equal(typeof e.sufficientForPass, 'boolean');
    }
  });

  it('evidence missing a title or sufficiency flag is rejected', () => {
    assert.match(
      bad((d) => (d['candidates'][0].facts['fees'].evidence = [{ ...evidence[0], title: '' }])),
      /title must record the source title/,
    );
    assert.match(
      bad((d) => {
        const e: any = { ...evidence[0] };
        delete e.sufficientForPass;
        d['candidates'][0].facts['fees'].evidence = [e];
      }),
      /unexpected|missing|sufficientForPass/i,
    );
  });

  it('UNKNOWN is not PASS: UNKNOWN or FAIL evidence cannot be marked sufficient for PASS', () => {
    assert.match(
      bad((d) => (d['candidates'][0].facts['fees'].evidence = [{ ...evidence[0] }])),
      /cannot be marked sufficient for PASS/,
    );
  });

  it('a PASS fact needs at least one evidence record marked sufficient', () => {
    assert.match(
      bad((d) => {
        d['candidates'][0].facts['fees'] = {
          status: 'PASS',
          evidence: [{ ...evidence[0], sufficientForPass: false }],
        };
      }),
      /no evidence is marked sufficient for PASS/,
    );
  });

  it('an audit report existing does not establish scope: scope "verified" must quote a commit or binary hash', () => {
    assert.match(
      bad((d) => {
        d['candidates'][0].auditReports[0].scopeCoversDeployedProgram = 'verified';
      }),
      /scopeBasis must quote the audited commit or binary hash/,
    );
    for (const c of good['candidates'] as Candidate[])
      for (const r of c.auditReports) assert.notEqual(r.scopeCoversDeployedProgram, 'verified');
  });

  it('G3 cannot be PASS while the deployed program is unidentified (G2)', () => {
    const doc = mutate(allPass(structuredClone(good)), (d) => {
      d['candidates'][0].facts['deployed-program'] = { status: 'UNKNOWN', evidence: [] };
    });
    const msg = errorsOf(doc);
    assert.match(msg, /gates\.G3 cannot be PASS/);
    assert.match(msg, /gates\.G2 cannot be PASS/);
  });

  it('every gate G2 to G8 remains mandatory for RECOMMENDED, including upgrade authority, cancellation, public verification and the Option A schedule', () => {
    assert.deepEqual([...GATE_IDS], ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8']);
    assert.match(GATES.G7.name, /exactly compatible/);
    assert.ok(GATES.G7.facts.includes('exact-option-a-schedule'));
    assert.ok(!(GATES.G7.facts as readonly string[]).includes('exact-founder-formula'));
  });

  it('no candidate is recommended or selected, and the decision is still open', () => {
    assert.equal(good['decision'].status, 'open');
    assert.equal(good['decision'].selectedProvider, null);
    for (const c of good['candidates'] as Candidate[]) {
      assert.equal(c.recommendation, 'NOT_RECOMMENDED');
      assert.ok(GATE_IDS.some((g) => c.gates[g] !== 'PASS'));
    }
  });
});
