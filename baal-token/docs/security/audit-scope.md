# Audit scope: BAAL vesting program

Prepared 2026-10-04 to request quotes from independent Solana security auditors. **AUDIT STATUS: NOT AUDITED. Nothing is deployed.** Do not describe the program as audited, secure, trustless or immutable anywhere.

## 1. What is being audited

A purpose-built vesting program that locks the founder allocation (150,000,000 BAAL of a 1,000,000,000 fixed supply) and releases it on the schedule in ADR-013 Option A: zero up to the 12-month cliff, then a constant per-second rate to month 48 (calendar months, UTC), with the exact remainder at the end.

| Item              | Detail                                                                                                                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Location          | `baal-token/contracts/baal-vesting/` (Rust workspace)                                                                                                                               |
| Size              | About 1,175 lines: `crates/vesting-core` (dependency-free logic, 8 files) and `programs/baal-vesting/src/lib.rs` (262-line Solana glue)                                             |
| Dependencies      | `solana-program` 2.x only (program); none (core)                                                                                                                                    |
| Instructions      | Three (tags 0, 1, 2); no initialization instruction; mint and creation authority are compile-time constants                                                                         |
| Upgrade authority | None in production (ADR-014, Proposed): to be verified on-chain                                                                                                                     |
| Tests today       | 50 Rust tests including property tests and golden vectors (`vectors/option-a-vectors.json`); a mutation script; the **glue is not covered by tests** and has not run on a validator |
| Build             | `cargo-build-sbf` 4.4.0 builds a 58,592-byte `.so` with the `test-config` fake constants; reproducible build procedure not yet chosen                                               |

## 2. Documents the auditor receives

- Security spec: `docs/security/vesting-program-security-spec.md`
- Audit checklist (to be ticked by the auditor): `docs/security/vesting-program-audit-checklist.md`
- Upgrade-authority decision: ADR-014. Founder schedule decision: ADR-013.
- Release gate with all 14 conditions: `token/vesting-program-gate.json`, `docs/07-deployment/vesting-program-release-gate.md`
- Devnet rehearsal plan: `docs/07-deployment/vesting-program-devnet-rehearsal.md`

## 2a. Specific review requests

1. **Authority control:** who can create schedules (compile-time creation authority), that nobody else can, and how a multisig vault as authority behaves (tested on Devnet, [record](../07-deployment/devnet-multisig-run-2026-10-04.md)).
2. **Vesting calculations:** the Option A arithmetic (`math.rs`) at the 12-month cliff, per-second rate, final remainder, leap days and the 1,096-day founder window; overflow and rounding at the maximum allocation.
3. **Claim logic:** only the beneficiary, exact `vested - claimed`, no early or double claim, destination checks, behaviour if the clock moves backwards, account-substitution resistance.
4. **Admin and multisig changes:** the program has no admin instruction by design; review whether any path lets someone change a schedule, its beneficiary or its vault. Separately, assess what a change of the multisig's members or threshold means for future schedules.
5. **Emergency behaviour:** the program has no pause, cancel, revoke or rescue by design. Confirm that, state the failure modes this leaves (defect, lost beneficiary key), and comment on the no-upgrade-authority decision (ADR-014).

## 2b. Evidence package supplied with the request

Source at a named commit; build instructions and `harness/` (LiteSVM runtime tests, `npm install && sh build.sh && node long-window.mjs`); the Rust test suite (50 tests) and golden vectors; tokenomics (`token/allocation.json`); the Devnet records [run 1](../07-deployment/devnet-run-2026-10-04.md), [multisig run](../07-deployment/devnet-multisig-run-2026-10-04.md) and [run 3 and long-window tests](../07-deployment/devnet-run-3-and-long-window-2026-10-04.md); the release gate and mainnet sequence draft.

## 3. Deliverables requested

1. Written report naming the exact commit and the SHA-256 of the binary reviewed, with findings by severity.
2. Re-review of fixes, and a final report with no open high or critical finding.
3. Confirmation of an independently reproduced, byte-identical build.
4. Willingness to be named publicly and to publish the report.
5. A view on the upgrade-authority policy (none in production) and on the glue's account handling.

## 4. Out of scope

The SPL Token program itself, the multisig product used for the treasury (Squads or similar, reviewed separately), the website, and legal questions.

## 5. Questions to ask each firm

- Experience with Solana native (non-Anchor) programs and token-account handling.
- Fixed-price or time-and-materials; timeline; re-review included?
- Can they review and test the glue against a local validator themselves?
- Will they publish the report, and under what terms?
- Availability. (Do not assume the date: ask.)

## 6. Candidate firms (unverified: check each firm's current track record and availability yourself)

OtterSec, Neodyme, Zellic, Halborn, Sec3, Trail of Bits, OpenZeppelin. No quotes were requested and no contact was made.

## 7. Known gaps to close before the audit starts

1. ~~Exercise the glue on a local validator~~ Done for the cases in the records above; the auditor should extend it.
2. Pick the reproducible-build procedure.
3. Run clippy and the mutation check on the final commit and record the output.
