# BAAL launch status

Updated 2026-10-04. **This is the single authoritative status document.** The full assessment is in [docs/LAUNCH-READINESS-REPORT.md](docs/LAUNCH-READINESS-REPORT.md).

**BAAL is pre-launch: no production mint exists, nothing is trading, nothing is listed, nothing is for sale, and the vesting program is NOT AUDITED.** Nothing here may be quoted publicly as anything else.

Release gate for the vesting program: (3 of 14 met), all on the authors' own evidence; no independent audit exists. Final-configuration blockers appear in [token/final-token-config.json](token/final-token-config.json) and the [human approval checkpoint](docs/launch/human-approval-checkpoint.md). Approved for Mainnet: **no**.

## DONE

| Area                                | What exists                                                                                                                                                                                                                            | Where                                                            |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Token design                        | Classic SPL, 1,000,000,000 fixed, 9 decimals, mint authority to be removed, no freeze authority; allocations 15/20/30/12/10/8/5 (sum checked: exactly 100% and exactly the supply)                                                     | `token/allocation.json`, ADRs                                    |
| Final configuration                 | Generated from the sources; lists every unresolved item as a blocker; never approves itself                                                                                                                                            | `token/final-token-config.json`, `scripts/build-final-config.ts` |
| Human approval checkpoint           | Every permanent decision, with state, rendered from the config                                                                                                                                                                         | `docs/launch/human-approval-checkpoint.md`                       |
| Vesting program                     | Three instructions, no admin; builds to a 58 KB Solana binary; 50 Rust tests, clippy clean                                                                                                                                             | `contracts/baal-vesting/`                                        |
| Runtime harness                     | 26 long-window checks (real founder schedule), 47 hostile-account checks with exact error codes, glue mutation check                                                                                                                   | `contracts/baal-vesting/harness/`                                |
| Mint guard                          | Read-only; prints the mint plan only when every approval exists, refuses once a mint is recorded or exists on chain; tested with a fake RPC                                                                                            | `launch-tools/mint-guard.mjs`                                    |
| On-chain verifier                   | Two-provider agreement, genesis check, binary-hash check, upgrade-authority check, immutable evidence files; tested against tampering                                                                                                  | `launch-tools/verify-onchain.mjs`                                |
| Rehearsals (Devnet, throwaway keys) | Local validator; runs 1 and 3 (clean-tree build, byte-identical rebuild); Squads 3-of-5 as creation authority; time lock and signer rotation; CLI mint with failure scenarios; upgrade-authority removal; Orca pool, swap, fee harvest | `docs/07-deployment/`, `docs/liquidity/devnet-rehearsal.md`      |
| Audit package                       | Scope, architecture, threat model, authority matrix, deployment procedure, known risks (with static-analysis results), readiness checklist                                                                                             | `docs/audit/`                                                    |
| Legal package                       | Eight documents for counsel; no sign-off claimed                                                                                                                                                                                       | `docs/legal/`, `docs/11-legal/`                                  |
| Signer security                     | Policy, hardware-wallet, multisig, approval, emergency, onboarding                                                                                                                                                                     | `docs/security/`                                                 |
| Liquidity package                   | DEX comparison, procedure, sizing framework, lock and transparency policies                                                                                                                                                            | `docs/liquidity/`                                                |
| Listing package                     | Requirements by platform category, checklist, metadata proposal, evidence process, information sheet                                                                                                                                   | `docs/listings/`                                                 |
| Website                             | Informational site, PRE-LAUNCH on every page, approved logo, company X and LinkedIn, `founder@baalvion.com`                                                                                                                            | `website/`, online at baal.baalvion.com                          |
| Quality gate                        | One script runs format, lint, types, tests, scans, dependency audits, Rust and runtime suites, mutation checks                                                                                                                         | `scripts/quality-gate.sh`                                        |

## IN PROGRESS

Nothing is running. The readiness work is complete as far as it can go without outside parties.

## BLOCKED (by something outside the repository)

