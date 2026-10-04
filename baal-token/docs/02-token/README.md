# 02 Token

| Property         | Value                                                                         |
| ---------------- | ----------------------------------------------------------------------------- |
| Symbol / name    | BAAL / BAAL (name is a placeholder pending founder confirmation)              |
| Standard         | Classic SPL Token (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`)             |
| Decimals         | 9                                                                             |
| Total supply     | 1,000,000,000 BAAL = 10^18 base units                                         |
| Mint authority   | Revoked permanently after the one-time mint                                   |
| Freeze authority | None                                                                          |
| Metadata         | Draft in `token/metadata.json`; image and URL are placeholders until approved |
| Mint address     | None. No token exists.                                                        |

Machine-readable definition: [token/allocation.json](../../token/allocation.json). The metadata schema is enforced by `token/src/metadata.ts` (name <= 32 chars, symbol 2-10 uppercase, no promissory language, https-only URLs without credentials, placeholders forbidden once `published`).

BAAL does not represent equity, ownership, revenue rights, or assets of Baalvion.

See also: [ADR-010 TGE definition and event separation](../01-architecture/adr/ADR-010-tge-definition-and-event-separation.md) and [ADR-011 metadata architecture](../01-architecture/adr/ADR-011-metadata-architecture.md). Token generation, liquidity, trading and market-data submission are separate events; creating the token does not create demand, value, liquidity or a listing.

See also: [ADR-012 metadata lifecycle](../01-architecture/adr/ADR-012-metadata-metaplex-lifecycle.md) and [Solana authority verification](solana-authority-verification.md) (Phase 4, verified 2026-10-04).
