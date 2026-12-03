import { loadAllocation } from './allocation.ts';
import type { Allocation, AllocationDocument } from './allocation.ts';
import { parseVestingProgramGate } from './vesting-program-gate.ts';
import { readJson } from './guards.ts';
import { loadTreasuryPolicy } from './treasury.ts';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { isRecord } from './guards.ts';

/** Permanent decisions that cannot be undone once the mint exists. Each needs a human. */
export interface PermanentDecision {
  readonly id: string;
  readonly decision: string;
  readonly irreversible: boolean;
  readonly state: 'decided' | 'open';
}

export interface FinalAllocation {
  readonly id: string;
  readonly label: string;
  readonly percent: string;
  readonly tokens: string;
  readonly baseUnits: string;
  readonly walletRole: string;
  readonly walletAddress: 'not-committed-supplied-at-approval';
  readonly vesting: Allocation['vesting'];
  readonly vestingState: 'defined' | 'undefined';
}

export interface FinalTokenConfig {
  readonly schemaVersion: 1;
  readonly generatedFrom: readonly string[];
  readonly status: 'NOT-APPROVED-FOR-MAINNET' | 'APPROVED-FOR-MAINNET';
  readonly token: {
    readonly symbol: string;
    readonly name: string;
    readonly tokenProgram: string;
    readonly decimals: number;
    readonly totalSupplyTokens: string;
    readonly totalSupplyBaseUnits: string;
  };
  readonly allocationTotals: {
    readonly percent: string;
    readonly tokens: string;
    readonly baseUnits: string;
    readonly equalsSupply: boolean;
  };
  readonly allocations: readonly FinalAllocation[];
  readonly treasuryAllocation: { readonly tokens: string; readonly percent: string };
  readonly liquidityAllocation: { readonly tokens: string; readonly percent: string };
  readonly authorityRequirements: {
    readonly mintAuthority: string;
    readonly freezeAuthority: string;
    readonly vestingProgramUpgradeAuthority: string;
    readonly vestingCreationAuthority: string;
    readonly treasury: string;
  };
  readonly permanentDecisions: readonly PermanentDecision[];
  readonly blockers: readonly string[];
  readonly approvedForMainnet: boolean;
}

function sumBigInt(values: readonly string[]): bigint {
  return values.reduce((a, v) => a + BigInt(v), 0n);
}

function find(doc: AllocationDocument, id: string): Allocation {
  const found = doc.allocations.find((a) => a.id === id);
  if (!found) throw new Error(`allocation ${id} missing`);
  return found;
}

/** Human-supplied approval references. The repository never produces these; a person writes them. */
export interface MainnetApproval {
  readonly approvedBy: string;
  readonly approvedAt: string;
  readonly commit: string;
  readonly legalApprovalRef: string;
  readonly auditReportRef: string;
  readonly walletRolesRecordedRef: string;
  readonly signerAttestationRefs: readonly string[];
}

const COMMIT_RE = /^[0-9a-f]{40}$/;
const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/** Returns the approval if the optional file exists and is complete; undefined otherwise. */
export function loadMainnetApproval(repoRoot: string): MainnetApproval | undefined {
  const path = join(repoRoot, 'token', 'mainnet-approval.json');
  if (!existsSync(path)) return undefined;
  const raw = readJson(path);
  if (!isRecord(raw)) return undefined;
  const refs = raw.signerAttestationRefs;
  const complete =
    nonEmpty(raw.approvedBy) &&
    nonEmpty(raw.approvedAt) &&
    typeof raw.commit === 'string' &&
    COMMIT_RE.test(raw.commit) &&
    nonEmpty(raw.legalApprovalRef) &&
    nonEmpty(raw.auditReportRef) &&
    nonEmpty(raw.walletRolesRecordedRef) &&
    Array.isArray(refs) &&
    refs.length === 5 &&
    refs.every(nonEmpty);
  return complete ? (raw as unknown as MainnetApproval) : undefined;
}

