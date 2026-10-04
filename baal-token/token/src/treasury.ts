import { checkKeys, isRecord, readJson, report, ValidationError } from './guards.ts';
import type { ValidationReport } from './guards.ts';

export type IndependenceIntent = 'genuine-independent-approval' | 'team-controlled-advisory';

export interface Requirement {
  readonly id: string;
  readonly requirement: string;
}

export type Affiliation = 'independent' | 'team' | 'unassigned';

export interface SignerSlot {
  readonly slot: number;
  readonly role: string;
  readonly affiliation: Affiliation;
  readonly identity: null;
  readonly address: null;
}

export interface TreasuryPolicy {
  readonly schemaVersion: 1;
  readonly status: 'design';
  readonly treasuryMultisig: {
    readonly threshold: number;
    readonly signerCount: number;
    readonly independenceIntent: IndependenceIntent;
    readonly minIndependentSigners: number;
    readonly signerSlots: readonly SignerSlot[];
    readonly independenceCriteria: readonly Requirement[];
    readonly recovery: readonly Requirement[];
    readonly procedures: readonly Requirement[];
  };
  readonly implementation: { readonly status: 'not-yet-implemented'; readonly note: string };
}

export const REQUIRED_RECOVERY_IDS = [
  'signer-key-loss',
  'signer-compromise',
  'signer-unavailability',
  'signer-rotation',
  'quorum-loss',
] as const;

export const REQUIRED_PROCEDURE_IDS = [
  'signer-selection',
  'geographic-device-separation',
  'signer-replacement',
  'compromised-signer',
  'lost-hardware',
  'transaction-review',
] as const;

export const REQUIRED_CRITERIA_IDS = [
  'no-financial-tie',
  'no-personal-tie',
  'can-refuse',
  'distinct-from-each-other',
  'ongoing-attestation',
] as const;

const AFFILIATIONS: readonly string[] = ['independent', 'team', 'unassigned'];

function checkRequirements(
  value: unknown,
  required: readonly string[],
  name: string,
  errors: string[],
): void {
  if (!Array.isArray(value)) {
    errors.push(`${name} must be an array`);
    return;
  }
  const ids = value.map((r: unknown) => (isRecord(r) ? r['id'] : undefined));
  for (const id of required) {
    if (!ids.includes(id)) errors.push(`${name} requirement "${id}" is missing`);
  }
  value.forEach((r: unknown, i) => {
    if (checkKeys(r, ['id', 'requirement'], `${name}[${i}]`, errors)) {
      if (typeof r['requirement'] !== 'string' || r['requirement'].length < 20) {
        errors.push(`${name}[${i}].requirement must be a meaningful sentence`);
      }
    }
  });
}

