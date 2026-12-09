# BAAL vesting program: security specification

**AUDIT STATUS: NOT AUDITED.** **DEPLOYMENT STATUS: NOT DEPLOYED, NOT DEPLOYABLE** (see the [release gate](../07-deployment/vesting-program-release-gate.md)).

This is the Phase 7 design for the purpose-built vesting program that ADR-013 requires because no existing provider passes all eight gates. It describes code in [contracts/baal-vesting/](../../contracts/baal-vesting/). Everything here is local design and local testing: no key, wallet, transaction, deployment or network access was created or used, the BAAL mint does not exist, and the program is not connected to it.

Words this document must not be read as claiming: _audited_, _secure_, _fully secure_, _trustless_, _immutable_. None is supported by evidence. Where a property is stated below it is a design requirement with the evidence listed next to it, nothing more.

## 1. Architecture

```
                        build-time constants (in the binary)
                        BAAL mint  +  creation authority
                                   |
 creation authority ---CreateSchedule--->  Schedule PDA  (224 bytes, program-owned)
 (signs, funds)                            Vault PDA     (SPL token account, owner = Schedule PDA)
                                                |
 beneficiary --------------Claim-----> vault --> beneficiary's own BAAL token account
 anyone ------------------Inspect----> return data (read-only)
```

Two crates, deliberately split so that every decision is testable on a laptop:

| Crate                                                                        | Contains                                                                                                                       | Dependencies                              |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| [vesting-core](../../contracts/baal-vesting/crates/vesting-core/)            | arithmetic, state layout, parsing of token accounts, all authorization and address checks (`engine`), invariants as predicates | none (std only)                           |
| [programs/baal-vesting](../../contracts/baal-vesting/programs/baal-vesting/) | `AccountInfo` to `AccountView` mapping, CPIs behind the `Host` trait, copy-back of program-owned data                          | `solana-program` 2.x, `baal-vesting-core` |

The program links no `spl-token` crate. The three token-program and three system-program instruction encodings it emits are in `token.rs` and are pinned by byte-level tests.

Design decisions that matter to an auditor:

| #   | Decision                                                                         | Why                                                                                                                                                                                         | Cost                                                                                                                                               |
| --- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Mint and creation authority are compile-time constants                           | No `Initialize` instruction, so no initialization race and no config account to substitute. The deployed bytes themselves commit to both.                                                   | The binary differs per environment (Devnet vs mainnet) in two 32-byte constants. The audit must verify that diff explicitly (checklist section 4). |
| D2  | Creation is funded by the authority in the same instruction                      | Authority compromise can only spend tokens the authority itself holds; the program never holds a pool.                                                                                      | The authority must hold the tokens and sign each creation.                                                                                         |
| D3  | One vault per schedule                                                           | A bug in one schedule's accounting cannot touch another schedule's tokens.                                                                                                                  | Two small accounts per schedule (rent, paid by the authority, never refundable: there is no close instruction).                                    |
| D4  | No close, cancel, revoke, rotate-beneficiary, top-up, pause or admin instruction | Every such instruction is a path to move or lock a beneficiary's tokens.                                                                                                                    | Mistakes are permanent (section 8).                                                                                                                |
| D5  | Validation core is separated from CPI glue                                       | The core is tested against a simulated ledger (50 tests, 2,000 random cases per property) and mutation-checked.                                                                             | The glue (about 250 lines) is **not** executed by any local test. It is covered only by compilation, review and the Devnet rehearsal.              |
| D6  | Classic SPL Token only                                                           | Token-2022 extensions (transfer fee, hook, permanent delegate, freeze) change balances behind the program. The program hard-codes the classic program id and checks post-transfer balances. | BAAL must be, and per ADR-001 is, a classic mint.                                                                                                  |

## 2. Instruction and state model

### Instructions (complete list; there are no others)

| Tag | Name             | Caller                                 | Effect                                                                                                       |
| --- | ---------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 0   | `CreateSchedule` | creation authority (signature)         | creates the schedule and vault, moves exactly `allocation` from the authority's token account into the vault |
| 1   | `Claim`          | the schedule's beneficiary (signature) | moves exactly `vested(now) - claimed` from the vault to a token account owned by the beneficiary             |
| 2   | `Inspect`        | anyone                                 | writes `vested, claimed, claimable, allocation, start, end, now` (7 x 8 bytes, little-endian) as return data |

