# Audit scope: BAAL token launch

Updated 2026-10-04. **AUDIT STATUS: NOT AUDITED. Nothing is deployed to Mainnet.** Nothing in this package may describe the project as audited, secure, trustless or immutable. The audit itself must be performed by an independent, qualified security firm; this is the brief to send them.

Package contents: [architecture](architecture.md), [threat model](threat-model.md), [authority matrix](authority-matrix.md), [deployment procedure](deployment-procedure.md), [known risks](known-risks.md), [readiness checklist](audit-readiness-checklist.md).

## 1. What is being audited

| #   | Component                                                                     | Location                                                                                                                         | Priority |
| --- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 1   | Vesting program (the only custom on-chain code): three instructions, no admin | `contracts/baal-vesting/crates/vesting-core/src/`, `contracts/baal-vesting/programs/baal-vesting/src/lib.rs` (about 1,175 lines) | Critical |
| 2   | The binary build and its reproducibility                                      | `Cargo.toml`, `Cargo.lock` (203 crates), `rust-toolchain.toml`, `harness/build.sh`                                               | Critical |
| 3   | Mint creation and authority-removal procedure (spl-token CLI, human-signed)   | [deployment-procedure.md](deployment-procedure.md), `launch-tools/mint-guard.mjs`                                                | Critical |
| 4   | Authority design: mint, freeze, program upgrade, schedule creation, multisig  | [authority-matrix.md](authority-matrix.md), ADR-009, ADR-014                                                                     | Critical |
| 5   | On-chain verifier and evidence format                                         | `launch-tools/verify-onchain.mjs`                                                                                                | High     |
| 6   | Final token configuration and approval gate                                   | `token/final-token-config.json`, `token/src/final-config.ts`, `token/allocation.json`                                            | High     |
| 7   | CI/CD and repository safeguards (no deploy path, secret scanning)             | `.github/workflows/baal-token-ci.yml`, `ci/`, `scripts/scan-secrets.ts`                                                          | Medium   |
| 8   | Dependencies                                                                  | Rust: 203 crates; TypeScript package: dev-only; harness: test-only                                                               | Medium   |
| 9   | Launch documentation: do the public claims match the code and the chain       | `docs/`, `website/`                                                                                                              | Medium   |

**Out of scope but assumed:** the Solana runtime, the classic SPL Token program, the System program, the multisig product (Squads) and wallets. The Squads multisig should be reviewed by its own published audits; state which versions are relied on.

## 2. Review requests (specific)

1. **Authority control.** Only the compiled creation authority can create schedules; nothing can alter or cancel an existing schedule; the multisig vault works as that authority (Devnet record). Check that no instruction path exists beyond the three documented.
2. **Vesting calculations.** The constant-rate math (`math.rs`): the 12-month cliff, per-second rate, final remainder, leap days, the 1,096-day founder window, overflow at the 10^18 maximum, rounding always in the beneficiary's disfavour by under one second of rate.
3. **Claim logic.** Beneficiary-only, exactly `vested - claimed`, no early or double claim, destination must belong to the beneficiary, behaviour when the clock moves backwards, account substitution.
4. **Admin and multisig changes.** The program has no admin by design. Assess what a change of the multisig's members or threshold does to future schedules and to the compiled authority (it cannot rotate).
5. **Emergency behaviour.** There is no pause, cancel, revoke or rescue by design. Confirm that, state the failure modes it leaves (a defect in a final program; a lost beneficiary key; tokens sent to a vault by mistake), and comment on the no-upgrade-authority decision (ADR-014).
6. **Mint procedure.** Review the human procedure for any step where a single actor or a mistake could leave a live mint authority, a freeze authority, a second mint, or the wrong network.
7. **Verifier and guard.** Can the verifier pass on a wrong state? Can the guard print the plan too early? Is the evidence file trustworthy as a record?
8. **Build integrity.** Two independent builds must be byte-identical and equal the deployed bytes. Propose the verified-build procedure.
9. **Supply-chain and CI.** Review dependency risk (known warnings are in [known-risks.md](known-risks.md)) and the CI configuration.

## 3. Evidence supplied

Source at a named commit; build instructions; the Rust suite (50 tests, golden vectors, mutation script); the runtime harness (`contracts/baal-vesting/harness`: 26 long-window checks, 47 hostile-account checks with exact error codes, glue mutation check); the internal self-review ([internal-security-review](../security/internal-security-review-2026-10-04.md), by the authors, not independent); the [security spec](../security/vesting-program-security-spec.md) and [checklist](../security/vesting-program-audit-checklist.md); Devnet records ([run 1](../07-deployment/devnet-run-2026-10-04.md), [multisig](../07-deployment/devnet-multisig-run-2026-10-04.md), [run 3 and long-window](../07-deployment/devnet-run-3-and-long-window-2026-10-04.md), [local validator](../07-deployment/local-validator-run-2026-10-04.md)); the CLI mint rehearsal ([record](../07-deployment/mint-rehearsal-2026-10-04.md)); static-analysis output ([known-risks](known-risks.md)); tokenomics ([allocation](../../token/allocation.json), [supply model](../03-tokenomics/supply-model.md)); the [release gate](../07-deployment/vesting-program-release-gate.md).

## 4. Deliverables requested from the auditor

1. A written report naming the exact commit and the SHA-256 of the binary reviewed, findings by severity.
2. Re-review of fixes and a final report with no open high or critical finding.
3. Confirmation of an independently reproduced, byte-identical build.
4. Agreement to be named and to publish the report.
5. A view on whether an unpatchable program (no upgrade authority) is acceptable given their findings.

## 5. Questions for each firm

Experience with native (non-Anchor) Solana programs and token-account handling; fixed price or time and materials; timeline and earliest start; whether re-review is included; whether they will run the harness themselves; publication terms; conflict of interest (none with the project, the founder or the proposed signers).

Candidate firms (unverified; check each firm's current record and availability yourself, no contact has been made): OtterSec, Neodyme, Zellic, Halborn, Sec3, Trail of Bits, OpenZeppelin.

## 6. Known gaps before the audit starts

Listed with owners in [audit-readiness-checklist.md](audit-readiness-checklist.md). The headline gaps: the reproducible-build procedure is not selected; no independent operator has rehearsed; the production mint, program id and addresses do not exist, so the deployed-bytes checks cannot yet be run.
