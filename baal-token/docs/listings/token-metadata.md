# Token metadata

**Proposed, not published. The mint does not exist and `token/metadata.json` still reads `PLACEHOLDER_NOT_PUBLISHED`.** On Solana, wallets and explorers read a Metaplex Token Metadata account (name, symbol, URI) and the JSON at the URI (description, image). The architecture decision is in ADR-011 and ADR-012; the update-authority decision is open.

## Proposed fields

| Field             | Value                                                                                                            | Note                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| name              | BAAL                                                                                                             |                                                                                                                |
| symbol            | BAAL                                                                                                             | Check ticker uniqueness on trackers before launch; Jupiter weighs ticker uniqueness                            |
| decimals          | 9                                                                                                                | Fixed by the mint                                                                                              |
| description       | "BAAL is a Solana token associated with the Baalvion vision. It carries no equity, ownership or revenue rights." | Counsel to approve; no price, return or utility claims                                                         |
| image             | `https://baal.baalvion.com/logo-512.png` (final URL to be confirmed)                                             | Square 512x512 PNG; the current file is about 114 KB, above the ~100 KB some forms prefer: optimise before use |
| external_url      | `https://baal.baalvion.com`                                                                                      |                                                                                                                |
| metadata JSON URI | `https://baal.baalvion.com/token.json` (to be published with the site)                                           | Must be a permanent, controlled URL; a dead URL hides the logo in wallets                                      |

## Proposed JSON (draft, not live)

```json
{
  "name": "BAAL",
  "symbol": "BAAL",
  "description": "BAAL is a Solana token associated with the Baalvion vision. It carries no equity, ownership or revenue rights.",
  "image": "https://baal.baalvion.com/logo-512.png",
  "external_url": "https://baal.baalvion.com",
  "properties": {
    "category": "image",
    "files": [{ "uri": "https://baal.baalvion.com/logo-512.png", "type": "image/png" }]
  }
}
```

## Decisions still open (founder with counsel)

1. **Update authority.** Keep it on the treasury multisig (so a wrong URL can be fixed) or remove it (the metadata can never change). An unrevoked authority can change the name, symbol and image later; if kept it must be disclosed and held by the multisig. Mutable metadata has no effect on supply or balances.
2. **Where the JSON and image are hosted.** The website is the proposed host; it needs a change to serve `token.json`, a deploy approval, and a commitment to keep it live.
3. **Creating the metadata account** is an extra transaction after the mint; it must be rehearsed on Devnet and verified before announcing.

## Assets

`branding/baal-mark.svg`, `baal-mark-200.png` (CoinCodex), `baal-mark-512.png` (Solscan-style forms), `baal-mark-1024.png` (on the founder's machine). Approved by the founder as the BAAL mark; no trademark search done.