Data encodings are strict: tag 0 is 33 bytes (`id u64, allocation u64, start i64, end i64`), tags 1 and 2 are exactly 1 byte. Trailing bytes are an error. Account counts are exact (8, 5, 1).

Error codes (`error.rs`) are stable numbers 1 to 21 and must not be renumbered.

### State

One program-owned account per schedule, fixed 224 bytes, address `PDA("schedule", mint, beneficiary, id_le)`.

| Offset | Len | Field                           | Mutable after creation                        |
| ------ | --- | ------------------------------- | --------------------------------------------- |
| 0      | 8   | discriminator `BAALVST1`        | no                                            |
| 8      | 1   | version = 1                     | no                                            |
| 9, 10  | 1+1 | schedule bump, vault bump       | no                                            |
| 11..16 | 5   | reserved, zero                  | no                                            |
| 16     | 32  | beneficiary                     | no                                            |
| 48     | 32  | mint                            | no                                            |
| 80     | 32  | vault                           | no                                            |
| 112    | 8   | schedule id                     | no                                            |
| 120    | 8   | allocation                      | no                                            |
| 128    | 8   | start (cliff) `c`, unix seconds | no                                            |
| 136    | 8   | end `e`, unix seconds           | no                                            |
| 144    | 8   | **claimed**                     | **yes, only ever increases, only by `Claim`** |
| 152    | 72  | reserved, zero                  | no                                            |

`Schedule::decode` is strict: exact length, discriminator, version, zero reserved bytes, parameters re-validated, `claimed <= allocation`. A byte-level test asserts that across any sequence of operations every byte except offsets 144..152 is unchanged (invariant I8).

The vault is `PDA("vault", schedule)`: a classic SPL token account whose token-owner is the schedule PDA. Only the program, signing for that PDA, can move tokens out. The program never sets a delegate or close authority and verifies none exists after funding.

### Reading a schedule without the program

The layout above is the public interface. Any client may read the account and apply the formula in section 5; `Inspect` exists so that the program's own arithmetic can be queried through a simulated transaction.

## 3. Authority model

| Actor                                                                                     | Powers                                                                                                      | Does not have                                                                                       |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Creation authority (one key fixed in the binary; production: the treasury multisig vault) | Create new schedules, funded from its own tokens. Choose beneficiary, id, allocation, `c`, `e` at creation. | Any power over an existing schedule: no edit, cancel, close, claim, redirect, top-up or withdrawal. |
| Beneficiary                                                                               | Claim vested tokens to a token account it owns, at any time after `c`.                                      | Change any parameter, delegate claim rights, name a recipient owned by someone else.                |
| Anyone                                                                                    | Read accounts, call `Inspect`, send tokens to a vault (see T19).                                            | Anything else.                                                                                      |
| Upgrade authority                                                                         | **None in production** (ADR-014). Until deployment is final it is whoever deployed.                         | n/a                                                                                                 |
| Program                                                                                   | Signs as the schedule PDA to pay the beneficiary the exact claimable amount.                                | Mint, freeze, seize, tax, hook, delegate, oracle, admin balance change, emergency withdrawal.       |

Absent by construction (not merely disabled): arbitrary minting, token freezing, seizure, transfer taxes, transfer hooks, permanent delegates, price oracles, admin-controlled balances, emergency withdrawal, any instruction not listed in section 2. The mint check also refuses to create a schedule if the mint still has a mint authority or a freeze authority.

**Upgrade status is never inferred from this document or from any UI.** It is a fact about the program-data account on chain and must be read from there (audit checklist section 5). Until that read shows no upgrade authority for the production program id, nothing in this repository may describe the program as final.

## 4. Account validation rules (what `engine.rs` enforces)

### CreateSchedule, accounts `[authority, source, beneficiary, schedule, vault, mint, token_program, system_program]`

