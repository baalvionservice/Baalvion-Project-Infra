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

describe('metadata architecture (design, unverified)', () => {
  it('committed architecture is valid and unverified', () => {
    assert.equal(validateMetadataArchitecture(good).ok, true);
    assert.equal(good['status'], 'design');
    assert.equal(good['researchStatus'], 'not-verified-no-network');
    assert.ok(good['unknowns'].length >= 6);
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

  it('cannot claim research is verified without a network', () => {
    assert.match(
      errorsOf(mutate(good, (d) => (d['researchStatus'] = 'verified'))),
      /not-verified-no-network/,
    );
  });
});