export function buildFinalConfig(repoRoot: string): FinalTokenConfig {
  const doc = loadAllocation(join(repoRoot, 'token', 'allocation.json'));
  const policy = loadTreasuryPolicy(join(repoRoot, 'token', 'treasury-policy.json'));
  const gate = parseVestingProgramGate(
    readJson(join(repoRoot, 'token', 'vesting-program-gate.json')),
  );

  const percentTotal = doc.allocations.reduce((a, x) => a + Number(x.percent), 0);
  const tokenTotal = sumBigInt(doc.allocations.map((a) => a.tokens));
  const baseTotal = sumBigInt(doc.allocations.map((a) => a.baseUnits));
  const equalsSupply =
    percentTotal === 100 &&
    tokenTotal === BigInt(doc.token.totalSupplyTokens) &&
    baseTotal === BigInt(doc.token.totalSupplyBaseUnits);

  const allocations: FinalAllocation[] = doc.allocations.map((a) => ({
    id: a.id,
    label: a.label,
    percent: a.percent,
    tokens: a.tokens,
    baseUnits: a.baseUnits,
    walletRole: a.walletRole.role,
    walletAddress: 'not-committed-supplied-at-approval',
    vesting: a.vesting,
    vestingState: a.vesting.status === 'tbd' ? 'undefined' : 'defined',
  }));

  const treasury = find(doc, 'treasury');
  const liquidity = find(doc, 'liquidity');
  const undefinedSchedules = allocations.filter((a) => a.vestingState === 'undefined');
  const unmetGates = gate.conditions.filter((c) => c.status !== 'met');
  // Signer identities and addresses are forbidden in this repository (the treasury loader types
  // them as null), so no signer can be recorded here and the count is zero until a human
  // records the real signers elsewhere.
  const independent = 0;

  const blockers: string[] = [];
  if (!equalsSupply) blockers.push('Allocations do not sum to exactly 100% / the fixed supply.');
  for (const a of undefinedSchedules)
    blockers.push(`Vesting schedule for "${a.id}" (${a.percent}%) is undefined (TBD).`);
  const approval = loadMainnetApproval(repoRoot);
  if (!approval) {
    blockers.push(
      `No wallet address is recorded for any of the ${String(allocations.length)} allocation roles (token/mainnet-approval.json missing or incomplete).`,
    );
    blockers.push(
      `Treasury multisig has ${String(independent)} of ${String(policy.treasuryMultisig.minIndependentSigners)} required independent signers attested.`,
    );
  }
  if (gate.auditStatus !== 'AUDIT COMPLETE')
    blockers.push(`Vesting program audit status is "${gate.auditStatus}".`);
  for (const c of unmetGates) blockers.push(`Release gate not met: ${c.id}.`);
  if (!approval) blockers.push('No legal approval is recorded.');

  const permanentDecisions: PermanentDecision[] = [
    {
      id: 'total-supply',
      decision: `Fixed total supply of ${doc.token.totalSupplyTokens} BAAL, never increased.`,
      irreversible: true,
      state: 'decided',
    },
    {
      id: 'decimals',
      decision: `${String(doc.token.decimals)} decimals, never changed.`,
      irreversible: true,
      state: 'decided',
    },
    {
      id: 'standard',
      decision: 'Classic SPL Token program (no Token-2022 extensions).',
      irreversible: true,
      state: 'decided',
    },
    {
      id: 'mint-authority-revoked',
      decision: 'Mint authority permanently removed immediately after the single mint.',
      irreversible: true,
      state: 'decided',
    },
    {
      id: 'freeze-authority-none',
      decision: 'No freeze authority, ever.',
      irreversible: true,
      state: 'decided',
    },
    {
      id: 'allocation-percentages',
      decision: 'Allocation split 15/20/30/12/10/8/5 across seven roles.',
      irreversible: true,
      state: 'decided',
    },
    {
      id: 'founder-schedule',
      decision:
        '15% founder allocation: 12-month cliff, linear to month 48 (Option A), enforced by a custom program.',
      irreversible: true,
      state: 'decided',
    },
    {
      id: 'founder-beneficiary',
      decision:
        'The address that receives the founder allocation (permanent once the schedule is created).',
      irreversible: true,
      state: 'open',
    },
    {
      id: 'other-schedules',
      decision: `Vesting rules for the ${String(undefinedSchedules.length)} allocations with no schedule.`,
      irreversible: true,
      state: 'open',
    },
    {
      id: 'vesting-program-no-upgrade',
      decision:
        'The production vesting program is deployed with no upgrade authority (ADR-014 option A, still Proposed).',
      irreversible: true,
      state: 'open',
    },
    {
      id: 'creation-authority',
      decision:
        'The 3-of-5 multisig vault compiled into the program as the only schedule creator; it cannot be rotated.',
      irreversible: true,
      state: 'open',
    },
    {
      id: 'multisig-admin-policy',
      decision: 'Time lock and member-change policy of the multisig.',
      irreversible: false,
      state: 'open',
    },
    {
      id: 'metadata',
      decision: 'Name, symbol, image and update-authority handling (ADR-011/012).',
      irreversible: false,
      state: 'open',
    },
    {
      id: 'liquidity-plan',
      decision: 'Pool venue, pair, amount, LP lock policy and opening price.',
      irreversible: true,
      state: 'open',
    },
  ];

  return {
    schemaVersion: 1,
    generatedFrom: [
      'token/allocation.json',
      'token/treasury-policy.json',
      'token/vesting-program-gate.json',
    ],
    status: blockers.length === 0 ? 'APPROVED-FOR-MAINNET' : 'NOT-APPROVED-FOR-MAINNET',
    token: {
      symbol: doc.token.symbol,
      name: doc.token.name,
      tokenProgram: doc.token.tokenProgram,
      decimals: doc.token.decimals,
      totalSupplyTokens: doc.token.totalSupplyTokens,
      totalSupplyBaseUnits: doc.token.totalSupplyBaseUnits,
    },
    allocationTotals: {
      percent: String(percentTotal),
      tokens: tokenTotal.toString(),
      baseUnits: baseTotal.toString(),
      equalsSupply,
    },
    allocations,
    treasuryAllocation: { tokens: treasury.tokens, percent: treasury.percent },
    liquidityAllocation: { tokens: liquidity.tokens, percent: liquidity.percent },
    authorityRequirements: {
      mintAuthority: 'none (revoked in the same session as the single mint)',
      freezeAuthority: 'none (never set)',
      vestingProgramUpgradeAuthority: 'none (read from the program-data account on chain)',
      vestingCreationAuthority: `${String(policy.treasuryMultisig.threshold)}-of-${String(policy.treasuryMultisig.signerCount)} multisig vault, at least ${String(policy.treasuryMultisig.minIndependentSigners)} independent signers`,
      treasury: 'same multisig; no single-key control',
    },
    permanentDecisions,
    blockers,
    approvedForMainnet: blockers.length === 0,
  };
}