| Rule                                                                                                                               | Error                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| exactly 8 accounts                                                                                                                 | `InvalidInstruction`                                                                             |
| authority signed and is writable                                                                                                   | `MissingSigner`, `NotWritable`                                                                   |
| authority key equals the compiled creation authority                                                                               | `WrongAuthority`                                                                                 |
| token program key is the classic Token program; system program key is the system program                                           | `WrongProgram`                                                                                   |
| authority, source, schedule, vault, mint are pairwise distinct                                                                     | `WrongAddress`                                                                                   |
| beneficiary is not the zero key, the program id, the schedule or the vault                                                         | `WrongBeneficiary`                                                                               |
| parameters valid (section 5); clock not negative; `start >= now`                                                                   | `InvalidSchedule`, `NegativeClock`                                                               |
| mint key equals the compiled mint; owned by the Token program; initialized; 9 decimals                                             | `WrongMint`, `WrongAccountOwner`                                                                 |
| mint has no mint authority and no freeze authority                                                                                 | `MintNotFinal`                                                                                   |
| source owned by Token program, writable, mint = BAAL, token-owner = authority, initialized (not frozen), balance >= allocation     | `WrongAccountOwner`, `NotWritable`, `WrongAddress`, `BadTokenAccountState`, `InsufficientSource` |
| schedule address equals `PDA("schedule", mint, beneficiary, id)`; vault address equals `PDA("vault", schedule)`                    | `WrongAddress`                                                                                   |
| schedule and vault are system-owned, empty and writable (so an id cannot be created twice)                                         | `AccountNotEmpty`, `NotWritable`                                                                 |
| after funding: vault holds exactly `allocation`, mint = BAAL, token-owner = schedule, no delegate, no close authority, initialized | `BadTokenAccountState`                                                                           |

Pre-funded PDAs (anyone can send lamports to a known address) do not block creation: the glue tops up, allocates and assigns instead of calling `create_account`.

### Claim, accounts `[beneficiary, schedule, vault, destination, token_program]`

| Rule                                                                                                                                                               | Error                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| exactly 5 accounts; token program is the classic one                                                                                                               | `InvalidInstruction`, `WrongProgram`                            |
| schedule owned by this program; strict decode                                                                                                                      | `WrongAccountOwner`, `MalformedAccount`                         |
| schedule address re-derived from its own stored fields and bump equals the supplied key; stored vault address re-derived from the schedule                         | `WrongAddress`                                                  |
| beneficiary signed; key equals the stored beneficiary                                                                                                              | `MissingSigner`, `WrongBeneficiary`                             |
| schedule, vault, destination writable and pairwise distinct from each other and the beneficiary                                                                    | `NotWritable`, `WrongAddress`                                   |
| vault key equals the stored vault; Token-owned; mint matches; token-owner is the schedule; initialized                                                             | `WrongAddress`, `WrongAccountOwner`, `BadTokenAccountState`     |
| destination Token-owned; mint = BAAL; **token-owner = beneficiary**; initialized                                                                                   | `WrongAccountOwner`, `WrongDestination`, `BadTokenAccountState` |
| clock not negative; `claimable = vested - claimed`, and it is non-zero                                                                                             | `NegativeClock`, `InvariantViolated`, `NothingToClaim`          |
| vault balance >= claimable                                                                                                                                         | `BadTokenAccountState`                                          |
| `claimed + claimable <= allocation`                                                                                                                                | `InvariantViolated`                                             |
| **effects before interaction**: `claimed` is updated, then the token CPI runs, then vault and destination balance deltas are verified to equal `claimable` exactly | `InvariantViolated`                                             |

A failure anywhere reverts the whole transaction, including the `claimed` update.

## 5. Arithmetic specification

Integers only; no floating point, no calendar, no oracle. `A` allocation (u64), `c` start and `e` end (i64 unix seconds), `t` the clock reading (i64).

```
D = e - c                  (checked; must be > 0)
r = floor(A / D)           base units released per second
R = A - r * D              remainder, 0 <= R < D

vested(t) = 0              if t <= c
vested(t) = r * (t - c)    if c < t < e
vested(t) = A              if t >= e
claimable = vested(t) - claimed        (checked; an error, never a saturating subtraction, if negative)
```

This is exactly the ADR-013 Option A. In particular `vested(c) = 0` (no lump sum at the cliff), the whole remainder `R` arrives with the last second at `e`, and the result is **not** identical to the superseded ADR-006 formula: `V(t) - W(t) = floor(R (t-c) / D)`, at most `R - 1` base units (55,910,399 for a 1096-day window, 17,807,999 for 1095 days).

Calendar handling happens offline: `c = TGE + 12 months` and `e = TGE + 48 months` are computed by the repository's calendar code and passed in as integers. The program never interprets a date, so leap years, February 28/29 and the 30th and 31st cannot change on-chain behaviour; they change only which `(c, e)` pair is created, and both 1095-day and 1096-day windows are in the test vectors.

