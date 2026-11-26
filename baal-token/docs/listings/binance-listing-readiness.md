# Binance listing readiness (prepared dossier)

Prepared 2026-10-06. **BAAL is not close to eligible for Binance, and nothing here is submitted.** This is the dossier assembled in advance, so that if and when the conditions are met, applying takes a day instead of weeks. It also states plainly what is missing. Related: [platform-requirements.md](platform-requirements.md), [submission-checklist.md](submission-checklist.md), [launch-information.md](launch-information.md).

## 1. How Binance says it works (sources and their quality)

| Point                                                                                                                                                                                                                                                                                                                                      | Source and quality                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Apply only through the **official online application forms** (direct listing; Launchpool; Launchpad for projects that have not yet generated a token). No agent, intermediary or private contact route                                                                                                                                     | Binance's own support page, read on 2026-10-06 (the page is undated; details may have changed)           |
| **The project founder or CEO must fill out the application**, because Binance needs to speak to the key person                                                                                                                                                                                                                             | Same                                                                                                     |
| Binance wants a **minimum viable product**, a "proven team, useful product, and large user base", regular progress updates, and (historically) integration with BNB and the BNB Chain ecosystem                                                                                                                                            | Same, and a Binance post by its former CEO, which is older; verify current criteria before relying on it |
| Do **not** ask for status updates, ask for a contact person, send whitepapers unsolicited, or promote ("shill") the coin to executives; pressure or attacks are penalised                                                                                                                                                                  | Same                                                                                                     |
| Binance contacts applicants **only by email**, from `listing@binance.com`, signed with its PGP key, and the email contains the **anti-phishing code** the applicant set on the form. Anything else is a scam                                                                                                                               | Same                                                                                                     |
| There is **no fixed listing fee** stated; the older post describes a proposed contribution, all donated to a charity foundation. Anyone selling "guaranteed Binance listing" is lying                                                                                                                                                      | Same (older post)                                                                                        |
| Most applications get no response; a response is not a promise                                                                                                                                                                                                                                                                             | The older post says so; treat as indicative                                                              |
| **Binance Alpha** (inside Binance Wallet) is a pre-listing discovery stage; over half of its tokens are on Solana; reported expectations include a registered legal entity, KYB, an audit by a recognised firm, a legal view that the token is not a security, a market maker, and real traction; conversion to spot is reported under 10% | Search-result summaries, several from listing-service marketing sites: **indicative only**               |

## 2. How BAAL measures against that, today

| Binance expects                                                              | BAAL today                                                     | Status              | What would change it                                                                           |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------- |
| Minimum viable product / a useful product                                    | No product; a token concept with no utility (the site says so) | **Missing**         | A real product or utility, which is a business decision outside this repository                |
| Proven, public team with a verifiable track record                           | The site names the company, not the founder or any team member | **Missing**         | The founder decides whether to be named publicly and what track record can be shown truthfully |
| Large active user base and community                                         | None; no BAAL-specific social account; waitlist closed         | **Missing**         | Time and honest community building                                                             |
| Audited smart contracts                                                      | The vesting program is **not audited**                         | **Missing**         | Independent audit                                                                              |
| Legal entity, KYB, legal view on classification                              | Entity exists; no counsel engaged; no classification           | **Missing**         | Counsel's memos and approval                                                                   |
| Token already trading with liquidity and volume                              | No token                                                       | **Missing**         | Launch, a verified pool, trading history                                                       |
| Market maker                                                                 | None; none engaged                                             | **Missing**         | Counsel-approved arrangement                                                                   |
| Public, verifiable on-chain facts                                            | Verification tooling built and tested; no Mainnet token        | **Ready (tooling)** | Launch                                                                                         |
| Tokenomics and vesting disclosure                                            | Written, with options for the six undefined schedules          | **Partial**         | The founder defines the six schedules                                                          |
| BNB / BNB Chain alignment (historical criterion)                             | BAAL is a **Solana** token                                     | **Mismatch**        | None: only Alpha-style routes suit Solana tokens                                               |
| A whitepaper or litepaper                                                    | None written                                                   | **Missing**         | Write after counsel reviews the claims                                                         |
| A contact set up for correspondence (founder email; PGP; anti-phishing code) | Founder email exists; no PGP key; no Binance account           | **To do**           | Founder, at application time                                                                   |

