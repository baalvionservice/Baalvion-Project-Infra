import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, it } from 'node:test';
import { REPO_ROOT } from '../token/src/guards.ts';

function markdownFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === 'target' || name === '.git')
      continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...markdownFiles(full));
    else if (name.endsWith('.md')) out.push(full);
  }
  return out;
}

describe('documentation consistency', () => {
  const files = markdownFiles(REPO_ROOT);

  it('every relative markdown link resolves to an existing file or folder', () => {
    const broken: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = (m[1] ?? '').split('#')[0] ?? '';
        if (target === '' || /^(https?:|mailto:|tel:)/.test(target)) continue;
        if (!existsSync(join(dirname(file), target)))
          broken.push(`${relative(REPO_ROOT, file)} -> ${target}`);
      }
    }
    assert.deepEqual(broken, []);
  });

  it('every launch document that the readiness work promises exists', () => {
    const required = [
      'STATUS.md',
      'docs/LAUNCH-READINESS-REPORT.md',
      'docs/launch/human-approval-checkpoint.md',
      'docs/legal/LAWYER-WORKFLOW.md',
      'docs/legal/LAWYER-BRIEF.md',
      'docs/legal/glossary-for-counsel.md',
      'docs/legal/facts-sheet.md',
      'docs/listings/binance-listing-readiness.md',
      'scripts/lawyer-pack.sh',
      ...[
        'audit-scope',
        'architecture',
        'threat-model',
        'deployment-procedure',
        'authority-matrix',
        'known-risks',
        'audit-readiness-checklist',
      ].map((n) => `docs/audit/${n}.md`),
      ...[
        'token-purpose',
        'tokenomics-disclosure',
        'risk-disclosure',
        'website-claims-review',
        'marketing-claims-review',
        'jurisdiction-questions',
        'liquidity-and-launch-questions',
        'legal-counsel-checklist',
      ].map((n) => `docs/legal/${n}.md`),
      ...[
        'signer-policy',
        'hardware-wallet-procedure',
        'multisig-procedure',
        'emergency-recovery-procedure',
        'transaction-approval-policy',
        'signer-onboarding-checklist',
      ].map((n) => `docs/security/${n}.md`),
      ...[
        'dex-comparison',
        'pool-creation-procedure',
        'liquidity-sizing-framework',
        'lp-lock-policy',
        'lp-transparency-policy',
        'devnet-rehearsal',
      ].map((n) => `docs/liquidity/${n}.md`),
      ...[
        'platform-requirements',
        'submission-checklist',
        'token-metadata',
        'verification-evidence',
        'launch-information',
      ].map((n) => `docs/listings/${n}.md`),
    ];
    const missing = required.filter((p) => !existsSync(join(REPO_ROOT, p)));
    assert.deepEqual(missing, []);
  });

  it('STATUS.md reports the same gate count as the release-gate record', () => {
    const gate = JSON.parse(
      readFileSync(join(REPO_ROOT, 'token', 'vesting-program-gate.json'), 'utf8'),
    ) as {
      conditions: { status: string }[];
    };
    const met = gate.conditions.filter((c) => c.status === 'met').length;
    const status = readFileSync(join(REPO_ROOT, 'STATUS.md'), 'utf8');
    assert.match(
      status,
      new RegExp(`\\(${String(met)} of ${String(gate.conditions.length)} met\\)`),
    );
  });

  it('no document claims the project is audited, launched or trading without negation', () => {
    const risky =
      /\b(is|are|was|has been|now)\s+(fully\s+)?(audited|launched|live|trading|listed)\b/i;
    const offenders: string[] = [];
    for (const file of files) {
      const rel = relative(REPO_ROOT, file);
      if (
        !/^(STATUS|README)\.md$|^docs\/(launch|listings|liquidity|legal|audit|security)\//.test(rel)
      )
        continue;
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        const hit = risky.exec(line);
        if (!hit) return;
        const before = line
          .slice(Math.max(0, hit.index - 40), hit.index + hit[0].length)
          .toLowerCase();
        if (
          /\b(not|never|no|nothing|nobody|none|until|unless|before|only after|once|if|when|cannot|must|until the)\b/.test(
            before,
          )
        )
          return;
        offenders.push(`${rel}:${String(i + 1)}: ${line.trim().slice(0, 120)}`);
      });
    }
    assert.deepEqual(offenders, []);
  });
});