### Accepted parameter domain (`math::validate`)

`1 <= A <= 10^18` (the whole supply), `0 <= c < e`, `D <= 20 x 366 x 86,400` seconds, and `A >= D` (so `r >= 1`; otherwise the schedule would degenerate into one lump sum at `e`). Creation additionally requires `c >= now`.

### Proofs

Let `D >= 1`, `A >= D`, `r = floor(A/D) >= 1`, `A = rD + R`, `0 <= R < D`.

1. **Vested never exceeds A.** `t <= c`: 0. `c < t < e`: `t - c <= D - 1`, so `r(t-c) < rD <= A`. `t >= e`: `A`.
2. **Vested is monotonic.** Each piece is non-decreasing; `W(c) = 0 <= r = W(c+1)`; `W(e-1) = r(D-1) < rD <= A = W(e)`.
3. **Claimed never exceeds A.** A claim sets `claimed' = claimed + (vested(t) - claimed) = vested(t) <= A` by 1. The program additionally checks `claimed' <= A` and decode rejects any account where `claimed > A`.
4. **Claimed never exceeds vested.** `claimed = 0 <= vested(t)` initially, and after each claim `claimed = vested(t_k)` for the claim time `t_k`. If the clock later read lower than `t_k`, `vested(t) - claimed` would be negative: the checked subtraction returns `InvariantViolated` and nothing moves, so the claim simply waits until the clock catches up. The invariant is `claimed <= vested(t_max seen)`.
5. **Repeated claims cannot release more.** Claims at times `t_1 <= t_2 <= ...` release `W(t_1)`, `W(t_2) - W(t_1)`, ...; the sum telescopes to `W(t_k) <= A`. A second claim at the same instant has `claimable = 0` and fails with `NothingToClaim`, with no state change.
6. **The final remainder is released exactly at or after `e`.** For `t >= e`, `vested = A`, so the next claim pays `A - claimed`; afterwards `claimed = A`, and since the vault was funded with exactly `A` (post-checked at creation) its balance is `0`. Before `e`, `vested <= r(D-1) = A - R - r`, so no part of `R` is released early.
7. **No overflow.** `c, e` are non-negative i64, `e - c` is computed with `checked_sub` and is in `1..=631,152,000`. For `c < t < e`, `t - c < D` fits in u64 and `r(t-c) < rD <= A <= 10^18 < 2^63`, so the product fits in u64; it is `checked_mul` anyway. `claimed + claimable <= A`. A test runs the same arithmetic with `A = u64::MAX` and `e - c` up to `i64::MAX` and compares against a u128 reference: no wrap, no panic. The release profile sets `overflow-checks = true`.
8. **Invalid timestamps are rejected.** Negative `c`, `e <= c`, `D` above the limit and a negative clock reading are errors with no effect.
9. **Zero-length schedules are rejected** (`e <= c`) before any division; `duration()` returns an error if `e - c <= 0`.

Beyond these arguments, `exhaustive_small_domain_properties` checks every `(A, c, D, t)` in a small domain (over 50,000 points) against a separately written u128 reference and the closed-form discrepancy, and `property_tests.rs` checks 2,000 random valid schedules per property.

## 6. Invariants (machine-checkable)

Predicates live in [`invariants.rs`](../../contracts/baal-vesting/crates/vesting-core/src/invariants.rs) and are evaluated after every step of every randomized run in [`property_tests.rs`](../../contracts/baal-vesting/crates/vesting-core/tests/property_tests.rs).