export function validateTreasuryPolicy(doc: unknown): ValidationReport {
  const errors: string[] = [];
  const top = ['schemaVersion', 'status', 'treasuryMultisig', 'implementation'];
  if (!checkKeys(doc, top, 'treasury', errors)) return report(errors);
  if (doc['schemaVersion'] !== 1) errors.push('treasury.schemaVersion must be 1');
  if (doc['status'] !== 'design')
    errors.push('treasury.status must be "design" (nothing is implemented)');

  const impl = doc['implementation'];
  if (checkKeys(impl, ['status', 'note'], 'treasury.implementation', errors)) {
    if (impl['status'] !== 'not-yet-implemented') {
      errors.push('treasury.implementation.status must be "not-yet-implemented"');
    }
  }

  const m = doc['treasuryMultisig'];
  const keys = [
    'threshold',
    'signerCount',
    'independenceIntent',
    'minIndependentSigners',
    'signerSlots',
    'independenceCriteria',
    'recovery',
    'procedures',
  ];
  if (!checkKeys(m, keys, 'treasury.treasuryMultisig', errors)) return report(errors);
  const {
    threshold,
    signerCount,
    independenceIntent,
    minIndependentSigners,
    signerSlots,
    independenceCriteria,
    recovery,
    procedures,
  } = m;
  if (
    independenceIntent !== 'genuine-independent-approval' &&
    independenceIntent !== 'team-controlled-advisory'
  )
    errors.push(
      'independenceIntent must be genuine-independent-approval or team-controlled-advisory',
    );

  if (threshold !== 3) errors.push('threshold must be 3 (approved 3-of-5 design)');
  if (signerCount !== 5) errors.push('signerCount must be 5 (approved 3-of-5 design)');
  if (
    typeof minIndependentSigners !== 'number' ||
    !Number.isInteger(minIndependentSigners) ||
    minIndependentSigners < 1
  ) {
    errors.push('minIndependentSigners must be an integer of at least 1');
  } else if (independenceIntent === 'genuine-independent-approval' && minIndependentSigners < 3) {
    errors.push(
      'minIndependentSigners must be at least 3 when the intent is genuine independent approval',
    );
  }

  if (!Array.isArray(signerSlots)) {
    errors.push('signerSlots must be an array');
  } else {
    if (signerSlots.length !== signerCount)
      errors.push('signerSlots length must equal signerCount');
    const seen = new Set<unknown>();
    let independent = 0;
    signerSlots.forEach((raw: unknown, i) => {
      const path = `signerSlots[${i}]`;
      if (!checkKeys(raw, ['slot', 'role', 'affiliation', 'identity', 'address'], path, errors))
        return;
      if (!Number.isInteger(raw['slot'])) errors.push(`${path}.slot must be an integer`);
      if (seen.has(raw['slot'])) errors.push(`${path}.slot is duplicated`);
      seen.add(raw['slot']);
      if (typeof raw['role'] !== 'string' || raw['role'] === '')
        errors.push(`${path}.role must be a non-empty string`);
      if (typeof raw['affiliation'] !== 'string' || !AFFILIATIONS.includes(raw['affiliation'])) {
        errors.push(`${path}.affiliation must be independent, team or unassigned`);
      }
      if (raw['affiliation'] === 'independent') independent += 1;
      if (raw['identity'] !== null)
        errors.push(`${path}.identity must be null: signers are not named yet`);
      if (raw['address'] !== null)
        errors.push(`${path}.address must be null: no wallets exist yet`);
    });
    if (typeof minIndependentSigners === 'number' && independent < minIndependentSigners) {
      errors.push(
        `only ${independent} independent signer slot(s); at least ${minIndependentSigners} required`,
      );
    }
    if (
      independenceIntent === 'genuine-independent-approval' &&
      typeof threshold === 'number' &&
      signerSlots.length - independent >= threshold
    ) {
      errors.push(
        'non-independent signers can reach the threshold alone, so independent approval is not required',
      );
    }
  }
  checkRequirements(independenceCriteria, REQUIRED_CRITERIA_IDS, 'independenceCriteria', errors);
  checkRequirements(procedures, REQUIRED_PROCEDURE_IDS, 'procedures', errors);

  checkRequirements(recovery, REQUIRED_RECOVERY_IDS, 'recovery', errors);
  return report(errors);
}

export interface QuorumAnalysis {
  readonly independentSlots: number;
  readonly nonIndependentSlots: number;
  /** True if signers who are not independent could reach the threshold with no independent signer. */
  readonly nonIndependentCanReachThreshold: boolean;
  /** True if independent signers alone could reach the threshold (the team has no veto). */
  readonly independentsCanReachThresholdAlone: boolean;
  /** Fewest independent signatures any valid transaction must carry. */
  readonly minIndependentApprovalsPerTransaction: number;
}

export function analyseQuorum(policy: TreasuryPolicy): QuorumAnalysis {
  const { signerSlots, threshold } = policy.treasuryMultisig;
  const independentSlots = signerSlots.filter((s) => s.affiliation === 'independent').length;
  const nonIndependentSlots = signerSlots.length - independentSlots;
  return {
    independentSlots,
    nonIndependentSlots,
    nonIndependentCanReachThreshold: nonIndependentSlots >= threshold,
    independentsCanReachThresholdAlone: independentSlots >= threshold,
    minIndependentApprovalsPerTransaction: Math.max(0, threshold - nonIndependentSlots),
  };
}

/**
 * Whether the policy really provides `required` independent signers AND
 * prevents the rest from approving alone. Slot counts are not independence:
 * this only checks the design, not whether real signers are independent.
 */
export function satisfiesIndependenceRequirement(
  policy: TreasuryPolicy,
  required: number,
): boolean {
  const q = analyseQuorum(policy);
  return q.independentSlots >= required && !q.nonIndependentCanReachThreshold;
}

export function loadTreasuryPolicy(path: string): TreasuryPolicy {
  const raw = readJson(path);
  const result = validateTreasuryPolicy(raw);
  if (!result.ok) throw new ValidationError('treasury policy', result.errors);
  return raw as TreasuryPolicy;
}
