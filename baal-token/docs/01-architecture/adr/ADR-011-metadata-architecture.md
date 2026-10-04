# ADR-011: Token metadata architecture (v1 recommendation, unverified)

**Status:** Proposed; design only. **Date:** 2026-10-04.

## Honest status of the research

This phase had **no network access**. None of the Metaplex or Solana documentation could be read, so no fact below is verified from a primary source. `token/metadata-architecture.json` keeps `researchStatus: "not-verified-no-network"` and the validator rejects any other value. The unknowns list is the work still to do.

## Recommendation (design reasoning, not documentation)

- Classic SPL Token mint ([ADR-001](ADR-001-classic-spl-token.md)) plus a separate metadata account from the Metaplex Token Metadata program, which is the arrangement wallets and explorers have historically read for classic SPL mints. **VERIFY** it is still current before relying on it.
- Stable `https` URI under a Baalvion-controlled domain pointing to a small JSON document (name, symbol, description, image, official website). No query strings or credentials.
- Explicit authority lifecycle, enforced as data:

| State            | Update authority                           | Mutable |
| ---------------- | ------------------------------------------ | ------- |
| pre-creation     | none exists                                | n/a     |
| devnet-rehearsal | throwaway devnet key                       | yes     |
| mainnet-initial  | multisig (never a single or transient key) | yes     |
| mainnet-final    | none (finalized)                           | **no**  |

- No unnecessary fields: royalties zero, no creators, no collection.
- Finalization (immutability) is irreversible, so it happens only after wallets and explorers have been seen to render the metadata correctly.
- Name and symbol are used only after a conflict check against existing tokens (not yet done).

## To verify from primary documentation before implementing

Metadata account model and derivation; update-authority behaviour and whether it can be transferred or renounced; how immutability is set and that it is irreversible; supported fields and length limits; URI JSON expectations; wallet and explorer compatibility; current program address, audit status and fees.

## Consequences

Nothing is created. The existing `token/metadata.json` stays a draft with placeholders.