| ID  | Invariant                                                                                                        | Where it is checked                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| I1  | conservation: `vault + released == allocation`, `released == claimed`, token supply across all accounts constant | `check_point`; run total in `simulated_runs_preserve_every_invariant`                                      |
| I2  | `t1 <= t2` implies `vested(t1) <= vested(t2)`                                                                    | `check_vested_monotonic`, `exhaustive_small_domain_properties`                                             |
| I3  | `claimed` never decreases                                                                                        | `check_claimed_monotonic` after every operation                                                            |
| I4  | `claimed <= vested(now)`                                                                                         | `check_point`                                                                                              |
| I5  | `vested <= allocation`                                                                                           | `check_point`, `vested_is_bounded_monotonic_and_ends_at_allocation`                                        |
| I6  | `now >= end` implies `vested == allocation`; the beneficiary ends with exactly `A`, the vault with 0             | `check_point`; end-of-run assertions                                                                       |
| I7  | only the stored beneficiary, by signature, can cause a payout; payout goes only to a token account it owns       | `only_the_beneficiary_can_claim`, hostile ops 5 and 6 in the runs, `random_account_sets_never_move_tokens` |
| I8  | every schedule byte except `claimed` is unchanged for the life of the account                                    | byte comparison after every operation                                                                      |
| I9  | the same inputs give the same result                                                                             | script replayed on a fresh ledger gives identical balances at every step                                   |
| I10 | no token movement other than creation funding and beneficiary claims                                             | global supply and attacker-account balances checked after every operation                                  |

## 7. Threat model

Every threat lists prevention (what the design does), detection (how a defect or attack would be noticed) and recovery (what can be done after). "No recovery" is stated where it is the truth: a program with no admin cannot be rescued by an admin.

