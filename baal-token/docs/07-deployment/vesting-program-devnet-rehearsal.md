# BAAL vesting program: Devnet rehearsal plan

**DOCUMENT ONLY. DO NOT EXECUTE.** **AUDIT STATUS: NOT AUDITED.**

Nothing in this plan has been run. Phase 7 approved design and local development only: no key or wallet was created, nothing was deployed, signed or sent. Executing this plan requires a separate, explicit go-ahead, and even then it uses a **test mint** and **disposable keys** on Devnet. The production BAAL mint does not exist and is never used here. Devnet balances have no value and prove nothing about mainnet economics.

Purpose: show that the exact production-candidate source, built the documented way, behaves on a real runtime exactly as the local simulation says, and that an independent person can reproduce the result. It complements the existing [token-launch rehearsal](devnet-rehearsal.md); it does not replace it.

Conventions: every step records date and time (UTC), cluster, slot, command or tool version, transaction signature and the raw result. Any unexpected result stops the rehearsal and is written up; it is never retried silently. Keys used are generated for the rehearsal, never reused anywhere else, never committed, and destroyed afterwards.

## Fixed rehearsal parameters

| Item                       | Value                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Test mint                  | classic mint, 9 decimals, mint and freeze authority removed after minting the test supply; **not** the BAAL mint         |
| Creation authority         | disposable key (a multisig only in the final rehearsal)                                                                  |
| Short schedule S1          | `D = 600 s`, `A = 600,007` base units: `r = 1,000`, `R = 7`; `c = creation time + 300 s`                                 |
| Founder-shaped schedule S2 | the 1096-day reference window from the golden vectors (`c = 1822608000`, `e = 1917302400`), `A = 150,000,000` test units |
| Second schedule S3         | same shape as S1 with a different beneficiary and id, to prove independence                                              |
| Expected S1 values         | `W(c-1)=0`, `W(c)=0`, `W(c+1)=1,000`, `W(c+300)=300,000`, `W(e-1)=599,000`, `W(e)=600,007`, `W(e+1)=600,007`             |

## 1. Program deployment

Build the production-candidate commit with the **rehearsal** constants (test mint, disposable authority) using the reproducible procedure. Deploy to Devnet with a disposable upgrade authority. Record the build hash, the deploy transaction and the new program id. **Pass:** deployed bytes equal the reproduced build.

## 2. Program-ID verification

Compare the program id in the deployment record, the transaction and the program account. Dump the deployed executable and compare with the local build byte for byte. **Pass:** identical hashes; the two embedded constants equal the rehearsal mint and authority and nothing else resembles a key.

## 3. Initialization

There is no initialization instruction. Send an unknown instruction tag and a create instruction with trailing bytes. **Pass:** both fail with `InvalidInstruction`; no account was created.

## 4. Schedule creation

Create S1, S3 and S2 with the creation authority. After each, read the schedule and vault accounts and compare every field with the approved rehearsal file. **Pass:** accounts equal the file; schedule length 224; vault balance equals allocation; vault token-owner is the schedule address; no delegate or close authority. Re-creating the same id fails with `AccountNotEmpty`.

## 5. Token funding

Funding happens inside creation. Before and after, record the authority's source balance. **Pass:** the source decreased by exactly the allocation and the vault holds exactly the allocation. Creating with insufficient balance fails with `InsufficientSource` and changes nothing.

## 6. Beneficiary claim

After `c`, the beneficiary signs a claim to a token account it owns. Record the clock reading used and compare `Inspect` output with the expected values. **Pass:** the beneficiary receives exactly `vested - claimed` for the observed clock, vault decreases by the same amount, `claimed` equals the beneficiary's received total.

## 7. Repeated claim

Immediately claim again, then claim several times in the same second if possible. **Pass:** each fails with `NothingToClaim`; balances and `claimed` unchanged; no lamports other than fees moved.

## 8. Boundary testing

S1 gives real-time boundaries; the founder-shaped window cannot be waited out on Devnet, so for S2 only the pre-start boundaries are testable there.

