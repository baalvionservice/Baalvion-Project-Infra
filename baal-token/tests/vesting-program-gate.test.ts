import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { REPO_ROOT } from '../token/src/guards.ts';
import {
  GATE_CONDITION_IDS,
  parseVestingProgramGate,
  vestingProgramBlockers,
} from '../token/src/vesting-program-gate.ts';
import { load, mutate } from './helpers.ts';

const gateDoc = load('token', 'vesting-program-gate.json');

describe('vesting program release gate', () => {
  it('blocks production today: NOT AUDITED, and no gate that needs an outside party or a chain is met', () => {
    const gate = parseVestingProgramGate(gateDoc);
    assert.equal(gate.conditions.length, 14);
    assert.equal(gate.auditStatus, 'NOT AUDITED');
    assert.equal(gate.deploymentStatus, 'BLOCKED');
    // Gates 1-3 are engineering work the authors can evidence themselves. Gates 4-14 need an
    // independent auditor, independent operators, a real chain, signers or counsel; they may
    // only change by a deliberate edit of this test together with the evidence.
    const outside = GATE_CONDITION_IDS.slice(3);
    const blockers = vestingProgramBlockers(gate);
    for (const id of outside) {
      assert.equal(gate.conditions.find((c) => c.id === id)?.status, 'not-met', id);
      assert.ok(
        blockers.some((b) => b.startsWith(`${id}:`)),
        id,
      );
    }
    assert.ok(blockers.some((b) => b.startsWith('audit status is "NOT AUDITED"')));
    assert.ok(blockers.length >= outside.length + 1);
  });

  it('cannot be satisfied by flipping a status: evidence is mandatory', () => {
    const forged = mutate(gateDoc, (d) => {
      const open = d.conditions.find((c: { status: string }) => c.status === 'not-met');
      open.status = 'met';
      open.evidence = null;
    });
    assert.throws(() => parseVestingProgramGate(forged), /without evidence/);
  });

  it('stays blocked while the audit status is not an independently completed audit', () => {
    const all = mutate(gateDoc, (d) => {
      for (const c of d.conditions) {
        c.status = 'met';
        c.evidence = 'recorded elsewhere';
      }
    });
    const blockers = vestingProgramBlockers(parseVestingProgramGate(all));
    assert.equal(blockers.length, 1);
    assert.match(blockers[0] ?? '', /audit status is "NOT AUDITED"/);
  });

  it('rejects dropped, reordered or unknown conditions', () => {
    assert.throws(() => parseVestingProgramGate(mutate(gateDoc, (d) => d.conditions.pop())));
    assert.throws(() => parseVestingProgramGate(mutate(gateDoc, (d) => d.conditions.reverse())));
    assert.throws(() =>
      parseVestingProgramGate(mutate(gateDoc, (d) => (d.conditions[3].id = 'audit-ish'))),
    );
  });
});

const docs = [
  'docs/security/vesting-program-security-spec.md',
  'docs/security/vesting-program-audit-checklist.md',
  'docs/07-deployment/vesting-program-devnet-rehearsal.md',
  'docs/07-deployment/vesting-program-release-gate.md',
  'docs/01-architecture/adr/ADR-014-vesting-program-upgrade-authority.md',
  'contracts/baal-vesting/README.md',
];

describe('vesting program documentation honesty', () => {
  it('every document exists and states the audit status', () => {
    for (const d of docs) {
      const text = readFileSync(join(REPO_ROOT, d), 'utf8');
      if (!d.endsWith('ADR-014-vesting-program-upgrade-authority.md'))
        assert.match(text, /NOT AUDITED/, d);
    }
  });

  it('banned production claims appear only where they are being refused', () => {
    const banned = /\b(audited|secure|fully secure|trustless|immutable)\b/i;
    const refusing =
      /\b(not|never|no|nor|neither|until|unless|only after|before|must not|cannot|without|refus|banned|claim|hides?|prove|untrusted|insecure|means? nothing)\b|NOT AUDITED/i;
    for (const d of docs) {
      const lines = readFileSync(join(REPO_ROOT, d), 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (banned.test(line) && !refusing.test(line))
          assert.fail(`${d}:${i + 1} uses a banned claim word outside a refusal: ${line.trim()}`);
      });
    }
  });

  it('the program has no secrets, keypairs or deployment scripts', () => {
    const root = join(REPO_ROOT, 'contracts', 'baal-vesting');
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((n) => {
        if (n === 'target' || n === 'node_modules') return [];
        const p = join(dir, n);
        return statSync(p).isDirectory() ? walk(p) : [p];
      });
    for (const f of walk(root)) {
      assert.doesNotMatch(f, /keypair|wallet|\.key$|\.pem$|id\.json/i, f);
      if (/\.(rs|toml|md|py|json)$/.test(f)) {
        const text = readFileSync(f, 'utf8');
        assert.doesNotMatch(text, /solana program deploy|solana-keygen|spl-token create-token/, f);
      }
    }
  });
});