| ID  | Threat                                 | Prevention                                                                                                                                                                                              | Detection                                                                                                                          | Recovery                                                                                                                                                                                                          |
| --- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T01 | Unauthorized claim                     | Beneficiary must sign and equal the stored key; destination token-owner must equal the beneficiary (rules in section 4); tests `only_the_beneficiary_can_claim`.                                        | Failed transactions with `WrongBeneficiary`/`MissingSigner`/`WrongDestination`; vault balance vs `allocation - claimed` monitored. | Tokens cannot have left. If a defect allowed it: no on-chain recovery; incident response, public disclosure, migration plan (T14).                                                                                |
| T02 | Unauthorized schedule creation         | Signature of the single compiled authority; it funds from its own account, so a forged creation moves only the forger's tokens (none, the check fails first).                                           | Monitor program transactions for `CreateSchedule`; compare each new schedule with the approved schedule list.                      | A wrongly created schedule cannot be cancelled; it only ever pays its stated beneficiary. Treat as treasury loss and follow incident plan.                                                                        |
| T03 | Schedule modification                  | No instruction writes any field but `claimed`; `claimed` changes only inside `Claim`; byte-level test (I8).                                                                                             | Periodically hash accounts and compare with creation record.                                                                       | None needed if intact. A defect would be permanent (T14).                                                                                                                                                         |
| T04 | Beneficiary replacement                | Beneficiary is in the PDA seeds and the account; no instruction changes it. Recovery from a lost key is deliberately not provided (T19).                                                                | Compare stored beneficiary with the approved list at creation and in every audit.                                                  | None on chain. A beneficiary who loses a key loses the unvested stream; this must be disclosed to beneficiaries in advance.                                                                                       |
| T05 | Double claim                           | `claimed` updated before the CPI, `claimable` computed from it, zero claim rejected; tests for repeats and the telescoping proof.                                                                       | Sum of payouts vs `vested`; `NothingToClaim` on repeats.                                                                           | Transaction atomicity reverts partial failures.                                                                                                                                                                   |
| T06 | Integer overflow / underflow           | Bounded domain, checked arithmetic, overflow checks in release, proof 7, extreme-value tests vs a u128 reference.                                                                                       | Tests; auditor re-derivation.                                                                                                      | None; prevented.                                                                                                                                                                                                  |
| T07 | Account substitution                   | Schedule address re-derived from its own fields; vault address re-derived and compared with the stored key; owner checks; distinctness checks; forged-account tests.                                    | Failed transactions with `WrongAddress`/`WrongAccountOwner`.                                                                       | None needed.                                                                                                                                                                                                      |
| T08 | Token-account substitution             | Destination must be a Token-owned account of the BAAL mint whose token-owner is the beneficiary; the source must belong to the authority; fake mint rejected.                                           | As T07.                                                                                                                            | A beneficiary who names the wrong one of their own accounts can use any account they own; tokens are never sent to a third party.                                                                                 |
| T09 | Authority compromise (creation key)    | Power limited to spending its own tokens on new schedules; treasury policy: 3-of-5 multisig with at least 3 independent signers (ADR-009/ADR-010). No power over schedules that exist.                  | Alerts on any creation transaction; signer-set change alerts at the multisig.                                                      | The compiled authority cannot be rotated (D1). A compromised key can create junk or mis-addressed schedules funded by treasury tokens; move remaining treasury tokens out of that key's accounts.                 |
| T10 | Replay / double execution              | Solana transaction uniqueness (recent blockhash); creation is one-shot by PDA state; claim is idempotent by `claimed`.                                                                                  | n/a                                                                                                                                | n/a                                                                                                                                                                                                               |
| T11 | Malicious CPI                          | The program only CPIs to the hard-coded Token and System programs; account keys for both are checked first; no CPI target comes from instruction data or accounts.                                      | Auditor review of glue; Devnet failure tests.                                                                                      | n/a                                                                                                                                                                                                               |
| T12 | Unexpected token-program behaviour     | Classic program only; post-transfer balance deltas verified exactly; fee-on-transfer simulated in `unexpected_token_program_behaviour_is_detected_and_reverted`. Token-2022 refused (wrong program id). | Failed creation/claim transactions with `BadTokenAccountState`/`InvariantViolated`.                                                | Revert is automatic. A hypothetical change to the classic program is outside this program's control (trust assumption A2).                                                                                        |
| T13 | Rent / account closure                 | No close instruction. Vault has no close authority (verified at funding); schedule is program-owned and the program never reduces lamports.                                                             | Account existence monitored.                                                                                                       | None; accounts persist (cost: locked rent).                                                                                                                                                                       |
| T14 | Upgrade authority compromise or defect | Production: no upgrade authority (ADR-014 option A), verified from chain data, not UI. Before that point, the deploy key is treated as the highest-value key.                                           | Checklist section 5 read on a schedule; alert if the program-data account changes.                                                 | If a defect is found in a final program: no patch. Funds in vaults follow the code. A migration needs a new program id and cannot move tokens out of old vaults. This is the principal residual risk (section 8). |
| T15 | Initialization race                    | No initialize instruction (D1); creation requires the compiled authority's signature; a schedule id can be created once.                                                                                | n/a                                                                                                                                | n/a                                                                                                                                                                                                               |
| T16 | Malicious schedule parameters          | Strict domain: positive allocation capped at supply, `0 <= c < e`, `D <= ~20 years`, `A >= D`, `c >= now`. All parameters come from the signed approved list.                                           | Compare on-chain parameters with the approved schedule file after creation (checklist section 7).                                  | None after creation: verify before funding the multisig transaction, and use Devnet with the same parameters first.                                                                                               |
| T17 | Incorrect clock assumptions            | Uses `Clock::unix_timestamp` only; negative reads rejected; regression cannot over-release (proof 4). Validator time can lag or lead wall time by seconds to minutes.                                   | Compare claim timestamps with wall time during the rehearsal.                                                                      | A lagging clock delays a claim; it cannot release early relative to the cluster clock. Document the tolerance to beneficiaries.                                                                                   |
| T18 | Denial of service                      | Pre-funding a PDA cannot block creation (top-up path); no shared state between schedules; no loops or unbounded data; compute use is constant.                                                          | Failed transactions; compute-unit measurements at the rehearsal.                                                                   | A griefer can only waste their own SOL.                                                                                                                                                                           |
| T19 | Accidental loss of beneficiary funds   | Destination must be owned by the beneficiary; Inspect shows exact amounts; donations to a vault do not alter accounting.                                                                                | Pre-send checks by beneficiaries; support runbook.                                                                                 | Lost beneficiary key: no recovery by design. Tokens mistakenly sent to a vault are stuck. Both must be disclosed before schedules are created.                                                                    |

## 8. Trust assumptions and known limitations

### Trust assumptions

- **A1** The Solana runtime enforces signer, writable and ownership rules and PDA signing as documented.
- **A2** The classic SPL Token program behaves as specified (its source and deployed bytes are not part of this audit scope).
- **A3** The `Clock` sysvar is monotonic enough for the property in proof 4 and accurate to the tolerance documented in T17.
- **A4** The creation authority key (the treasury multisig) is controlled as set out in ADR-009/ADR-010.
- **A5** The BAAL mint has its mint and freeze authorities removed before any schedule is created. The program refuses to create a schedule otherwise.
- **A6** The compiled constants (mint, authority) are the intended ones: they are verified by reading the deployed bytes (checklist section 4).
- **A7** The build toolchain reproduces the audited bytes (checklist section 3). No verified-build tooling has been selected or run yet.

