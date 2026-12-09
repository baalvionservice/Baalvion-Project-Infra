# Crypto-discovery eligibility and submission pack

Checked 2026-10-04. **BAAL is pre-launch. No mint, liquidity, trading or listing exists.** Nothing below may be submitted until the stated precondition is true, and no submission may state otherwise.

## Evidence quality

`support.coingecko.com`, `support.coinmarketcap.com` and `cryptorank.io` returned HTTP 403 to the automated fetcher, so their pages were not read directly. The findings for those platforms come from search-engine summaries of their official pages and must be re-read by a human on the live page before submitting. CoinPaprika's and DEX Screener's pages were fetched directly; CoinCodex was found through search results only. Rules change; treat every row as "verify on submission day".

## Matrix

| #   | Platform      | Accepts pre-launch?                                                                                                                            | Needs live mint?                   | Needs trading/liquidity?                                                             | Fee                                                                                               | Method                                                                                                                            | BAAL status today                                                                                                             |
| --- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1   | CoinGecko     | Only a "Preview Listing", which needs a clear TGE date/time backed by verifiable official announcements (search-sourced)                       | Not for preview                    | Yes for a normal listing (active trading on a tracked exchange; otherwise auto-fail) | None stated for the standard request                                                              | Listing request form                                                                                                              | **BLOCKED**: no TGE date exists (TGE not defined/approved). Preview becomes possible once one does                            |
| 2   | CoinMarketCap | Untracked/preview and unverified tiers exist; tracked listing needs public trading on a tracked exchange with material volume (search-sourced) | Yes for tracked                    | Yes                                                                                  | Free; CMC says it sanctions no paid listing services                                              | Support-site request form                                                                                                         | **BLOCKED UNTIL TGE/MARKET**                                                                                                  |
| 3   | CryptoRank    | Not established (official criteria unreadable)                                                                                                 | Unknown                            | Unknown                                                                              | Unknown                                                                                           | Submission form (details not verified)                                                                                            | **UNKNOWN**: human must read the live form                                                                                    |
| 4   | CoinCodex     | No evidence of a pre-launch route for a coin                                                                                                   | Token logo/supply/website fields   | Needs a market pair on an exchange CoinCodex supports                                | Not established                                                                                   | Request form (email, name, ticker, 200x200 PNG logo, description, website, whitepaper or FAQ, market pair, total supply, socials) | **BLOCKED UNTIL TGE/MARKET**                                                                                                  |
| 5   | CoinPaprika   | A "presale token" inquiry route exists on the contact form; criteria not published on that page                                                | Contract address asked on the form | Must be tradable on a supported exchange; may require recent volume                  | Free for standard request (search-sourced)                                                        | coinpaprika.com/add/ form, contact@coinpaprika.com                                                                                | **BLOCKED UNTIL TGE/MARKET** for a normal listing; presale route is for token sales, which BAAL does not run (no public sale) |
| 6   | GeckoTerminal | Needs a pool                                                                                                                                   | Yes                                | Yes (pool must exist)                                                                | "Update Token Info" is paid (US$199 fast pass, search-sourced); pool indexing itself is automatic | Update Token Info form; info must be on the official site                                                                         | **BLOCKED UNTIL POOL EXISTS**                                                                                                 |
| 7   | DEX Screener  | No                                                                                                                                             | Yes                                | Pool plus at least one transaction; listing is automatic and free                    | Free; "Enhanced Token Info" is a paid optional product                                            | Automatic                                                                                                                         | **BLOCKED UNTIL POOL + 1 TRADE**                                                                                              |
| 8   | DEXTools      | Not researched                                                                                                                                 | Expected                           | Expected                                                                             | Unknown                                                                                           | Unknown                                                                                                                           | **BLOCKED UNTIL POOL EXISTS**                                                                                                 |

**Conclusion: BAAL is eligible for none of the eight today.** The "5 platforms" objective cannot be met honestly before TGE. The only pre-TGE route found is a CoinGecko Preview Listing, and it needs a founder-approved, publicly announced TGE date, which depends on every release gate (audit, treasury, legal) being cleared. Do not announce a TGE date to obtain a preview listing before the gates support it.

## What blocks the earliest possible submission

1. A founder/counsel-approved TGE date (ADR-010 separates website launch, TGE, liquidity and trading).
2. A real production mint and a pool (platforms 2, 4, 5, 6, 7, 8 all key off these).
3. An independently audited vesting program or an approved alternative (see `token/vesting-program-gate.json`: 3 of 14 gates met on the authors' own evidence, 11 not met including the independent audit).

## Submission fields BAAL can already supply truthfully

Reuse verbatim; add nothing that is not true.

| Field                | Value                                                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Name / ticker        | BAAL                                                                                                                                     |
| Network / standard   | Solana, classic SPL Token                                                                                                                |
| Total supply         | 1,000,000,000                                                                                                                            |
| Decimals             | 9                                                                                                                                        |
| Freeze authority     | None (design)                                                                                                                            |
| Mint authority       | To be permanently revoked at launch (design, not yet done)                                                                               |
| Allocation           | `token/allocation.json` (single source of truth)                                                                                         |
| Circulating supply   | Undetermined: six allocation schedules are still TBD. Do not submit a figure                                                             |
| Website              | Production URL, once chosen (HUMAN)                                                                                                      |
| Contract/mint        | **None yet.** Never submit a placeholder                                                                                                 |
| Logo                 | **None approved** (`branding/README.md`). Platforms need 200x200 PNG; brand decision is HUMAN                                            |
| Socials              | None decided (HUMAN)                                                                                                                     |
| Description (honest) | "BAAL is a planned Solana token associated with the Baalvion vision. It is pre-launch: no token has been created and it is not trading." |

Do not claim audited, immutable, trustless or secure; do not give a price or market cap.

## Human actions that unblock discovery

1. Choose the domain and approve production deployment of the static site (`website/DEPLOYMENT.md`).
2. Approve a logo and token image; decide official social accounts and a security contact address.
3. Counsel decision on the legal/privacy pages and waitlist provider.
4. Complete the on-chain release path (audit, hardware-wallet treasury, TGE decision) before any mint exists.
5. On submission day, read each platform's live criteria and form yourself.
