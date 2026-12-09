# Launch readiness report

Generated 2026-10-04 for the BAAL repository on branch `feat/baal-token-phase7-vesting-program` (local, unpushed). **BAAL is not launched. No Mainnet mint, pool, trade or listing exists, the vesting program is NOT AUDITED, and no legal approval exists.** This report says how far the preparation has come and exactly what remains. It does not say the project is ready to launch, because it is not.

## 1. Overall readiness: 50%

How the number is made: seven tracks, each a checklist of concrete items written down in section 13; a track's readiness is the share of its items done; the overall figure is the plain mean. **It counts checklist items, not risk and not time. It is not a probability of launch, and the remaining items are weighted equally though some (the audit, counsel, the signers) take far longer than others.** Most of what is left is outside engineering's control.

| Track                                  | Done | Total | Readiness |
| -------------------------------------- | ---- | ----- | --------- |
| Engineering                            | 20   | 25    | 80%       |
| Security                               | 4    | 10    | 40%       |
| Legal                                  | 7    | 14    | 50%       |
| Operational                            | 3    | 11    | 27%       |
| Mainnet                                | 3    | 9     | 33%       |
| Liquidity                              | 9    | 13    | 69%       |
| Listing                                | 6    | 12    | 50%       |
| **Overall (mean of the seven tracks)** |      |       | **50%**   |

