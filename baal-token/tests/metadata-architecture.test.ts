import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateMetadataArchitecture } from '../token/src/metadata-architecture.ts';
import { load, mutate } from './helpers.ts';

const good = load('token', 'metadata-architecture.json');
const errorsOf = (doc: unknown): string => {
  const r = validateMetadataArchitecture(doc);
  assert.equal(r.ok, false);
  return r.errors.join('\n');
};

describe('metadata architecture (design, Metaplex facts verified 2026-10-04)', () => {
  it('committed architecture is valid, verified online and still pre-creation', () => {
    assert.equal(validateMetadataArchitecture(good).ok, true);
    assert.equal(good['status'], 'design');
    assert.equal(good['researchStatus'], 'verified-online');
    assert.equal(good['currentState'], 'pre-creation');
    assert.equal(good['finalization'].status, 'not-occurred');
    assert.ok(good['unknowns'].length >= 4);
    const limits = good['verifiedFacts'].find((f: { id: string }) => f.id === 'field-limits');
    assert.match(limits.fact, /32.*10.*200/);
  });

  it('every authority state is explicit and ends immutable', () => {
    const byId = Object.fromEntries(good['authorityStates'].map((s: { id: string }) => [s.id, s]));
    assert.equal(byId['pre-creation'].isMutable, null);
    assert.equal(byId['devnet-rehearsal'].isMutable, true);
    assert.equal(byId['mainnet-initial'].isMutable, true);
    assert.equal(byId['mainnet-final'].isMutable, false);
    assert.equal(byId['mainnet-final'].updateAuthority, 'none-after-finalization');
  });

  it('rejects a missing, reordered or mutable-at-the-end state', () => {
    assert.match(
      errorsOf(mutate(good, (d) => d['authorityStates'].pop())),
      /authorityStates must be exactly/,
    );
    assert.match(
      errorsOf(mutate(good, (d) => (d['authorityStates'][3].isMutable = true))),
      /mainnet-final must be immutable/,
    );
    assert.match(
      errorsOf(mutate(good, (d) => (d['authorityStates'][2].updateAuthority = ''))),
      /updateAuthority must be stated explicitly/,
    );
  });

  it('forbids a single key as the Mainnet update authority', () => {
    assert.match(
      errorsOf(
        mutate(good, (d) => (d['authorityStates'][2].updateAuthority = 'single-founder-key')),
      ),
      /must be a multisig, never a single key/,
    );
  });

  it('no unnecessary mutable fields: no royalties, creators or collection', () => {
    assert.match(
      errorsOf(
        mutate(
          good,
          (d) => (d['fields'] = d['fields'].filter((f: { name: string }) => f.name !== 'creators')),
        ),
      ),
      /"creators" must be omitted/,
    );
    assert.match(
      errorsOf(
        mutate(
          good,
          (d) =>
            (d['fields'].find((f: { name: string }) => f.name === 'sellerFeeBasisPoints').decision =
              'set'),
        ),
      ),
      /sellerFeeBasisPoints must be decided as "zero"/,
    );
  });

  it('verified-online research must cite dated https sources', () => {
    assert.match(
      errorsOf(mutate(good, (d) => (d['verifiedFacts'] = []))),
      /must list its verifiedFacts/,
    );
    assert.match(
      errorsOf(mutate(good, (d) => (d['verifiedFacts'][0].source = 'http://x'))),
      /source must be an https URL/,
    );
    assert.match(
      errorsOf(mutate(good, (d) => (d['researchStatus'] = 'verified'))),
      /researchStatus must be/,
    );
  });

  it('metadata cannot be immutable or final before the finalization event', () => {
    assert.match(
      errorsOf(mutate(good, (d) => (d['currentState'] = 'mainnet-final'))),
      /cannot be mainnet-final before the finalization event/,
    );
    assert.match(
      errorsOf(mutate(good, (d) => (d['finalization'].status = 'occurred'))),
      /finalization event can only be recorded in the mainnet-final state/,
    );
    const both = mutate(good, (d) => {
      d['currentState'] = 'mainnet-final';
      d['finalization'].status = 'occurred';
    });
    // Even a consistent claim is rejected: nothing exists on-chain in this phase.
    assert.match(errorsOf(both), /currentState must be pre-creation/);
  });
});
