# Internal security review, 2026-10-04

**This is a self-review by the program's authors (an AI assistant working for the founder). It is not an independent audit and must not be described as one.** Its purpose is the release-gate condition `security-review-complete`: answer the spec's own questions and close what it finds before the independent audit starts. The program is NOT AUDITED.

Reviewed: `contracts/baal-vesting/crates/vesting-core/src/**` and `programs/baal-vesting/src/lib.rs` at the commit named in the gate evidence, against [the security spec](vesting-program-security-spec.md).

## Method

1. Read every rule of spec section 4 against `engine.rs` and the glue.
2. Ran the core's 50 tests, clippy with `-D warnings`, and the core mutation check (every mutant killed except the one documented survivor, limitation 12).
3. Wrote runtime suites for what the core tests cannot reach: the glue and the real binary ([harness](../../contracts/baal-vesting/harness/README.md)). 26 long-window checks on the real founder schedule and 47 hostile-account checks, each rejection asserted against its exact error code (so a rejection for an incidental reason would fail).
4. Wrote a glue mutation check: break the glue four ways in a throwaway copy, rebuild, and confirm the suites fail.
5. Measured compute use: `CreateSchedule` 47,131 CU, `Claim` 13,953 CU, both well under the 200,000 default budget (threat T18).

## The spec's seven auditor questions

1. **Is any rule in section 4 missing?** No missing rule found. Each rule was matched to code and, for the account-substitution rules, to a failing hostile case with the expected error: wrong or non-final mint (`WrongMint`, `MintNotFinal`), fake programs (`WrongProgram`), foreign schedule or vault address (`WrongAddress`), foreign or frozen or wrong-mint destination (`WrongDestination`, `BadTokenAccountState`), stranger or unsigned beneficiary (`WrongBeneficiary`, `MissingSigner`), repeated schedule id (`AccountNotEmpty`), extra accounts and bad instruction data (`InvalidInstruction`).
2. **Does the lamport top-up path leave any account in an inconsistent owner or size state under pre-funding?** No. A hostile test pre-funds both PDAs before creation; creation succeeds, the schedule is program-owned with 224 bytes, and the vault holds exactly the allocation. An attacker cannot give a PDA data or an owner, only lamports.
3. **Does `flush` / `refresh` ordering match runtime account-data semantics?** Yes for every path run. Removing `flush` is caught immediately (the glue mutation "claimed counter is never saved" is killed). See I1 for state that is refreshed but never read.
4. **Can any realistic clock behaviour release early?** Not relative to the cluster clock. Rewinding the clock never pays twice, a zero clock is caught, and the cliff boundaries (1 second before, exactly at, 1 second after) behave exactly as specified. Cluster-clock accuracy remains assumption A3.
5. **Is re-deriving the schedule address from its own stored fields sufficient against a forged program-owned account?** Yes: only this program can own an account with its id, the owner check and the strict decode run first, and a plain token account passed as the schedule is rejected (`WrongAccountOwner`).
6. **Are compile-time constants the right trade-off against an init account?** Yes for the stated goal (no initialization race, nothing to take over). The cost is that the binary differs per environment in two 32-byte constants and the authority cannot rotate; both are in the spec as limitations.
7. **Is `A >= D` sound?** Yes: it guarantees a rate of at least one base unit per second, so the schedule cannot collapse into a lump sum at the end; a test confirms an allocation below the duration is rejected (`InvalidSchedule`).

## Findings

| ID  | Severity      | Finding                                                                                                                                                                                                                                                                | Status                                                                                                                                           |
| --- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| I1  | Informational | After a CPI the glue refreshes each view's `lamports` and `owner`, but the core never reads either after a CPI (every owner check precedes the first CPI; `lamports` is never read). Mutating either refresh survives, as expected. Dead state, no behavioural effect. | Closed: accepted, no code change, recorded as expected survivors in `glue-mutation-check.py`. Left for the auditor to judge whether to simplify. |
| I2  | Informational | The spec's limitations 1 and 2 still said the program had never been built for Solana or run, which stopped being true.                                                                                                                                                | Closed: spec corrected in this change.                                                                                                           |
| I3  | Informational | The beneficiary of a schedule is permanent (T04). If the founder schedule's beneficiary is a multisig, claiming requires a multisig proposal. Creation through a multisig is tested on Devnet; a claim through a multisig is not.                                      | Open as a rehearsal item, not a defect: include in the independent operator's run.                                                               |
| I4  | Informational | Allocation and window are chosen by whoever signs the creation transaction (T16); nothing on chain compares them with the approved schedule file.                                                                                                                      | Open by design: the check is gate `schedule-accounts-verified`, done after creation.                                                             |

No high, medium or low finding. Absence of findings in a self-review is weak evidence; the independent audit is what the release gate relies on.

## Not covered

Compute-budget behaviour under unusual transaction layouts, loader and runtime version differences beyond Agave 4.3.0 and LiteSVM 1.5.0, any property of the classic Token program, key management, and everything in the operational and legal tracks.
