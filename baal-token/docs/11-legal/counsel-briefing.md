# Counsel briefing: BAAL

Prepared 2026-10-04 for the lawyer(s) the founder appoints. **Not legal advice; no legal review has been done.** Every statement below is a fact from this repository or an open question. Nothing is approved.

## 1. Status in one paragraph

BAAL is a planned Solana token. It does not exist: no mint, no liquidity, no trading, no sale, no listing. A static pre-launch website is prepared for `baal.baalvion.com` and says so. The operator is Baalvion Industries Private Limited (CIN U43121OD2025PTC048479, incorporated 11 March 2025, India). The founder wants to launch the token and be listed on public price trackers.

## 2. Token design (fixed unless the founder changes it)

| Item         | Value                                                                                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Network      | Solana, classic SPL Token                                                                                                                                                  |
| Supply       | 1,000,000,000, fixed; mint authority to be permanently revoked; no freeze authority                                                                                        |
| Decimals     | 9                                                                                                                                                                          |
| Allocation   | Founder/team 15%, treasury 20%, community/ecosystem 30%, future development 12%, liquidity 10%, marketing/partnerships 8%, operations reserve 5% (`token/allocation.json`) |
| Founder lock | 12-month cliff, then linear release to month 48                                                                                                                            |
| Other locks  | Not yet defined for the other six allocations                                                                                                                              |
| Public sale  | None designed                                                                                                                                                              |
| Rights       | BAAL gives no equity, ownership, revenue or asset rights in Baalvion (website says so)                                                                                     |
| Treasury     | 3-of-5 multisig design, at least three independent signers (not yet formed)                                                                                                |

## 3. Questions for counsel

Classification and regulation (India first, then target markets):

1. How is BAAL classified (virtual digital asset, security, commodity, other) in India, and in the US, EU, UK, Singapore, UAE if users there can acquire it? What follows from each?
2. Does creating, holding and distributing 1B tokens through Baalvion Industries create licensing, registration, FEMA/RBI, SEBI or FIU-IND (VDA service provider) obligations?
3. Which entity should mint and hold allocations: the company, a new entity, or a foundation? Does the 15% founder allocation create tax or related-party issues?
4. Tax treatment of the allocation, vesting releases and any liquidity funding, for the company and the founder.
5. Is a liquidity pool funded by the company a regulated activity? What disclosures apply?
6. Sanctions, KYC/AML obligations, and whether geo-blocking of the website or communications is needed.

Documents and conduct:

7. Review of the website's disclaimers (`/legal`, `/risks`, `/launch-status`), the privacy notice, and the terms. Is a waitlist (email only, no allocation promised) acceptable, and under which privacy law (DPDP Act 2023, GDPR)?
8. Marketing rules: what may be said about a token before and after launch; influencer and listing-platform communications.
9. Whether a pre-sale, presale reservation or airdrop would change the analysis. (None is planned. The founder was advised against one.)

Intellectual property:

10. Trademark search and filing for "BAAL" and the logo in India, the US and the EU. Note: Baal is a long-standing historical name; check existing marks and conflicts. The logo (inverted pentagram, ring, horns) was AI-generated; confirm ownership approach (human designer assignment).
11. Whether occult-themed branding affects banking, payment-processor, exchange or ad-network relationships, and how to mitigate.

Process:

12. Sign-off needed before the on-chain launch sequence, and who signs it (release gate `legal-counsel-approval`).
13. Contracts needed: auditor engagement, signer agreements for the multisig, beneficiary and recovery arrangements for vested tokens.

## 4. What exists to review

- Repository: `baal-token/` (branch `feat/baal-token-phase7-vesting-program`, local only).
- Website pages built from `website/src/`: `/legal`, `/risks`, `/launch-status`, `/contact`, `/waitlist`.
- Decisions: `docs/01-architecture/adr/`. Treasury: `docs/05-treasury/`. Launch events: `token/events.json` (ADR-010 separates TGE, announcement, liquidity and trading).
- Standing position: `docs/11-legal/README.md`.

## 5. What the founder will not do without counsel

Sell or pre-sell tokens, claim a price/market cap/audit/listing, deploy to mainnet, or announce a launch date.