**Honest summary:** BAAL fails the first six rows regardless of effort on paper. A direct Binance listing is not a near-term objective; the realistic order is audit, legal, launch, a verified locked pool, months of real trading, a real product or utility, a public team, and only then an application.

## 3. Conditions the project sets before it applies (recommendations, not Binance's rules)

1. Mint and program verified from two providers; audit report published with no open high or critical finding.
2. Counsel's written approval of the launch model and of what is said to exchanges.
3. A verified liquidity pool with the lock published, and at least 90 days of genuine, unassisted trading history (no wash trading, no paid volume).
4. The founder has chosen to be public, with a truthful biography and track record, and a BAAL-specific account and community exist.
5. A defined product or utility, even a small one, stated truthfully.
6. The six allocation schedules are defined and disclosed, so the circulating supply is not "undetermined".
7. A market-making arrangement reviewed by counsel, if any.
8. The founder personally completes the form (Binance's rule).

## 4. The application dossier, prepared in advance

Assemble these. Every `TBD` stays empty until the fact exists and is verified. Nothing here may contain a price, volume, holder count, partnership, audit or listing claim that is not true and evidenced.

| Item                                                             | Source in the repository                                                                               | State                              |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| One-page overview (what BAAL is and is not)                      | [launch-information.md](launch-information.md) honest description                                      | Draft ready; update after launch   |
| Token facts (name, ticker, chain, decimals, supply, authorities) | `token/final-token-config.json`; mint address TBD                                                      | Ready except the mint address      |
| Contract and verification evidence                               | `launch-tools/verify-onchain.mjs` evidence files; [verification-evidence.md](verification-evidence.md) | TBD (after launch)                 |
| Tokenomics, vesting and allocation                               | `docs/03-tokenomics/`, `docs/legal/tokenomics-disclosure.md`                                           | Ready; six schedules to be defined |
| Audit report                                                     | `docs/audit/`                                                                                          | TBD (no audit)                     |
| Legal: entity documents, legal memos, KYB                        | Company registry data; counsel's memos                                                                 | TBD                                |
| Liquidity and lock evidence                                      | `docs/liquidity/lp-transparency-policy.md` items                                                       | TBD (after launch)                 |
| Market data (volume, holders, liquidity depth)                   | Public trackers                                                                                        | TBD (after trading)                |
| Team and founder profile                                         | The founder's choice                                                                                   | TBD                                |
| Roadmap and product description                                  | Website roadmap (current text is about the token)                                                      | Partial                            |
| Whitepaper or litepaper                                          | None                                                                                                   | TBD                                |
| Community and user metrics                                       | None                                                                                                   | TBD                                |
| Correspondence setup                                             | Founder email; PGP key and anti-phishing code                                                          | To do                              |

## 5. Prepared answers for the form (to be reviewed by counsel before use)

| Field                        | Prepared answer                                                                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project name and ticker      | BAAL                                                                                                                                               |
| Chain and standard           | Solana, classic SPL Token                                                                                                                          |
| Contract address             | TBD (after launch, verified)                                                                                                                       |
| Total and circulating supply | 1,000,000,000 fixed; circulating: state the verified figure only once the schedules exist, never an estimate                                       |
| Decimals and authorities     | 9; mint authority removed; no freeze authority; verified on chain                                                                                  |
| Website and socials          | https://baal.baalvion.com; the BAAL-specific accounts once created                                                                                 |
| One-line description         | "BAAL is a fixed-supply Solana token associated with the Baalvion vision. It carries no equity, ownership or revenue rights." (counsel to approve) |
| Team                         | TBD (the founder's decision)                                                                                                                       |
| Audit                        | TBD; never "audited" before the report exists                                                                                                      |
| Legal entity                 | Baalvion Industries Private Limited, India (CIN U43121OD2025PTC048479)                                                                             |
| Use case                     | TBD: the site states honestly that BAAL has no function today; do not invent one                                                                   |

## 6. Rules while preparing

Use only the official forms; never pay anyone for a listing; do not contact Binance executives or ask for status; do not promote BAAL to them; do not disclose any listing before Binance announces it; keep every statement true.

## 7. Realistic timeline

None can be promised. The audit and counsel run in parallel for roughly two to three months; trading history adds at least three months after launch; a product and a public team are separate undertakings. Binance's own process then takes weeks to months, with no guarantee. Binance Alpha or any other Solana-friendly route has similar prerequisites.
