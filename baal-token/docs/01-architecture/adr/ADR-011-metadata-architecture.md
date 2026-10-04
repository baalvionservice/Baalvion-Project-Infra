# ADR-011: Token metadata architecture (v1 recommendation, unverified)

**Status:** Proposed; design only (facts verified in Phase 4). **Date:** 2026-10-04.

## Status of the research

Phase 4 (2026-10-04) verified the Metaplex facts from the current Metaplex documentation and the `mpl-token-metadata` source (commit `353d01b`, 2026-09-15). They are recorded as dated `verifiedFacts` in `token/metadata-architecture.json` (`researchStatus: "verified-online"`). Items still **not** verified are listed under `unknowns` there: wallet/explorer rendering, name/symbol conflicts, the metadata program's audit status and fees, and per-wallet URI hosting expectations. The lifecycle decision that builds on these facts is [ADR-012](ADR-012-metadata-metaplex-lifecycle.md).

## Recommendation (design reasoning, not documentation)

- Classic SPL Token mint ([ADR-001](ADR-001-classic-spl-token.md)) plus a separate metadata account from the Metaplex Token Metadata program. Verified: the Metadata account is a PDA derived from the mint and is attached to it; wallet and explorer rendering is **not** yet verified.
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

## Verified in Phase 4 (see the JSON for sources and dates)

- Metadata PDA seeds (`"metadata"`, program id, mint); program `metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s`.
- Limits: name 32, symbol 10, URI 200.
- A token with no Edition account and at least one decimal is the Fungible standard (BAAL: 9 decimals); the standard is set automatically.
- Only the update authority can update, only while mutable; `isMutable` can only be flipped to false, so finalization is irreversible.
- Off-chain JSON: name, symbol, description, image; Metaplex recommends Arweave-class storage.
- `creators` and `collection` are optional; `seller_fee_basis_points` is a required field and is set to 0.

## Consequences

Nothing is created. The existing `token/metadata.json` stays a draft with placeholders.
