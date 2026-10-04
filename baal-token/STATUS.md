# BAAL status

Updated 2026-10-04. **BAAL is pre-launch: no production mint exists, nothing is trading, nothing is listed, nothing is for sale, and the vesting program is NOT AUDITED.** Nothing here may be quoted publicly as anything else.

## One-line summary

Engineering on the vesting program is finished to the point where only outside parties can move it forward. The website is built and ready to publish. Everything left is audit, legal, people, hardware, and the human-signed Mainnet steps.

## Done

| Area                | What exists                                                                                                                                                                    | Where                                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Token design        | Classic SPL, 1,000,000,000 fixed supply, 9 decimals, mint authority to be revoked, no freeze authority, allocations 15/20/30/12/10/8/5                                         | `token/allocation.json`, ADR-001 to 014                                                                                                   |
| Founder schedule    | 0% before a 12-month cliff, then constant per-second release to month 48, exact remainder at the end (Option A)                                                                | ADR-013                                                                                                                                   |
| Vesting program     | Three instructions, no admin, no upgrade authority in production design; builds to a 58 KB Solana binary                                                                       | `contracts/baal-vesting/`                                                                                                                 |
| Tests               | 50 Rust tests, clippy clean, core mutation check (16 of 17 killed; the survivor is documented), 320 TypeScript tests                                                           | `pnpm run verify`                                                                                                                         |
| Runtime harness     | 26 long-window checks (real founder schedule, leap day, cliff edges) and 47 hostile-account checks with exact error codes; glue mutation check                                 | `contracts/baal-vesting/harness/`                                                                                                         |
| Devnet rehearsals   | Run 1, run 3 (fresh keys, clean-tree build, byte-identical rebuild), and a Squads 3-of-5 multisig acting as creation authority                                                 | `docs/07-deployment/devnet-*.md`                                                                                                          |
| Release gates       | Gates 1 to 3 recorded as met on the authors' own evidence                                                                                                                      | `token/vesting-program-gate.json`                                                                                                         |
| Internal review     | Self-review, no defects found, two informational findings closed                                                                                                               | `docs/security/internal-security-review-2026-10-04.md`                                                                                    |
| Website             | Static site for `baal.baalvion.com`, PRE-LAUNCH on every page, no price or listing claims, approved logo, company X and LinkedIn, `founder@baalvion.com` and the Virar address | `website/`, `website/DEPLOYMENT.md`                                                                                                       |
| Logo                | Approved by the founder; no trademark search done                                                                                                                              | `branding/`                                                                                                                               |
| Listing research    | Eligibility matrix for eight platforms and a submission pack                                                                                                                   | `docs/10-roadmap/discovery-eligibility.md`                                                                                                |
| Launch-day tools    | Read-only on-chain verifier (`launch-tools/`), post-mint playbook (site, pool, discovery)                                                                                      | `launch-tools/`, `docs/10-roadmap/post-mint-playbook.md`                                                                                  |
| Packs for outsiders | Counsel briefing, auditor scope, signer decisions worksheet, Mainnet launch sequence (draft)                                                                                   | `docs/11-legal/`, `docs/security/audit-scope.md`, `docs/05-treasury/signer-decisions.md`, `docs/07-deployment/mainnet-launch-sequence.md` |

## Release gate (3 of 14 met)

| #   | Gate                                                 | Status                        | Who can close it                                        |
| --- | ---------------------------------------------------- | ----------------------------- | ------------------------------------------------------- |
| 1   | Implementation complete                              | **Met** (self-evidence)       | done                                                    |
| 2   | Local tests pass                                     | **Met** (commit `7dcb83a729`) | done                                                    |
| 3   | Internal security review                             | **Met** (self-review)         | done                                                    |
| 4   | Independent audit complete                           | Not met                       | outside auditor                                         |
| 5   | Build reproduced by two independent builders         | Not met                       | a second person on another machine                      |
| 6   | Deployed program identity verified                   | Not met                       | after a Mainnet deploy                                  |
| 7   | Upgrade authority verified empty                     | Not met                       | after a Mainnet deploy                                  |
| 8   | Rehearsal plan run in full twice                     | Not met                       | full plan including every section, plus second operator |
| 9   | Independent operator reproduces                      | Not met                       | a second person                                         |
| 10  | Production mint verified                             | Not met                       | after the human-signed mint                             |
| 11  | Schedule accounts verified                           | Not met                       | after creation                                          |
| 12  | Treasury signers approved (3 independent)            | Not met                       | founder and five real signers                           |
| 13  | Legal approval                                       | Not met                       | counsel                                                 |
| 14  | Public statements match the implementation and chain | Not met                       | final check before announcing                           |

