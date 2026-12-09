import { loadAllocation } from './allocation.ts';
import { readJson } from './guards.ts';
import { join } from 'node:path';

export interface ScheduleOption {
  readonly cliffMonths: number;
  readonly linearMonths: number;
}

export interface OptionSet {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly schedules: Readonly<Record<string, ScheduleOption>>;
}

export interface ScheduleOptionsFile {
  readonly status: string;
  readonly holderClass: Readonly<Record<string, string>>;
  readonly options: readonly OptionSet[];
}

export interface MonthRow {
  readonly month: number;
  /** Unlocked share of the whole supply, in basis points (1 bp = 0.01%). */
  readonly totalBps: number;
  /** Unlocked share held by the project (founder, treasury, development, marketing, operations). */
  readonly projectBps: number;
  readonly founderBps: number;
}

const BPS = 10_000n;

/** Fraction of an allocation unlocked at `month`, as [numerator, denominator] (exact). */
export function unlockedFraction(s: ScheduleOption, month: number): readonly [bigint, bigint] {
  if (month <= s.cliffMonths)
    return s.cliffMonths === 0 && s.linearMonths === 0 ? [1n, 1n] : [0n, 1n];
  if (s.linearMonths === 0) return [1n, 1n];
  return [BigInt(Math.min(month - s.cliffMonths, s.linearMonths)), BigInt(s.linearMonths)];
}

/** The same, in basis points of the allocation (integer, rounds down). */
export function unlockedBps(s: ScheduleOption, month: number): bigint {
  const [n, d] = unlockedFraction(s, month);
  return (n * BPS) / d;
}

export function loadOptions(repoRoot: string): ScheduleOptionsFile {
  return readJson(join(repoRoot, 'token', 'schedule-options.json')) as ScheduleOptionsFile;
}

/** Month-by-month unlocked shares of the whole supply for one option set. Months are an
 *  approximation of the program's calendar-month seconds; a model, not the on-chain amounts. */
export function model(repoRoot: string, option: OptionSet, months: readonly number[]): MonthRow[] {
  const doc = loadAllocation(join(repoRoot, 'token', 'allocation.json'));
  const file = loadOptions(repoRoot);
  return months.map((month) => {
    let total = 0n;
    let project = 0n;
    let founder = 0n;
    for (const a of doc.allocations) {
      const sched = option.schedules[a.id];
      if (!sched) throw new Error(`option ${option.id} has no schedule for ${a.id}`);
      const share = BigInt(a.percent) * 100n; // percent -> bps of supply
      const [n, d] = unlockedFraction(sched, month);
      const unlocked = (share * n) / d; // one division: exact whenever the fraction is exact
      total += unlocked;
      if (file.holderClass[a.id] === 'project') project += unlocked;
      if (a.id === 'founder-team') founder += unlocked;
    }
    return {
      month,
      totalBps: Number(total),
      projectBps: Number(project),
      founderBps: Number(founder),
    };
  });
}

const pct = (bps: number): string => `${(bps / 100).toFixed(2)}%`;

export function renderOptionsMarkdown(repoRoot: string): string {
  const file = loadOptions(repoRoot);
  const months = [0, 6, 12, 18, 24, 36, 48];
  const sections = file.options.map((o) => {
    const rows = model(repoRoot, o, months)
      .map(
        (r) =>
          `| ${String(r.month)} | ${pct(r.totalBps)} | ${pct(r.projectBps)} | ${pct(r.founderBps)} |`,
      )
      .join('\n');
    return `### ${o.label}\n\n${o.description}\n\n| Month after TGE | Unlocked, whole supply | Unlocked and held by the project | Founder |\n| --- | --- | --- | --- |\n${rows}\n`;
  });
  return `# Vesting schedule options (not decisions)

**Generated from \`token/schedule-options.json\` and \`token/allocation.json\` by \`pnpm run build:options\`. Do not edit by hand.** Status: ${file.status}. These sets illustrate what each choice would mean for how much of the supply the project could sell. They are inputs for the founder and counsel, who decide; \`token/allocation.json\` still marks six schedules TBD, and nothing here changes that.

"Unlocked" means released from any lock, not circulating or sold. Percentages are shares of the 1,000,000,000 supply. Months are an approximation of the program's calendar-month schedule. "Held by the project" is the founder, treasury, development, marketing and operations allocations; community and ecosystem tokens are held by the project until distributed but are modelled separately, and liquidity is modelled as available at launch because it seeds the pool.

${sections.join('\n')}
## What the program can and cannot do

The vesting program locks one allocation for one beneficiary: a start (the cliff end) and an end, constant per-second release, nothing before the start. It can express every option above, with one schedule per allocation and a recipient address for each. It cannot express lump-sum unlocks, step releases, or releases conditional on events; those would need different code and a new audit. Locking an allocation with the program also fixes its recipient permanently.

## Reading the numbers

- **Today's specification** leaves 85% of the supply with no on-chain lock: only the 15% founder allocation is restricted.
- Locking the project allocations shrinks what the project could sell in the first year to the liquidity allocation, and makes the claim "the project cannot sell more than X before month Y" provable from the chain.
- No option removes the concentration: the project still controls most of the supply for years. The choice is how visible, gradual and enforceable the release is.
`;
}
