import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { REPO_ROOT } from '../token/src/guards.ts';
import { buildFinalConfig, renderApprovalCheckpoint } from '../token/src/final-config.ts';

const read = (...p: string[]): string => readFileSync(join(REPO_ROOT, ...p), 'utf8');

describe('final token configuration', () => {
  const config = buildFinalConfig(REPO_ROOT);

  it('allocations equal exactly 100% and exactly the fixed supply', () => {
    assert.equal(config.allocationTotals.percent, '100');
    assert.equal(config.allocationTotals.tokens, '1000000000');
    assert.equal(config.allocationTotals.baseUnits, '1000000000000000000');
    assert.equal(config.allocationTotals.equalsSupply, true);
    assert.equal(config.token.decimals, 9);
    assert.equal(config.token.totalSupplyTokens, '1000000000');
  });

  it('every allocation row is internally consistent (tokens x 10^9 = base units)', () => {
    for (const a of config.allocations)
      assert.equal(BigInt(a.tokens) * 10n ** 9n, BigInt(a.baseUnits), a.id);
  });

  it('is never approved for Mainnet while blockers exist, and says why', () => {
    assert.equal(config.approvedForMainnet, false);
    assert.equal(config.status, 'NOT-APPROVED-FOR-MAINNET');
    assert.ok(config.blockers.length > 0);
    assert.ok(config.blockers.some((b) => /undefined \(TBD\)/.test(b)));
    assert.ok(config.blockers.some((b) => /No wallet address/.test(b)));
    assert.ok(config.blockers.some((b) => /No legal approval/.test(b)));
    assert.ok(
      config.blockers.some((b) => /Release gate not met: independent-audit-complete/.test(b)),
    );
  });

  it('commits no wallet address and no key material', () => {
    const json = JSON.stringify(config);
    for (const a of config.allocations)
      assert.equal(a.walletAddress, 'not-committed-supplied-at-approval');
    // The only base58 string allowed is the public classic Token program id.
    const stripped = json.replaceAll(config.token.tokenProgram, '');
    assert.doesNotMatch(stripped, /[1-9A-HJ-NP-Za-km-z]{43,88}/);
  });

  it('states the permanent authority end state', () => {
    assert.match(config.authorityRequirements.mintAuthority, /^none/);
    assert.match(config.authorityRequirements.freezeAuthority, /^none/);
    assert.match(config.authorityRequirements.vestingProgramUpgradeAuthority, /^none/);
    assert.match(config.authorityRequirements.vestingCreationAuthority, /3-of-5/);
  });

  it('the committed files equal what the generator produces (no drift)', () => {
    assert.equal(read('token', 'final-token-config.json'), `${JSON.stringify(config, null, 2)}\n`);
    assert.equal(
      read('docs', 'launch', 'human-approval-checkpoint.md'),
      renderApprovalCheckpoint(config),
    );
  });
});
