import { isRecord } from './guards.ts';

export const GATE_CONDITION_IDS = [
  'implementation-complete',
  'local-tests-pass',
  'security-review-complete',
  'independent-audit-complete',
  'build-reproduced',
  'program-identity-verified',
  'upgrade-authority-verified',
  'devnet-rehearsal-twice',
  'independent-operator-reproduces',
  'baal-mint-verified',
  'schedule-accounts-verified',
  'treasury-signers-approved',
  'legal-approval-obtained',
  'public-docs-match',
] as const;

export interface GateCondition {
  readonly id: string;
  readonly title: string;
  readonly requirement: string;
  readonly status: string;
  readonly evidence: string | null;
}

export interface VestingProgramGate {
  readonly auditStatus: string;
  readonly deploymentStatus: string;
  readonly conditions: readonly GateCondition[];
}

export function parseVestingProgramGate(raw: unknown): VestingProgramGate {
  if (!isRecord(raw) || !Array.isArray(raw.conditions)) throw new Error('gate: malformed document');
  const ids = raw.conditions.map((c) => (isRecord(c) ? c.id : undefined));
  if (JSON.stringify(ids) !== JSON.stringify(GATE_CONDITION_IDS))
    throw new Error('gate: conditions must be exactly the 14 required items, in order');
  for (const c of raw.conditions as Record<string, unknown>[]) {
    if (c.status !== 'met' && c.status !== 'not-met')
      throw new Error(`gate: bad status for ${String(c.id)}`);
    if (c.status === 'met' && (typeof c.evidence !== 'string' || c.evidence.trim() === ''))
      throw new Error(`gate: ${String(c.id)} is marked met without evidence`);
  }
  return raw as unknown as VestingProgramGate;
}

/** Everything that still blocks production deployment. Empty is necessary, never sufficient. */
export function vestingProgramBlockers(gate: VestingProgramGate): string[] {
  const blockers = gate.conditions
    .filter((c) => c.status !== 'met')
    .map((c) => `${c.id}: ${c.title}`);
  if (gate.auditStatus !== 'AUDIT COMPLETE')
    blockers.push(`audit status is "${gate.auditStatus}", not an independently completed audit`);
  return blockers;
}
