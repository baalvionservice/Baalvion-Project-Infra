# ADR-012: Token metadata lifecycle (classic SPL + Metaplex Token Metadata)

**Status:** Accepted as a design decision; nothing is created. **Date:** 2026-10-04. Builds on [ADR-001](ADR-001-classic-spl-token.md) and [ADR-011](ADR-011-metadata-architecture.md).

## Decision

1. **Mint:** classic SPL Token, 9 decimals, mint authority revoked, no freeze authority (ADR-001/002/003).
2. **Metadata mechanism:** Metaplex Token Metadata. The Metadata account is a PDA derived from the mint, so it adds nothing to the mint itself and never alters supply or authorities.
3. **Standard:** Fungible. Metaplex assigns it automatically to a token with at least one decimal and no Edition account; it cannot be set by hand.
4. **On-chain fields:** name (<= 32 bytes), symbol (<= 10), URI (<= 200), `seller_fee_basis_points` = 0. **No creators, no collection, no uses**: they are optional in the program, and BAAL is not an NFT. No NFT-specific fields.
5. **Off-chain JSON:** a small stable document with `name`, `symbol`, `description`, `image` (the fields Metaplex documents for fungibles); optionally the official website. No query strings, credentials or tracking.
6. **Storage and URI:**
   - During stabilization the URI may be a stable `https` URL on a Baalvion-controlled domain so mistakes can be fixed.
   - **Before finalization** the final JSON and image are published to permanent content-addressed storage (Metaplex recommends Arweave) and the on-chain URI is updated to that permanent address. Finalizing a URI that points at a mutable web server would leave the on-chain record "immutable" while its content is not.
7. **Update authority:** none exists before creation; a throwaway key on devnet only; on Mainnet a **multisig** (never a single or transient key) while mutable.
8. **Finalization:** `isMutable` is flipped to false only after (a) wallets and explorers are observed to render the token correctly, (b) the name/symbol conflict check is done, (c) the permanent URI is in place, and (d) the founder records the finalization event. The change is irreversible (the program rejects flipping back). Until that event is recorded, no document may say the metadata is immutable; the validator and tests reject `mainnet-final` without a recorded finalization.

## Verified facts and sources (2026-10-04)

Recorded with URLs in `token/metadata-architecture.json` (`verifiedFacts`): Metaplex docs for the Token Metadata overview, token standards, token update and create-a-token pages, and the `metaplex-foundation/mpl-token-metadata` repository (commit `353d01b`, 2026-09-15): `pda.rs`, `state/metadata.rs`, `state/data.rs`, `processor/metadata/update_metadata_account_v2.rs`.

## Not verified (do not rely on these)

- Which wallets and explorers display the metadata of a classic SPL mint today (to be observed on devnet, not assumed).
- Name/symbol conflict status.
- The Token Metadata program's audit status, upgrade authority and current fees.
- Practical rotation of the update authority to a multisig (the docs list "update authority reassignment" among updatable fields; it has not been exercised).

## Consequences

`token/metadata.json` stays a draft. The architecture file stays in `design` state with `currentState: "pre-creation"` and `finalization.status: "not-occurred"`; nothing on-chain exists. Metadata creation and finalization remain blocked by the same release gates as the rest of the launch.