- S1 at `c-1`, `c`, `c+1`: claim at `c-1` and `c` fails; at `c+1` pays 1,000.
- S1 at midpoint: `Inspect` shows 300,000 (allow for the clock tolerance in the spec, T17).
- S1 at `e-1`, `e`, `e+1`: payout at `e-1` is 599,000 cumulative; at `e` the remainder arrives and cumulative is 600,007; at `e+1` a claim fails.
- S2 before start: `Inspect` returns 0 vested; a claim fails with `NothingToClaim`.
- Additionally, on a **local validator with a controllable clock** (not Devnet), run the golden vectors, including the leap-day and 1095-day windows, and compare every point with the frozen values.

**Pass:** every observed value equals the table. Clock jitter is recorded; any value outside the documented tolerance is a failure.

## 9. Authority verification

Attempt, with the creation authority and with a third key: claim as someone else, claim to someone else's account, create from a non-authority signer, and any instruction that is not in the instruction list. **Pass:** all fail with the expected codes and move nothing. Review the full transaction history of the program and confirm that only creations and beneficiary claims appear.

## 10. Upgrade-authority verification

Read the program-data account from the network and record the upgrade-authority field and the raw bytes. **Pass (rehearsal):** equals the documented disposable key. Then, as the dry run of the production step, set the authority to none on the rehearsal program, read the field again from two independent RPC providers, and confirm that an upgrade attempt fails. **Pass:** the field is empty in both reads and the attempt is rejected. Record that this proves the state of the rehearsal program only.

## 11. Final-remainder verification

For S1 after `e`: confirm the beneficiary's cumulative received amount is exactly 600,007, the vault balance is 0, `claimed` equals the allocation, and that the step between `e-1` and `e` equals `r + R = 1,007`. **Pass:** all exact.

## 12. Failure testing

Each must fail with the listed code and leave every balance and account unchanged:

| Attempt                                                                            | Expected                                           |
| ---------------------------------------------------------------------------------- | -------------------------------------------------- |
| claim by a signer other than the beneficiary                                       | `WrongBeneficiary`                                 |
| claim without the beneficiary's signature                                          | `MissingSigner`                                    |
| destination owned by someone else                                                  | `WrongDestination`                                 |
| destination in another mint                                                        | `WrongDestination`                                 |
| vault of another schedule                                                          | `WrongAddress`                                     |
| schedule account not at its derived address                                        | `WrongAddress`                                     |
| Token-2022 program id in the token-program slot                                    | `WrongProgram`                                     |
| wrong mint account on creation                                                     | `WrongMint`                                        |
| mint that still has a mint or freeze authority                                     | `MintNotFinal`                                     |
| creation with start in the past, zero or inverted window, zero allocation, `A < D` | `InvalidSchedule`                                  |
| creation after pre-funding the schedule address with lamports                      | succeeds (no denial of service)                    |
| read-only flag on a writable account                                               | `NotWritable`                                      |
| wrong number of accounts, trailing data                                            | `InvalidInstruction`                               |
| tokens donated to a vault                                                          | accounting unchanged; claims still pay by schedule |

Record compute-unit use for each instruction.

## 13. Independent operator reproduction

A second operator, using only this plan, the repository at the recorded commit and fresh disposable keys, performs sections 1 to 12 on Devnet and delivers their own record. **Pass:** their build hash, program-data reading, schedule accounts and every observed amount equal the first operator's expected values (program ids and signatures naturally differ). Any divergence, or any step the operator could not complete without help, is a defect in this plan.

## 14. Complete post-rehearsal verification

Compare against the [audit checklist](../security/vesting-program-audit-checklist.md) sections 3 to 8 as applied to the rehearsal program. Confirm: no upgrade authority remains on the program meant to demonstrate finality; every schedule accounts for its tokens; no authority other than the rehearsal authority signed creation; all disposable keys were destroyed and none was committed (run the repository secret scan). Write the rehearsal report: commit, hashes, program id, every transaction signature, every observed value, every anomaly. The rehearsal is counted toward the release gate only if the report shows no unexplained deviation, and the gate requires it **twice** plus the independent run.