### Known limitations (all deliberate or not yet resolved)

1. **Not audited.** The program builds to a Solana binary with `cargo-build-sbf` and has run on a local validator, in an in-process runtime (`contracts/baal-vesting/harness`) and on Devnet ([records](../07-deployment/)). None of that is an independent review.
2. **The glue is covered by runtime tests, not by unit tests.** `programs/baal-vesting/src/lib.rs` (account mapping, CPI construction, lamport top-up, copy-back of data) is exercised against the built binary by the harness (26 long-window and 47 hostile-account checks) and by a glue mutation check; the 50 core tests do not cover it. Two glue mutations survive because the state they touch is never read ([internal review](internal-security-review-2026-10-04.md), I1).
3. **No beneficiary recovery.** A lost or compromised beneficiary key is permanent. There is no rotation instruction, by design (T04).
4. **No cancellation, no reclaim.** Over-funding cannot occur (exact funding), but a mistaken schedule cannot be reversed (T02, T16).
5. **Tokens sent to a vault by anyone are stuck forever** (T19).
6. **Rent for the two accounts is permanently locked** (T13).
7. **Compiled authority cannot be rotated** and the binary differs between environments in the two constants (D1).
8. **Option A is not ADR-006.** The schedule differs by up to `R - 1` base units, always in the beneficiary's disfavour (ADR-013). Public text must say so.
9. **`A >= D` and `D <= ~20 years` exclude some schedules** a future allocation might want. Other allocations' schedules are still undefined (ADR-007) and nothing here invents them.
10. **A bug in a final program is unrecoverable** (T14). Section 5 of the ADR explains why this is accepted for the default policy and what has to be true to accept it.
11. **Single-source reference.** The independent reference model is the TypeScript Option A model and the Python-generated golden vectors; the Rust reference in the tests is a restatement written for this suite. An auditor should regenerate vectors independently.
12. The `vault_after.amount != vault.amount - amount` half of the claim post-condition is defence in depth that no local test can distinguish from the destination half (a mutation of it survives). It is kept because it costs nothing.

## 9. Audit scope

**In scope:** `contracts/baal-vesting/crates/vesting-core/src/**`, `contracts/baal-vesting/programs/baal-vesting/src/**`, `Cargo.toml`/`Cargo.lock` files and the pinned toolchain, the resulting program binary and its build reproduction, the deployment configuration (section 10), and the claims in this document.

**Out of scope but assumed:** Solana runtime, classic SPL Token program, System program, the multisig product used for the creation authority, wallets, RPC providers.

**Specific questions for the auditor:** (1) is any rule in section 4 missing; (2) does the glue's lamport top-up path leave any account in an inconsistent owner/size state under pre-funding; (3) does `flush`/`refresh` ordering around CPIs match runtime account-data semantics; (4) can any realistic clock behaviour release early; (5) is deriving the schedule address from its own stored fields in `Claim` sufficient against forged program-owned accounts; (6) are the chosen compile-time constants the right trade-off against an init account; (7) is the `A >= D` restriction sound.

## 10. Expected deployment configuration

| Item                                              | Value                                                                                                                                                                |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cluster                                           | Devnet for rehearsal (twice, plus independent reproduction); mainnet only after every release-gate item                                                              |
| Program id                                        | generated at deployment ceremony; recorded in the deployment record; not yet existing                                                                                |
| Mint (`BAAL_VESTING_MINT_HEX`)                    | the BAAL mint, 9 decimals, mint and freeze authority removed. **Does not exist yet.** Rehearsal uses a separate test mint.                                           |
| Creation authority (`BAAL_VESTING_AUTHORITY_HEX`) | the treasury multisig vault address (3-of-5, at least 3 independent signers). Rehearsal uses a different, disposable authority.                                      |
| Upgrade authority                                 | none in production (ADR-014). During rehearsal on Devnet: a disposable key, documented                                                                               |
| Build                                             | pinned toolchain from `rust-toolchain.toml`, committed `Cargo.lock`, release profile with overflow checks; reproducible build procedure to be fixed with the auditor |
| Schedules                                         | only those in the approved schedule file; the founder schedule is Option A, `A = 150,000,000 BAAL`                                                                   |

Building without both constants fails at compile time; there is no default. `--features test-config` exists only for host type-checking, uses fake constants, and its output must never be deployed.