| Item                                                    | Blocked by                                                |
| ------------------------------------------------------- | --------------------------------------------------------- |
| Independent audit (gate 4)                              | No firm engaged                                           |
| Independent build and second operator (gates 5, 8, 9)   | A person other than the author                            |
| Legal approval (gate 13)                                | No counsel engaged                                        |
| Treasury signers (gate 12)                              | Five real people, hardware wallets                        |
| Six undefined vesting schedules                         | Founder decision                                          |
| Production mint, program id, vault (gates 6, 7, 10, 11) | Everything above; must not be created yet                 |
| Pool, trading, platform submissions                     | A verified mint, then counsel approval, then real trading |

## NEEDS HUMAN APPROVAL

1. Engage an auditor; accept an unpatchable vesting program (ADR-014) or change course after the audit.
2. Appoint counsel; decide the issuing and holding entity.
3. Name the five signers; decide recovery process, time lock and multisig admin policy ([worksheet](docs/05-treasury/signer-decisions.md)).
4. Define or deliberately hold the six undefined allocation schedules.
5. Founder-schedule beneficiary and custody.
6. Metadata update-authority handling and hosting.
7. Liquidity venue, pair, amount and lock policy.
8. Push the local branch and open a pull request (nothing has been pushed).
9. How the "Baal Launch" Phantom wallet is to be used: it is unfunded on Mainnet and Devnet and its type (software or hardware-backed) is unknown; see [hardware-wallet procedure](docs/security/hardware-wallet-procedure.md). Not recorded in the repository.
10. The final written approval to mint (`token/mainnet-approval.json`).

## NOT STARTED

Mainnet mint, vesting-program deployment, schedule creation, pool, trading, any platform submission, hardware-wallet rehearsal (a kit is written), second-operator rehearsal, metadata account, security mailbox, BAAL-specific social account, trademark search.

## Release gate (3 of 14 met)

| #   | Gate                                             | Status                  |
| --- | ------------------------------------------------ | ----------------------- |
| 1   | Implementation complete                          | **Met** (self-evidence) |
| 2   | Local tests pass                                 | **Met**                 |
| 3   | Internal security review                         | **Met** (self-review)   |
| 4   | Independent audit complete                       | Not met                 |
| 5   | Build reproduced by two independent builders     | Not met                 |
| 6   | Deployed program identity verified               | Not met                 |
| 7   | Upgrade authority verified empty                 | Not met                 |
| 8   | Rehearsal plan run in full twice                 | Not met                 |
| 9   | Independent operator reproduces                  | Not met                 |
| 10  | Production mint verified                         | Not met                 |
| 11  | Schedule accounts verified                       | Not met                 |
| 12  | Treasury signers approved (3 independent)        | Not met                 |
| 13  | Legal approval                                   | Not met                 |
| 14  | Public statements match chain and implementation | Not met                 |

## Commands

```bash
pnpm run verify                    # format, lint, types, tests, scans, build
sh scripts/quality-gate.sh         # everything, including Rust, harness, mutation, advisories
pnpm run build:final-config        # regenerate the final config and the approval checkpoint
node launch-tools/mint-guard.mjs --mint <ADDR> --vault <VAULT> --rpc <A> --rpc <B>
node launch-tools/verify-onchain.mjs --cluster mainnet-beta --mint <ADDR> --rpc <A> --rpc <B>
```

## Rules that stay in force

No keys or seed phrases in the repository, chat, CI or email. Devnet keys and multisigs are never reused on Mainnet. No public sale, pre-sale, booking or airdrop. No claim of price, listing, trading, audit, immutability or trustlessness before it is true and evidenced. Mainnet signing is by humans on hardware wallets. Dependencies are strict: audit, legal, security gates, then final approval, then the Mainnet mint, then verification, then liquidity, then real trading, then platform submissions.

## Website

`https://baal.baalvion.com` (the informational website, not the token) is online on the Baalvion VPS. Rollback copies of the previous files: `/opt/baalvion/sites/baal.bak-20261004T173042Z` (latest) and `...bak-20261004T143831Z` on the server. Only the static folder was changed at each deploy.
