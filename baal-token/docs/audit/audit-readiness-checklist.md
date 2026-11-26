# Audit readiness checklist

Updated 2026-10-04. A box is ticked only with evidence. **Ready to start an audit engagement: the code and package are; the items marked OPEN are not, and several need a person.**

## A. Code and tests

- [x] Source frozen at a named commit (record the 40-hex hash in the engagement letter)
- [x] `Cargo.lock` committed, toolchain pinned (`rust-toolchain.toml`: 1.99.0), `#![forbid(unsafe_code)]` in both crates
- [x] Rust tests (50) pass; clippy clean with `-D warnings`
- [x] Runtime harness: 26 long-window and 47 hostile-account checks pass, each with its exact error code
- [x] Core and glue mutation checks run; survivors explained ([known-risks](known-risks.md))
- [x] Compute budget measured: CreateSchedule 47,131 CU, Claim 13,953 CU
- [x] A build without the compiled-in constants fails (CI step)
- [ ] OPEN: CI runs the harness (G1)
- [x] GitHub Actions pinned by commit hash (G2)

## B. Documentation

- [x] [Scope](audit-scope.md), [architecture](architecture.md), [threat model](threat-model.md), [authority matrix](authority-matrix.md), [deployment procedure](deployment-procedure.md), [known risks](known-risks.md)
- [x] [Security spec](../security/vesting-program-security-spec.md) and [auditor checklist](../security/vesting-program-audit-checklist.md)
- [x] Internal self-review recorded (not independent) and its two findings closed
- [x] Public site wording corrected to match Devnet rehearsals and redeployed

## C. Rehearsals and evidence

- [x] Local validator run; Devnet runs 1 and 3 (fresh keys, clean-tree build, byte-identical rebuild on one machine)
- [x] Multisig as creation authority on Devnet (Squads 3-of-5, throwaway keys)
- [x] CLI mint rehearsal with failure scenarios and a tampering provider ([record](../07-deployment/mint-rehearsal-2026-10-04.md))
- [x] Upgrade-authority removal rehearsed and verified from two providers
- [x] Verifier run on real Mainnet accounts through two independent providers (not BAAL; [record](../07-deployment/mainnet-verifier-tool-test-2026-10-04.md))
- [x] Liquidity venues rehearsed on Devnet: Orca, Raydium (Burn & Earn), Meteora (permanent lock, chain refuses withdrawal)
- [ ] OPEN: a second person reproduces the build and the rehearsal (G3)
- [ ] OPEN: hardware-wallet signing rehearsed (G5)
- [ ] OPEN: claim through a multisig as the founder beneficiary (carry-forward C1)

## D. Needs the audit engagement itself

- [ ] Engage an independent firm; agree scope, price, timeline, publication
- [x] Verified-build procedure chosen: pinned container ([verified-build.md](verified-build.md)); [ ] auditor to confirm or replace (G6)
- [ ] Production constants (mint, vault) exist, so the deployed-bytes checks can be run
- [ ] Final report naming the commit and binary hash; no open high or critical finding
- [ ] Re-review of fixes

Do not describe the project as audited, in any document or on the website, until the final report exists and is published.