/** The human approval checkpoint, rendered from the config so it cannot drift from it. */
export function renderApprovalCheckpoint(config: FinalTokenConfig): string {
  const rows = (items: readonly string[]): string => items.join('\n');
  const decisions = rows(
    config.permanentDecisions.map(
      (d) =>
        `| ${d.id} | ${d.decision} | ${d.irreversible ? 'Yes' : 'No'} | ${d.state === 'decided' ? 'Decided' : '**OPEN**'} |`,
    ),
  );
  const allocs = rows(
    config.allocations.map(
      (a) =>
        `| ${a.label} | ${a.percent}% | ${a.tokens} | ${a.vestingState === 'defined' ? 'Defined' : '**Undefined**'} | ${a.walletRole} |`,
    ),
  );
  const blockers = rows(config.blockers.map((b) => `- [ ] ${b}`));
  return `# Human approval checkpoint: Mainnet mint

**Generated from \`token/final-token-config.json\` by \`pnpm run build:final-config\`. Do not edit by hand; edit the sources and regenerate.**

**Status: ${config.status}. Nothing may be minted on Mainnet while any box below is unticked.** A person with authority signs this page's decisions; this file only lists them.

## What becomes permanent

| Id | Decision | Irreversible | State |
| -- | -------- | ------------ | ----- |
${decisions}

## Allocations (sum: ${config.allocationTotals.percent}%, ${config.allocationTotals.tokens} BAAL, equals supply: ${config.allocationTotals.equalsSupply ? 'yes' : 'NO'})

| Allocation | Share | Tokens | Vesting schedule | Wallet role |
| ---------- | ----- | ------ | ---------------- | ----------- |
${allocs}

## Authorities at the end of the launch sequence

- Mint authority: ${config.authorityRequirements.mintAuthority}
- Freeze authority: ${config.authorityRequirements.freezeAuthority}
- Vesting program upgrade authority: ${config.authorityRequirements.vestingProgramUpgradeAuthority}
- Vesting creation authority: ${config.authorityRequirements.vestingCreationAuthority}
- Treasury: ${config.authorityRequirements.treasury}

## Blockers (every one must be cleared and evidenced)

${blockers}

## Approval record (to be completed by humans, never by this repository)

| Role | Name | Date | Signature / evidence reference |
| ---- | ---- | ---- | ------------------------------ |
| Founder |  |  |  |
| Independent auditor (report reference) |  |  |  |
| Counsel (written approval reference) |  |  |  |
| Signer 1 to 5 (each confirms their hardware wallet and address) |  |  |  |
`;
}
