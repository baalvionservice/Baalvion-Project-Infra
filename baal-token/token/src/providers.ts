import { CHECKPOINT_IDS } from './schedule-compat.ts';
import { checkKeys, isRecord, readJson, report, ValidationError } from './guards.ts';
import type { ValidationReport } from './guards.ts';

export type Status = 'PASS' | 'FAIL' | 'UNKNOWN';
const STATUSES: readonly string[] = ['PASS', 'FAIL', 'UNKNOWN'];

export const GATE_IDS = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'] as const;
export type GateId = (typeof GATE_IDS)[number];

/** The 27 facts that must be established for every candidate. */
export const FACT_IDS = [
  'solana-compatibility',
  'classic-spl-compatibility',
  'deployed-program',
  'audit-report',
  'audit-date',
  'auditor-identity',
  'audit-covers-deployed',
  'upgrade-authority',
  'admin-authority',
  'emergency-authority',
  'cancellation-rights',
  'seizure-force-transfer',
  'recipient-change-rights',
  'schedule-precision',
  'cliff-behavior',
  'linear-vesting-behavior',
  'time-calculation',
  'rounding-calculation',
  'calendar-month-support',
  'exact-option-a-schedule',
  'public-verification',
  'historical-incidents',
  'operational-status',
  'fees',
  'custody-model',
  'upgradeability',
  'failure-recovery-behavior',
] as const;
export type FactId = (typeof FACT_IDS)[number];

export const GATES: Readonly<Record<GateId, { name: string; facts: readonly FactId[] }>> = {
  G1: {
    name: 'Correct Solana / classic SPL compatibility',
    facts: ['solana-compatibility', 'classic-spl-compatibility'],
  },
  G2: { name: 'Current deployed program identified', facts: ['deployed-program'] },
  G3: {
    name: 'Audit covering the relevant deployed version',
    facts: ['audit-report', 'audit-date', 'auditor-identity', 'audit-covers-deployed'],
  },
  G4: {
    name: 'Upgrade and admin authority understood and acceptable',
    facts: ['upgrade-authority', 'admin-authority', 'emergency-authority', 'upgradeability'],
  },
  G5: {
    name: 'Cancellation and seizure behaviour acceptable',
    facts: [
      'cancellation-rights',
      'seizure-force-transfer',
      'recipient-change-rights',
      'custody-model',
    ],
  },
  G6: { name: 'Public verification available', facts: ['public-verification'] },
  G7: {
    name: 'Schedule exactly compatible with the approved Option A schedule (ADR-013)',
    facts: [
      'schedule-precision',
      'cliff-behavior',
      'linear-vesting-behavior',
      'time-calculation',
      'rounding-calculation',
      'calendar-month-support',
      'exact-option-a-schedule',
    ],
  },
  G8: {
    name: 'No unresolved critical security blocker',
    facts: ['operational-status', 'historical-incidents', 'failure-recovery-behavior'],
  },
};

export type ResearchStatus = 'not-verified-no-network' | 'verified-online';
const RESEARCH_STATUSES: readonly string[] = ['not-verified-no-network', 'verified-online'];

export type CheckpointStatus = 'match' | 'mismatch' | 'unknown';

export interface Evidence {
  /** Authoritative public https URL. */
  readonly source: string;
  /** Page or document title as served; "[descriptive]" when the source serves none. */
  readonly title: string;
  /** Publication or last-update date (YYYY-MM-DD) when the source states one, else null. */
  readonly published: string | null;
  readonly retrievedOn: string;
  /** The exact claim this source supports. */
  readonly fact: string;
  /** Whether this evidence alone is enough to support a PASS. UNKNOWN facts may never claim it. */
  readonly sufficientForPass: boolean;
}

export interface FactRecord {
  readonly status: Status;
  readonly evidence: readonly Evidence[];
}

export interface AuditReport {
  readonly auditor: string;
  readonly reportUrl: string;
  readonly auditDate: string;
  readonly auditedVersion: string;
  /** What in the report fixes its scope (commit or binary hash). Existence of a report proves none. */
  readonly scopeBasis: string;
  readonly scopeCoversDeployedProgram: 'verified' | 'unknown' | 'no';
  readonly unresolvedFindings: string;
}