Release gates: **3 of 14 met** (gates 1 to 3, on the authors' own evidence). Final-configuration blockers: **21** (`token/final-token-config.json`). Approved for Mainnet: **no**.

## 2. Engineering readiness

The vesting program, its tests, the runtime harness, the mint guard, the verifier, the final-config generator and the CLI mint, upgrade-authority, multisig and pool rehearsals are built and passing. The verifier was also run against real Mainnet accounts through two independent providers (not BAAL: no BAAL mint exists), and a decision-support model quantifies the vesting options. GitHub Actions are now pinned by commit hash and a pinned-container build procedure exists ([verified-build](audit/verified-build.md)): two container builds matched, but the macOS build differs, so only the container build is canonical. Remaining: CI does not run the harness, no independent builder has reproduced anything, metadata creation and the site's mint-publishing mechanism are not built, six allocations have no vesting rules (the founder decides; see [options](03-tokenomics/schedule-options.md)), and the verifier does not yet read pools. See section 13.

## 3. Security readiness

The audit package is complete ([docs/audit](audit/audit-scope.md)). Static analysis: `cargo audit` shows 0 vulnerabilities and 3 upstream warnings in `solana-program`'s own tree; the TypeScript package has no known vulnerabilities; the test-only harness has advisories that never ship. An internal self-review found no defects (weak evidence). **No independent audit exists; no independent build or second operator has reproduced anything; hardware-wallet signing has never been rehearsed.**

## 4. Legal readiness

The package is prepared ([docs/legal](legal/README.md)): purpose, tokenomics disclosure, risk disclosure, claims reviews, jurisdiction and liquidity questions, and a counsel checklist. Drafts of the privacy policy, terms of use, waitlist consent, restricted-jurisdictions options and issuer statement are written for markup, with every legal decision flagged, and a counsel pack with a 24-hour versus longer-term brief exists ([LAWYER-BRIEF](legal/LAWYER-BRIEF.md)). **No lawyer has been engaged and nothing is approved.** The website carries claims counsel must review (list in [website-claims-review](legal/website-claims-review.md)); its stale vesting wording was corrected and redeployed. Concentration is the headline disclosure issue and is now quantified: 85% of supply has no on-chain lock at launch and 45% is unlocked and held by the project, because six of seven allocations have no schedule. The options model shows what each choice would change; the choice is the founder's.

## 5. Operational readiness

Signer, hardware-wallet, multisig, approval and emergency procedures are written ([docs/security](security/signer-policy.md)); multisig creation, time lock and signer rotation were rehearsed on Devnet with throwaway keys. A hardware-wallet rehearsal kit and guidance on using a Phantom "launch wallet" are written. **No signer is chosen, no drill has been run with real devices, and there is no security mailbox or BAAL-specific account.**

## 6. Mainnet readiness

A deterministic, guarded, rehearsed mint procedure exists ([deployment procedure](audit/deployment-procedure.md), `launch-tools/mint-guard.mjs`); the verifier proves the final state from two providers and writes evidence. The guard refuses today (see below). **The mint must not happen**: audit, legal, signers and approval are all missing, and the production constants (mint and vault addresses) do not exist, so the production program cannot be built.

Guard output today: it prints "REFUSED" and lists the unmet conditions; this is tested.

## 7. Liquidity readiness

Comparison, procedures, sizing framework, LP lock and transparency policies are written ([docs/liquidity](liquidity/dex-comparison.md)). Orca, Raydium and Meteora were all rehearsed on Devnet with test tokens: on Meteora the chain itself refused to withdraw permanently locked liquidity, and on Raydium the LP moved into the lock program with a Fee Key NFT. **No venue, pair, amount or lock is decided; no pool exists, and no pool was ever created from a multisig or hardware wallet.**

## 8. Listing readiness

Requirements for explorers, wallets, aggregators, analytics, DEX interfaces and exchanges are researched ([docs/listings](listings/platform-requirements.md)) with the quality of each source marked; checklists, metadata and evidence processes are ready. **BAAL is eligible for none of them; no submission has been made; none can be until a verified mint and real trading exist.**

## 9. Exact blockers

1. Independent audit not engaged or complete (gate 4).
2. Build not reproduced by two independent builders; no second operator (gates 5, 9); rehearsal plan not run in full twice (gate 8).
3. Counsel not engaged; no written approval (gate 13).
4. Five signers not chosen, attested or equipped; hardware not rehearsed (gate 12).
5. Six of seven allocations have no vesting schedule; no wallet roles recorded.
6. Production mint, vault and program id do not exist (gates 6, 7, 10, 11).
7. Final-configuration blockers: 21 listed in `token/final-token-config.json` and [the approval checkpoint](launch/human-approval-checkpoint.md).
8. Public statements not yet checked against chain state (gate 14).

## 10. Exact human decisions required

| Decision                                                                                                                      | Who                                | Where to record                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------- |
| Engage an independent auditor; accept an unpatchable program (ADR-014) or change course after the audit                       | Founder                            | Audit engagement; new ADR                                                                     |
| Appoint counsel; decide issuer and holder entity                                                                              | Founder                            | [counsel checklist](legal/legal-counsel-checklist.md)                                         |
| Name the five signers, recovery process, time lock, multisig admin policy                                                     | Founder                            | [signer worksheet](05-treasury/signer-decisions.md)                                           |
| Vesting rules for treasury, community, development, liquidity, marketing, operations (or a decision to hold them unscheduled) | Founder with counsel               | `token/allocation.json`                                                                       |
| Founder-schedule beneficiary and its custody/recovery                                                                         | Founder                            | Approval record                                                                               |
| Metadata update-authority handling and hosting                                                                                | Founder                            | [token metadata](listings/token-metadata.md)                                                  |
| Liquidity venue, pair, amount, lock                                                                                           | Founder with counsel               | [sizing](liquidity/liquidity-sizing-framework.md), [lock policy](liquidity/lp-lock-policy.md) |
| Security contact, BAAL-specific socials, waitlist provider                                                                    | Founder                            | Website                                                                                       |
| Final written approval to mint                                                                                                | Founder, counsel, auditor, signers | `token/mainnet-approval.json`                                                                 |

## 11. Exact commands and procedures remaining

Run by humans, in order, only after every blocker above is cleared (each is rehearsed; none has been run on Mainnet):

1. `pnpm run build:final-config` shows no blockers; `token/mainnet-approval.json` complete and naming the commit.
2. Two builders build the program with the production constants; compare hashes.
3. `node launch-tools/mint-guard.mjs --mint <ADDR> --vault <VAULT> --rpc <A> --rpc <B>` prints the plan (or refuses).
4. Follow the printed plan: create the mint, create the vault token account, mint 1,000,000,000, remove the mint authority.
5. `node launch-tools/verify-onchain.mjs --cluster mainnet-beta --mint <ADDR> ... --evidence-out <NEW FILE>` from two providers, then a second person.
6. Deploy the vesting program, remove its upgrade authority, verify with `--expect-program-sha256`.
7. Create the founder schedule from the multisig; inspect it.
8. Publish the mint on the website verify page; announce "not yet trading".
9. Create the pool per the [procedure](liquidity/pool-creation-procedure.md); publish the [transparency items](liquidity/lp-transparency-policy.md).
10. Only after real trading exists: the [submission checklist](listings/submission-checklist.md).

## 12. Estimated timeline by dependency

**These are my estimates, not commitments, and the external durations are the least certain: ask each firm and lawyer for their own dates.** Work marked parallel can run at the same time.

| Dependency                                                                  | Estimate                                                                                                                | Runs in parallel with |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Engage auditor, audit, fixes, re-review                                     | 6 to 12 weeks end to end (quotes first; availability varies)                                                            | Legal, signers        |
| Counsel engaged; memos; disclosures; approval                               | 3 to 8 weeks                                                                                                            | Audit, signers        |
| Choose and equip five signers; Devnet rehearsal with real devices           | 2 to 4 weeks                                                                                                            | Audit, legal          |
| Define the six vesting schedules                                            | days of decision once the founder and counsel agree                                                                     | Everything            |
| Second operator build and rehearsal                                         | days once a person is found and the audited commit exists                                                               | After audit freeze    |
| Mainnet approval, mint, vesting deployment, schedule creation, verification | 1 to 2 days of human sessions once everything above is done                                                             | Not parallel          |
| Pool creation and a first real trade                                        | Days after the mint is verified and counsel approves                                                                    | After mint            |
| Platform submissions and responses                                          | Weeks, outcomes uncertain; some trackers index automatically within minutes of trading, others review for days or weeks | After trading         |

**Critical path: the audit with re-review, then final approval, then the mint.** Realistically that is about **2 to 3 months** from engagement to a Mainnet mint if nothing is found that forces a redesign; a serious finding (or a decision to define the other schedules differently) moves it. Listings follow trading and cannot be scheduled.

## 13. What each readiness percentage counts

**Engineering**

- [x] Vesting program implemented (3 instructions, no admin)
- [x] Rust tests, clippy clean
- [x] Core mutation check run
- [x] Runtime harness: long-window (26) and hostile-account (47) suites
- [x] Glue mutation check
- [x] Final token configuration generator and approval checkpoint
- [x] Mint guard with refusal and re-execution protection, tested
- [x] On-chain verifier: evidence files, binary hash, two providers, tamper detection
- [x] Mint procedure rehearsed with the real CLI on Devnet, with failure scenarios
- [x] Upgrade-authority removal rehearsed and verified
- [x] Multisig as creation authority, time lock and signer rotation rehearsed
- [x] Liquidity pool rehearsed on Devnet (Orca)
- [x] Docs consistency and quality-gate script
- [ ] CI runs the runtime harness
- [x] GitHub Actions pinned by commit hash
- [x] Reproducible-build procedure chosen and tested in a pinned container (same operator)
- [x] Launch-day website change checklist tool
- [x] Approved-legal-page publishing mechanism (the build refuses drafts)
- [x] Website accessibility defects fixed and redeployed (home page 100)
- [ ] Token metadata account creation rehearsed
- [ ] Vesting rules defined for the six undefined allocations
- [ ] Verifier extended to read the pool and LP holder
- [x] Verifier tested on real Mainnet with two independent providers (non-BAAL mint and program)
- [x] Vesting-schedule options modelled with a tested decision-support tool
- [ ] Site mechanism to publish the mint from a verified record

**Security**

- [x] Audit package complete (scope, architecture, threats, authorities, procedure, risks, checklist)
- [x] Internal self-review recorded
- [x] Static analysis and dependency scans run and recorded
- [x] Known risks documented honestly
- [ ] Independent audit firm engaged
- [ ] Independent audit complete, no open high or critical finding
- [ ] Build reproduced byte-identical by two independent builders
- [ ] Second operator reproduces a rehearsal
- [ ] Hardware-wallet signing rehearsed
- [ ] Verified-build procedure agreed with the auditor

**Legal**

- [x] Legal package prepared (8 documents, no sign-off claimed)
- [x] Website and marketing claims reviewed internally and flagged
- [x] Concentration quantified for counsel (schedule options model)
- [x] Website claims corrected to match facts and redeployed
- [x] Position on sales, booking and payment recorded with counsel questions
- [x] Privacy policy, terms of use, waitlist consent, restricted-jurisdictions and issuer drafts prepared for lawyer markup
- [x] Counsel pack (printable HTML and PDF) with a 24-hour versus longer-term brief, plus an unlisted noindex page
- [ ] Counsel engaged
- [ ] Classification memo per jurisdiction
- [ ] Disclosures and website approved
- [ ] Privacy notice and waitlist decision
- [ ] Trademark search for name and logo
- [ ] Issuer and holder entity decided
- [ ] Written approval of the launch and liquidity model

**Operational**

- [x] Signer, hardware-wallet, multisig, approval and emergency procedures written
- [x] Multisig creation, time lock and rotation rehearsed on Devnet
- [x] Hardware-wallet rehearsal kit and launch-wallet guidance written
- [ ] Signer decisions made (who, recovery, time lock)
- [ ] Five signers selected and attested
- [ ] Hardware wallets bought and set up by each signer
- [ ] Hardware-wallet Devnet rehearsal
- [ ] Lost-device and quorum-loss drill
- [ ] Security contact mailbox published
- [ ] BAAL-specific social account created
- [ ] Incident contacts and out-of-band channel set

**Mainnet**

- [x] Mainnet mint procedure written, rehearsed and guarded
- [x] Verifier proves the final state from two providers (tested on Devnet)
- [x] Human approval checkpoint generated from the config
- [ ] All 14 release gates met
- [ ] Final config blockers cleared
- [ ] Mainnet approval record signed by humans
- [ ] Production constants (mint, vault) exist
- [ ] Audit, legal and signers complete
- [ ] Mainnet mint created and verified

**Liquidity**

- [x] DEX comparison researched
- [x] Pool creation procedure
- [x] Sizing framework
- [x] LP lock policy
- [x] LP transparency policy
- [x] Orca pool rehearsed on Devnet
- [x] Raydium CPMM and Burn & Earn rehearsed on Devnet
- [x] Meteora DAMM v2 permanent lock rehearsed on Devnet (chain refuses withdrawal)
- [ ] Venue, pair, amount and lock decided
- [x] LP lock executed on Devnet
- [ ] Verifier reads LP and lock
- [ ] Counsel approval of the liquidity model
- [ ] Mainnet pool exists

**Listing**

- [x] Platform requirements researched (explorers, wallets, aggregators, analytics, DEX, CEX)
- [x] Submission checklist
- [x] Metadata proposal
- [x] Evidence process
- [x] Launch information sheet
- [x] Logo assets (SVG, 200, 512)
- [ ] Metadata JSON hosted and metadata account live
- [ ] BAAL-specific socials
- [ ] Verified mint published
- [ ] Real trading exists
- [ ] Any platform submission made
- [ ] Any platform approval received

## 14. Quality gate results

Run on 2026-10-04 with `sh scripts/quality-gate.sh` (the script is in the repository). **All 19 stages passed on the final run.**

| Stage                                                                                             | Result                                                                             |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Formatting (Prettier)                                                                             | Pass                                                                               |
| Lint (ESLint, strict type-checked rules)                                                          | Pass                                                                               |
| Type check (tsc)                                                                                  | Pass                                                                               |
| TypeScript tests (mint guard, docs consistency, final config, release gate, website and the rest) | Pass: 339 tests, 0 failed (346 after the later change set below)                   |
| Secret scan (built-in Solana-aware scanner)                                                       | Pass                                                                               |
| Workflow policy (no deploy, mint, signing or Mainnet path in CI)                                  | Pass                                                                               |
| Configuration validation and website build                                                        | Pass                                                                               |
| Final config and approval checkpoint regenerate byte-identically                                  | Pass                                                                               |
| Deployment guard refuses to deploy                                                                | Pass                                                                               |
| Dependency audit (pnpm)                                                                           | Pass: no known vulnerabilities                                                     |
| Rust tests                                                                                        | Pass: 50                                                                           |
| Rust clippy with `-D warnings`                                                                    | Pass                                                                               |
| Rust advisory scan (`cargo audit`)                                                                | Pass: 0 vulnerabilities, 3 upstream warnings ([known risks](audit/known-risks.md)) |
| Program refuses to build without the compiled-in constants                                        | Pass                                                                               |
| Runtime harness build                                                                             | Pass                                                                               |
| Runtime harness: long-window                                                                      | Pass: 26 checks                                                                    |
| Runtime harness: hostile accounts                                                                 | Pass: 47 checks                                                                    |
| Core mutation check                                                                               | Pass (16 of 17 killed; the survivor is the documented one)                         |
| Glue mutation check                                                                               | Pass (3 killed; 2 proven-equivalent survivors)                                     |

**Re-run after the later change set (2026-10-04, evening):** that round added the schedule-options model and tests, the Raydium and Meteora rehearsal records, the Mainnet verifier tool test, and documentation; it changed no Rust, program, harness or verifier code. `pnpm run verify` (format, lint, type check, secret scan, workflow policy, configuration validation, website build and all tests) was re-run and passed with **346 tests, 0 failed**. The Rust, runtime-harness, mutation and advisory stages were not re-run because their inputs did not change; they were last run in the full 19-stage pass above.

**What the gate caught (fixed):** on its first run it failed twice. A documentation-consistency check flagged a sentence that read like a claim of being listed (it was about a list of blockers); I reworded the sentence rather than loosen the check. And `cargo audit` was not on the PATH the script used; the script now fails with an explicit install instruction instead of an obscure error. Both were rerun to a clean pass. Earlier in the session the same discipline caught a `git archive` run that silently dropped the tests (the repository marks tests `export-ignore`), so gate evidence is taken from real checkouts.

**Checks not in the gate, and results:** verifier against Devnet, including tamper detection through a faithful and a tampering relay; the mint guard against a fake RPC server (tests above); a CLI mint, upgrade-authority removal, multisig time lock and rotation, and an Orca pool rehearsed on Devnet ([records](07-deployment/mint-rehearsal-2026-10-04.md), [multisig](07-deployment/devnet-multisig-admin-run-2026-10-04.md), [pool](liquidity/devnet-rehearsal.md)). **The verifier has not been run against two real independent Mainnet providers** (no Mainnet mint exists).

**What the gate does not prove:** that the program is correct (that is the audit's job), that any statement is legally acceptable, or that anything is ready to launch.

## 15. Limits of this report

It is based on this repository, the Devnet rehearsals and sources read on 2026-10-04 (several platform pages returned errors and are marked search-sourced). It is not an audit, a legal opinion or a prediction. Every number in section 1 can be recomputed from section 13.