## In progress

- Nothing is running. The Devnet keys and multisig remain as rehearsal-only infrastructure.

## Pending and blocked

| Item                                                                                                                                       | Blocked by                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Independent audit                                                                                                                          | Founder must send `docs/security/audit-scope.md` to firms and engage one  |
| Legal review                                                                                                                               | Founder must appoint counsel and send `docs/11-legal/counsel-briefing.md` |
| Five Mainnet signers, recovery process, time lock                                                                                          | Founder decisions: `docs/05-treasury/signer-decisions.md`                 |
| Hardware wallets                                                                                                                           | After the signers are chosen; each signer buys their own                  |
| Second independent rehearsal and independent build                                                                                         | A person other than the author                                            |
| Claim through a multisig (carry-forward C1)                                                                                                | Include in the independent operator's run                                 |
| Production mint, program deploy, schedules                                                                                                 | All gates, signers and counsel; human-signed, outside CI                  |
| Pool, trading, tracker listings (CoinGecko, CoinMarketCap, CryptoRank, CoinCodex, CoinPaprika; then GeckoTerminal, DEX Screener, DEXTools) | Trading must exist first; none will accept BAAL before then               |
| BAAL-specific X account, security contact, waitlist provider                                                                               | Founder                                                                   |
| Trademark search for "BAAL" and the logo                                                                                                   | Counsel                                                                   |

## Human actions required (in order)

1. Check the live website from a phone, and decide the waitlist, the `security@` mailbox and a BAAL-specific X account.
2. Send the auditor scope to shortlisted firms; send the counsel briefing to a lawyer.
3. Decide the five signers, the replacement and recovery process, and the time lock.
4. Create a BAAL-specific X account and a `security@` mailbox.
5. Find a second person to build and rehearse independently.
6. After the above, with every gate met: sign the Mainnet steps on hardware wallets.

## Rules that stay in force

No keys or seed phrases in the repository, chat, CI or email. Devnet keys are never reused on Mainnet. No public sale, pre-sale or "booking". No claim of price, listing, trading, audit, immutability or trustlessness before it is true and evidenced. Mainnet signing is by humans on hardware wallets.

## Rehearsal-only Devnet records (public addresses only)

Run 1 program `CM3yKXPabBPmJgshPBrS1ms9A53WddfvTbeFBL91p4g8`; run 3 program `HJ9JRuoWJGPjrVafGAkeuCLpCszTGFpM1NXLhDB61tBz`; multisig run program `5dmXvsAZfJyEnEix7YDGaj5o4PhdMCeWm3bUCcECcL9i` with multisig `HVM5PZPjcDEA3aJ6LswW1f7HfoZnA21siAt3np7uLMBU`. All are throwaway and worthless.

## Website: live

`https://baal.baalvion.com` is live on the Baalvion VPS (`app-baal-site` container, Caddy route, Cloudflare in front). The site was first published earlier on 2026-10-04; it was refreshed from this repository's build (commit `80eefec16e`, built with `BAAL_SITE_URL=https://baal.baalvion.com`) with the approved logo, company X and LinkedIn links, `founder@baalvion.com`, the Virar address, and the gate table showing 3 met and 11 not met. Checked on the live URL: all pages return 200, an unknown path returns 404, the logo is served as `image/svg+xml`, the strict content-security and HSTS headers are present, the PRE-LAUNCH banner shows, and the old investor-relations address is gone.

Only the static folder `/opt/baalvion/sites/baal` was changed; the compose file and Caddyfile were not touched. Rollback: the previous files are in `/opt/baalvion/sites/baal.bak-20261004T143831Z` on the server (copy them back over `/opt/baalvion/sites/baal/`).

Not pushed to GitHub: the work is on the local branch `feat/baal-token-phase7-vesting-program` only. Nothing in this repository has been pushed or opened as a pull request.