export interface Candidate {
  readonly id: string;
  readonly name: string;
  readonly howFound: string;
  readonly researchStatus: ResearchStatus;
  readonly facts: Readonly<Record<FactId, FactRecord>>;
  readonly auditReports: readonly AuditReport[];
  readonly scheduleComparison: {
    readonly monthModel: 'calendar' | 'absolute-timestamps' | 'fixed-duration' | 'unknown';
    readonly checkpoints: Readonly<Record<string, CheckpointStatus>>;
  };
  readonly gates: Readonly<Record<GateId, Status>>;
  readonly recommendation: 'RECOMMENDED' | 'NOT_RECOMMENDED';
}

export interface ProvidersDocument {
  readonly schemaVersion: 1;
  readonly asOf: string;
  readonly decision: {
    readonly status: 'open';
    readonly selectedProvider: null;
    readonly note: string;
  };
  readonly candidates: readonly Candidate[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function evidenceErrors(ev: unknown, path: string): string[] {
  const errors: string[] = [];
  if (!Array.isArray(ev)) return [`${path}.evidence must be an array`];
  ev.forEach((e: unknown, i) => {
    if (
      !checkKeys(
        e,
        ['source', 'title', 'published', 'retrievedOn', 'fact', 'sufficientForPass'],
        `${path}.evidence[${i}]`,
        errors,
      )
    )
      return;
    if (typeof e['title'] !== 'string' || e['title'].trim().length < 3)
      errors.push(`${path}.evidence[${i}].title must record the source title`);
    if (
      e['published'] !== null &&
      (typeof e['published'] !== 'string' || !DATE_RE.test(e['published']))
    )
      errors.push(`${path}.evidence[${i}].published must be YYYY-MM-DD or null`);
    if (typeof e['sufficientForPass'] !== 'boolean')
      errors.push(`${path}.evidence[${i}].sufficientForPass must be true or false`);
    if (typeof e['source'] !== 'string' || !/^https:\/\//.test(e['source']))
      errors.push(`${path}.evidence[${i}].source must be an https URL`);
    if (typeof e['retrievedOn'] !== 'string' || !DATE_RE.test(e['retrievedOn']))
      errors.push(`${path}.evidence[${i}].retrievedOn must be YYYY-MM-DD`);
    if (typeof e['fact'] !== 'string' || e['fact'].length < 10)
      errors.push(`${path}.evidence[${i}].fact must state the fact found`);
  });
  return errors;
}

/** Highest status a gate may have, given its facts and (for G3/G7) its special evidence. */
export function deriveGate(c: Candidate, gate: GateId): Status {
  const facts = GATES[gate].facts.map((f) => c.facts[f]);
  if (gate === 'G7') {
    const cps = Object.values(c.scheduleComparison.checkpoints);
    if (cps.includes('mismatch')) return 'FAIL';
    if (c.scheduleComparison.monthModel === 'fixed-duration' && !cps.every((s) => s === 'match'))
      return 'FAIL';
    if (c.scheduleComparison.monthModel === 'unknown' || !cps.every((s) => s === 'match'))
      return 'UNKNOWN';
  }
  if (gate === 'G3') {
    // An audit can only be matched to a deployed version once that version is identified (G2).
    if (
      c.facts['deployed-program'].status !== 'PASS' &&
      !c.auditReports.some((r) => r.scopeCoversDeployedProgram === 'no')
    )
      return 'UNKNOWN';
    const covered = c.auditReports.some((r) => r.scopeCoversDeployedProgram === 'verified');
    if (c.auditReports.some((r) => r.scopeCoversDeployedProgram === 'no') && !covered)
      return 'FAIL';
    if (!covered) return 'UNKNOWN';
  }
  if (facts.some((f) => f.status === 'FAIL')) return 'FAIL';
  if (facts.every((f) => f.status === 'PASS')) return 'PASS';
  return 'UNKNOWN';
}

/** RECOMMENDED only when every mandatory gate is PASS. */
export function deriveRecommendation(c: Candidate): 'RECOMMENDED' | 'NOT_RECOMMENDED' {
  return GATE_IDS.every((g) => deriveGate(c, g) === 'PASS' && c.gates[g] === 'PASS')
    ? 'RECOMMENDED'
    : 'NOT_RECOMMENDED';
}

function validateCandidate(raw: unknown, path: string, errors: string[]): void {
  const keys = [
    'id',
    'name',
    'howFound',
    'researchStatus',
    'facts',
    'auditReports',
    'scheduleComparison',
    'gates',
    'recommendation',
  ];
  if (!checkKeys(raw, keys, path, errors)) return;
  if (!RESEARCH_STATUSES.includes(String(raw['researchStatus'])))
    errors.push(`${path}.researchStatus must be not-verified-no-network or verified-online`);
  if (raw['researchStatus'] === 'verified-online' && isRecord(raw['facts'])) {
    for (const f of FACT_IDS) {
      const rec = raw['facts'][f];
      if (
        isRecord(rec) &&
        rec['status'] !== 'UNKNOWN' &&
        Array.isArray(rec['evidence']) &&
        rec['evidence'].length === 0
      )
        errors.push(`${path}.facts.${f} is ${String(rec['status'])} but cites no evidence`);
    }
  }

  const facts = raw['facts'];
  if (checkKeys(facts, FACT_IDS, `${path}.facts`, errors)) {
    for (const id of FACT_IDS) {
      const f = facts[id];
      const p = `${path}.facts.${id}`;
      if (!checkKeys(f, ['status', 'evidence'], p, errors)) continue;
      if (typeof f['status'] !== 'string' || !STATUSES.includes(f['status']))
        errors.push(`${p}.status must be PASS, FAIL or UNKNOWN`);
      errors.push(...evidenceErrors(f['evidence'], p));
      if (f['status'] === 'PASS' && (!Array.isArray(f['evidence']) || f['evidence'].length === 0))
        errors.push(`${p} cannot be PASS without dated evidence from a primary source`);
      if (
        f['status'] === 'PASS' &&
        Array.isArray(f['evidence']) &&
        f['evidence'].length > 0 &&
        !f['evidence'].some((e: unknown) => isRecord(e) && e['sufficientForPass'] === true)
      )
        errors.push(`${p} is PASS but no evidence is marked sufficient for PASS`);
      if (
        f['status'] !== 'PASS' &&
        Array.isArray(f['evidence']) &&
        f['evidence'].some((e: unknown) => isRecord(e) && e['sufficientForPass'] === true)
      )
        errors.push(
          `${p} is ${String(f['status'])}: UNKNOWN or FAIL evidence cannot be marked sufficient for PASS`,
        );
    }
  }

  const reports = raw['auditReports'];
  if (!Array.isArray(reports)) {
    errors.push(`${path}.auditReports must be an array`);
  } else {
    reports.forEach((r: unknown, i) => {
      const rp = `${path}.auditReports[${i}]`;
      const rk = [
        'auditor',
        'reportUrl',
        'auditDate',
        'auditedVersion',
        'scopeBasis',
        'scopeCoversDeployedProgram',
        'unresolvedFindings',
      ];
      if (!checkKeys(r, rk, rp, errors)) return;
      if (!['verified', 'unknown', 'no'].includes(String(r['scopeCoversDeployedProgram'])))
        errors.push(`${rp}.scopeCoversDeployedProgram must be verified, unknown or no`);
      if (
        r['scopeCoversDeployedProgram'] === 'verified' &&
        !/\b([0-9a-f]{40}|[0-9a-f]{64})\b/i.test(String(r['scopeBasis']))
      )
        errors.push(
          `${rp}.scopeBasis must quote the audited commit or binary hash before scope can be "verified"`,
        );
      if (typeof r['reportUrl'] !== 'string' || !/^https:\/\//.test(r['reportUrl']))
        errors.push(`${rp}.reportUrl must be an https URL`);
      if (typeof r['auditDate'] !== 'string' || !DATE_RE.test(r['auditDate']))
        errors.push(`${rp}.auditDate must be YYYY-MM-DD`);
    });
  }

  const sc = raw['scheduleComparison'];
  if (checkKeys(sc, ['monthModel', 'checkpoints'], `${path}.scheduleComparison`, errors)) {
    if (
      !['calendar', 'absolute-timestamps', 'fixed-duration', 'unknown'].includes(
        String(sc['monthModel']),
      )
    )
      errors.push(`${path}.scheduleComparison.monthModel is not a recognised value`);
    const cps = sc['checkpoints'];
    if (checkKeys(cps, CHECKPOINT_IDS, `${path}.scheduleComparison.checkpoints`, errors)) {
      for (const id of CHECKPOINT_IDS) {
        if (!['match', 'mismatch', 'unknown'].includes(String(cps[id])))
          errors.push(
            `${path}.scheduleComparison.checkpoints.${id} must be match, mismatch or unknown`,
          );
      }
    }
  }

  const gates = raw['gates'];
  if (checkKeys(gates, GATE_IDS, `${path}.gates`, errors)) {
    for (const g of GATE_IDS) {
      if (typeof gates[g] !== 'string' || !STATUSES.includes(gates[g])) {
        errors.push(`${path}.gates.${g} must be PASS, FAIL or UNKNOWN`);
      }
    }
  }
  if (errors.length > 0 && !isConsistent(raw)) return;

  const cand = raw as unknown as Candidate;
  for (const g of GATE_IDS) {
    const derived = deriveGate(cand, g);
    if (cand.gates[g] === 'PASS' && derived !== 'PASS') {
      errors.push(
        `${path}.gates.${g} cannot be PASS: its facts, audit scope or schedule comparison do not support it (derived ${derived})`,
      );
    }
    if (derived === 'FAIL' && cand.gates[g] !== 'FAIL') {
      errors.push(`${path}.gates.${g} must be FAIL: the recorded evidence fails it`);
    }
  }
  if (cand.recommendation !== deriveRecommendation(cand)) {
    errors.push(
      `${path}.recommendation must be ${deriveRecommendation(cand)}: RECOMMENDED needs every mandatory gate PASS`,
    );
  }
}

/** True once the structural checks above have all run on well-formed shapes. */
function isConsistent(raw: Record<string, unknown>): boolean {
  return (
    isRecord(raw['facts']) &&
    isRecord(raw['gates']) &&
    isRecord(raw['scheduleComparison']) &&
    Array.isArray(raw['auditReports']) &&
    FACT_IDS.every((f) => isRecord((raw['facts'] as Record<string, unknown>)[f]))
  );
}

export function validateProviders(doc: unknown): ValidationReport {
  const errors: string[] = [];
  if (!checkKeys(doc, ['schemaVersion', 'asOf', 'decision', 'candidates'], 'providers', errors))
    return report(errors);
  if (doc['schemaVersion'] !== 1) errors.push('providers.schemaVersion must be 1');
  if (typeof doc['asOf'] !== 'string' || !DATE_RE.test(doc['asOf']))
    errors.push('providers.asOf must be YYYY-MM-DD');

  const d = doc['decision'];
  if (checkKeys(d, ['status', 'selectedProvider', 'note'], 'providers.decision', errors)) {
    if (d['status'] !== 'open')
      errors.push('providers.decision.status must be "open" until verified and approved');
    if (d['selectedProvider'] !== null)
      errors.push('providers.decision.selectedProvider must be null: no provider is selected');
  }

  const cands = doc['candidates'];
  if (!Array.isArray(cands) || cands.length === 0) {
    errors.push('providers.candidates must list the investigated candidates');
  } else {
    const ids = new Set<unknown>();
    cands.forEach((c: unknown, i) => {
      validateCandidate(c, `candidates[${i}]`, errors);
      if (isRecord(c)) {
        if (ids.has(c['id'])) errors.push(`candidates[${i}].id is duplicated`);
        ids.add(c['id']);
      }
    });
    for (const required of ['jupiter-lock', 'streamflow']) {
      if (!ids.has(required)) errors.push(`candidate "${required}" must be investigated`);
    }
  }
  return report(errors);
}

export function loadProviders(path: string): ProvidersDocument {
  const raw = readJson(path);
  const result = validateProviders(raw);
  if (!result.ok) throw new ValidationError('vesting providers', result.errors);
  return raw as ProvidersDocument;
}
