# Vesting provider evaluation (Phase 4 research, re-evaluated against Option A in Phase 6: no provider qualifies)

**Status (Phase 6, 2026-10-04): the founder approved Option A as the founder schedule ([ADR-013](../01-architecture/adr/ADR-013-vesting-decision-options.md)); provider selection stays OPEN, no provider is selected, and every gate stays mandatory (UNKNOWN is not PASS). On current evidence no candidate passes, so Option B (a purpose-built, independently audited program) is required before production. Nothing is created or deployed.**

**Phase 4 status (superseded where it mentions the old formula): the decision is OPEN ([ADR-008](../01-architecture/adr/ADR-008-vesting-enforcement-decision-framework.md)). No candidate passes every mandatory gate, so none is RECOMMENDED. Production deployment remains blocked until all release gates are satisfied.**

Verification date for every fact below: **2026-10-04**. Machine-readable record: [token/vesting-providers.json](../../token/vesting-providers.json), checked by `token/src/providers.ts` (every PASS/FAIL fact carries dated https evidence; a gate cannot be PASS unless its facts, audit scope and schedule comparison support it; RECOMMENDED needs all eight gates PASS).

## How this was verified, and what was not done

Read-only only: public documentation, public source repositories, the audit PDFs themselves (downloaded and read in full), and **read-only public Solana RPC queries** (`getAccountInfo`, `getSignaturesForAddress`, `getBlockTime` against `https://api.mainnet-beta.solana.com`) to identify each deployed program. No key, wallet, signing library, transaction, token, vesting contract or deployment was created or used. The on-chain ELF bytes were downloaded for inspection (instruction names and hash); they were **not** rebuilt from source.

## Result matrix

| Gate                              | Jupiter Lock               | Streamflow                 | Bonfida Token Vesting      |
| --------------------------------- | -------------------------- | -------------------------- | -------------------------- |
| G1 Solana / classic SPL           | PASS                       | PASS                       | PASS                       |
| G2 Deployed program identified    | UNKNOWN                    | UNKNOWN                    | UNKNOWN                    |
| G3 Audit covers deployed version  | **FAIL**                   | UNKNOWN                    | UNKNOWN                    |
| G4 Upgrade / admin authority      | UNKNOWN                    | UNKNOWN                    | UNKNOWN                    |
| G5 Cancellation / seizure         | UNKNOWN                    | UNKNOWN                    | UNKNOWN                    |
| G6 Public verification            | **FAIL**                   | **FAIL**                   | UNKNOWN                    |
| G7 Exact Option A schedule        | UNKNOWN (was FAIL)         | UNKNOWN (was FAIL)         | **FAIL**                   |
| G8 No unresolved critical blocker | UNKNOWN                    | UNKNOWN                    | UNKNOWN                    |
| **Status**                        | NOT RECOMMENDED (has FAIL) | NOT RECOMMENDED (has FAIL) | NOT RECOMMENDED (has FAIL) |

G2 is UNKNOWN for all three because no deployed program could be tied to a source revision: the OtterSec verified-build service reports "On chain program not verified" for each, and no reproducible build was performed.

## 1. Jupiter Lock

Program ID `LocpQgucEQHbqNABEYvBvwoxCPsSbG91A1QaQhQQqjn` (official docs, <https://developers.jup.ag/docs/lock>).

| Item                        | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                            | Source                    |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Source repository           | The repo linked by the official docs, `github.com/jup-ag/jup-lock`, returns **HTTP 404** on 2026-10-04. The history up to commit `692ddfa` (2024-08-23) survives in an unofficial copy (`LordGenry/jup-lock`) which was used to read the audited-era source. The official `jup-ag/lock-sdk` (last commit `e8a407a`, 2025-04-04) is public.                                                                                                         | gh api, curl              |
| Deployed program            | ProgramData `7yXf8ZG1…sJ6Yy`; last deployed slot 368684289 = **2025-09-23T07:15:15Z**; ELF sha256 `c0c7851d…15b160`; 13 ProgramData transactions 2024-08-05 to 2025-09-23 (six after the audits: 2024-10-17, 10-30, 11-15, 2025-01-29, 06-17, 09-23).                                                                                                                                                                                              | RPC                       |
| Deployed instructions       | `Claim`, `ClaimV2`, `CreateVestingEscrow`, `CreateVestingEscrowV2`, `CreateVestingEscrowMetadata`, `UpdateVestingEscrowRecipient`, **`CancelVestingEscrow`**, **`CloseVestingEscrow`**, **`CreateRootEscrow`**, **`FundRootEscrow`**, **`CreateVestingEscrowFromRoot`**, plus Token-2022 / transfer-fee / transfer-hook code paths. Official SDK IDL says version 0.4.0.                                                                           | ELF strings; lock-sdk IDL |
| Audited code                | Both audits reviewed commit `4560ddc` (2024-07-26), which has **four** instructions (create, claim, create metadata, update recipient) and **no cancel, close, V2, root escrow or Token-2022**.                                                                                                                                                                                                                                                    | audits; mirror source     |
| Upgrade authority           | `CvQZZ23q…jtipQ`, a system-program-owned account (0.335 SOL). Program **not frozen**. A keypair and a multisig vault look identical from account data, so who controls it is **UNKNOWN**.                                                                                                                                                                                                                                                          | RPC; verify.osec.io       |
| Admin / emergency authority | No admin, pause or force-transfer instruction by name in the binary; cannot be proven without deployed source. UNKNOWN.                                                                                                                                                                                                                                                                                                                            | ELF strings               |
| Cancellation                | Creator chooses `cancel_mode` at creation: none(0), creator(1), recipient(2), either(3). On cancel, vested-unclaimed goes to the recipient and the rest to the creator. Mode 0 removes cancellation (documented in the official SDK/IDL; enforcement in deployed code not read).                                                                                                                                                                   | lock-sdk                  |
| Recipient changes           | `update_recipient_mode` 0-3 fixed at creation; 0 makes the recipient immutable.                                                                                                                                                                                                                                                                                                                                                                    | audited source; lock-sdk  |
| Custody                     | Tokens sit in an escrow ATA owned by the escrow PDA (seeds `escrow`, base signer); claim signs as the PDA. The **recipient must sign claim**; it is not permissionless.                                                                                                                                                                                                                                                                            | audited source            |
| Token compatibility         | Classic SPL (audited source) and Token-2022 (deployed).                                                                                                                                                                                                                                                                                                                                                                                            | source; IDL               |
| Schedule representation     | `vesting_start_time`, `cliff_time`, `frequency`, `cliff_unlock_amount`, `amount_per_period`, `number_of_period` (all u64). Unlocked = 0 before `cliff_time`; from `cliff_time`: `cliff_unlock_amount + min(floor((now - cliff_time)/frequency), N) x amount_per_period`. Staircase of whole periods; time from `Clock::unix_timestamp`; arbitrary UNIX timestamps allowed; no calendar months. `vesting_start_time` only has to be ≤ `cliff_time`. | audited source            |
| Security incidents          | None found in the sources read; no dedicated incident search was completed, so UNKNOWN, not "none".                                                                                                                                                                                                                                                                                                                                                | -                         |

### Sec3 audit

- Auditor: Sec3 (Coderrect Inc., formerly Soteria) for Raccoon Labs Pte. Ltd. Report dated **2024-08-05**. Report: <https://github.com/jup-ag/docs/blob/main/static/files/audits/lock-sec3.pdf>.
- Reviewed: `jup-lock`, commit `4560ddc52077673f80ee9af0542a3747fcf899c9`, tests excluded, **private repository** at the time; economic-design soundness explicitly out of scope.
- Findings: 4, all **Info**. I-01 unchecked `recipient_token` in claim (resolved, `e1f9e33`); I-02 `emit` vs `emit_cpi!` (resolved); I-03 no instruction to update escrow metadata (resolved); I-04 escrow ATA must be created by the caller (acknowledged). Unresolved above Info: none.
- Covers the deployed program: **No** (deployed code has seven instruction families beyond the audited commit and was redeployed over a year later). The report states it "does not apply to any other version and/or build".

### OtterSec audit

- Auditor: OtterSec (Otter Audits LLC), Nicola Vella and Robert Chen. Report dated **2024-08-15**; engagement 2024-08-02 to 2024-08-09. Report: <https://github.com/jup-ag/docs/blob/main/static/files/audits/lock-ottersec.pdf>.
- Reviewed: `https://github.com/jup-ag/jup-lock`, commit `4560ddc`.
- Findings: 2, both **Info** (OS-JPL-SUG-00 `emit_cpi`/ATA-check refactor; OS-JPL-SUG-01 redundant `zero_init`), patched in `af9f413`. Critical, high, medium, low: 0. Unresolved: none.
- Covers the deployed program: **No**, same reason.
- Observation: the two reports describe the same commit with different instruction names (`create_vesting_plan` vs `create_vesting_escrow`); both are consistent with later renames in the repo history. Not material to the conclusion.
- No Lock V2 / cancel / Token-2022 / root-escrow audit is published in Jupiter's audit index (<https://developers.jup.ag/docs/resources/audits>). An unpublished later audit cannot be excluded, and would not help BAAL unless published.

## 2. Streamflow

Program ID `strmRqUCoQUgGUan5YhzUZa6KqdzwX5L6FpUxfmKg5m` (official `rust-sdk` README, commit `63df7d7`, 2026-08-31).

| Item                       | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Source                |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Source repository          | Only the **SDK** (`rust-sdk`, `js-sdk`) is public. The audited `streamflow-finance/protocol` repository returns **HTTP 404**.                                                                                                                                                                                                                                                                                                                                                                                                                                                       | gh api                |
| Deployed program           | ProgramData `796tZf2Q…Prs`; last deployed slot 449063805 = **2026-09-21T13:05:38Z**; ELF sha256 `fa7644fa…7531c6`; 30 ProgramData transactions 2022-01-30 to 2026-09-21 (about 22 after the last published audit). Instructions: Create/CreateV2/CreateUnchecked(V2)/CreateUncheckedWithPayer(V2), Withdraw, Cancel, TransferRecipient, Topup, Pause, Unpause, Update, ClaimFee, ClaimRoutedFee, TransferSender.                                                                                                                                                                    | RPC                   |
| Upgrade authority          | `5u7o2WGg…g2n7`, system-owned (1,654 SOL); keypair vs multisig undeterminable. UNKNOWN.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | RPC                   |
| Cancellation               | `cancelable_by_sender` / `cancelable_by_recipient` booleans at creation; on cancel, unlocked goes to the recipient and the remainder returns to the sender.                                                                                                                                                                                                                                                                                                                                                                                                                         | rust-sdk README; docs |
| Recipient / sender changes | Chosen at creation: only recipient, only sender, both, neither; `transferable_by_*` flags; contract-level Pause/Unpause and `can_update_rate`/`can_topup` exist and must be disabled for BAAL.                                                                                                                                                                                                                                                                                                                                                                                      | docs; SDK             |
| Custody                    | Escrow token accounts; Withdraw releases.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | SDK                   |
| Month model                | **Docs: "Monthly duration on Streamflow is fixed to 30.4 days."** (<https://docs.streamflow.finance/en/articles/9670413-create-a-vesting-contract>). The program-level SDK takes `period` in seconds and a `cliff` timestamp, but this was read only from the SDK mirror of the closed-source program.                                                                                                                                                                                                                                                                              | docs; SDK `state.rs`  |
| Unlock frequency / cliff   | `vested_available = floor(elapsed/period) x amount_per_period`, no partial unlocks; cliff releases `cliff_amount` at the cliff timestamp; accrual starts at the cliff when one is set; after `end_time` the entire remainder is claimable.                                                                                                                                                                                                                                                                                                                                          | SDK `state.rs`        |
| Rounding                   | Integer floor; fee math uses `f32` and the 2022 audit recorded "usage and storage of float" as an **accepted risk**. Fee percentage not established.                                                                                                                                                                                                                                                                                                                                                                                                                                | SDK; audit            |
| Audits                     | **OPCODES** (Paris): (a) 2022-02-08..02-23, public 2022-03-02, protocol `7fc6d89`, patches reviewed to `cf12851`: 9 findings, 1 major (missing sender validation on cancel, fixed), 3 minor, 5 informational; (b) 2022-06-20..06-29, revision 2.1 2022-07-13, `release/v2` `51e6312`: 10 findings, 1 medium (anyone could override closed/cancelled streams; fixed), 3 minor, 6 informational; several accepted risks (ATA owner checks, fee precision, float, dependencies); (c) partner-oracle program, 2022-03-02. Docs also name **FYEO** but link no report; **not obtained**. | rust-sdk PDFs; docs   |
| Covers deployed            | UNKNOWN: source private, about 22 upgrades since the last report, newer instructions (e.g. TransferSender, ClaimRoutedFee) not shown to be covered.                                                                                                                                                                                                                                                                                                                                                                                                                                 | -                     |
| Verification               | OtterSec verified-build: "On chain program not verified".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | verify.osec.io        |
| Maintenance                | Active: SDK pushed 2026-08-31, program upgraded 2026-09-21.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | gh api; RPC           |

**Schedule verdict: FAIL.** The documented 30.4-day month cannot reproduce BAAL calendar months (36 calendar months = 1095 or 1096 days, not 1094.4), and even with second-level parameters the program releases constant per-period amounts.

## 3. Additional candidate: Bonfida Token Vesting

Only serious additional candidate found (public source, a published audit, live mainnet program). Program `CChTq6PthWU82YZkbveA3WDf7s97BWhBK4Vx9bmsT743`; repo <https://github.com/Bonfida/token-vesting>.

- Four instructions: Init, Create, Unlock, ChangeDestination. **No cancel, no admin, no fees.** Unlock is callable by anyone and pays only the stored destination; ChangeDestination needs the destination owner's signature.
- Schedule = explicit list of `(release_time, amount)` lump unlocks at arbitrary UNIX timestamps. Classic SPL only.
- Audit: Kudelski Security, **2021-05-05**, commit `7195b1f4…` (present in the repo), 0 high/medium/low, 4 informational. Deployed **2021-05-13**, after two further program commits; deployed bytes not matched to either: UNKNOWN.
- Upgrade authority `5vmML6p6…NxGt`, system-owned, not frozen: UNKNOWN. Repo last touched 2024-04-03; program unchanged since 2021.
- **Schedule FAIL:** continuous per-second release would need 94.6 million 16-byte entries (the 10 MiB account limit allows about 655,360). A daily table releases nothing one second after `c`.

Not evaluated further: unaudited or hobby repositories surfaced by search (no published security evidence).

## 4. Exact schedule compatibility (Option A)

Target (approved, ADR-013): `W(t) = r x (t - c)` for `c < t < e`, `r = floor(A / D)`, `D = e - c`, 0 at and before `c`, `A` at and after `e` (the remainder `R` is released at `e`). `c` = TGE + 12 calendar months, `e` = TGE + 48 calendar months, `A` = 150,000,000 BAAL = 1.5 x 10^17 base units. The previous continuous formula `V(t) = floor(A x (t - c)/(e - c))` is superseded and is not identical to `W(t)`.

**What changed.** Phase 4 recorded G7 = FAIL because no constant-step staircase equals `V(t)` (`D` never divides `A`). Against `W(t)` that argument no longer applies: a 1-second staircase with the remainder released at `e` is, mathematically, `W(t)` itself. So G7 is no longer a mathematical impossibility for Jupiter Lock or Streamflow. It is **UNKNOWN, not PASS**, because the evidence is documentation and audited-era or SDK-mirror source, not demonstrated behaviour of the deployed programs:

- **Jupiter Lock:** frequency 1, `amount_per_period = r`, `number_of_period = D`, plus a second escrow with `cliff_time = e` and `cliff_unlock_amount = R`. On the audited-era formula this equals `W(t)` at all 12 oracle checkpoints. The deployed program (redeployed 2025-09-23) differs from the audited commit and was not shown to behave identically.
- **Streamflow:** one stream with period 1 s, `amount_per_period = r`, start `c`. The documented rule "after end_time everything remaining is claimable" gives the remainder, but whether it is claimable at exactly `e` or only strictly after is not established (checkpoint `final-vesting-timestamp` is recorded `unknown`). The documented 30.4-day month constrains only the UI. The program is closed source.
- **Bonfida Token Vesting:** still **FAIL**. It releases explicit `(time, amount)` lumps; a 1-second schedule needs about 94.7 million entries against a limit of about 655,360. A daily table releases 0 at `c + 1 s` where `W(c + 1) = r`.

Probe results for TGE 2026-10-04T00:00:00Z (`c` = 2027-10-04, `e` = 2030-10-04, `D` = 94,694,400 s = 1096 days because the window contains 29 Feb 2028), in base units (1 BAAL = 10^9). The "Jupiter documented config" column is the two-escrow configuration evaluated by the oracle, not an observed on-chain result. The last column is the amount by which the superseded `V(t)` exceeds `W(t)`:

| Probe       | W(t) (Option A)         | Jupiter documented config | Superseded V(t)         | V - W      |
| ----------- | ----------------------- | ------------------------- | ----------------------- | ---------- |
| c - 1 s     | 0                       | 0                         | 0                       | 0          |
| c           | 0                       | 0                         | 0                       | 0          |
| c + 1 s     | 1,584,042,984           | 1,584,042,984             | 1,584,042,984           | 0          |
| c + 30 d    | 4,105,839,414,528,000   | 4,105,839,414,528,000     | 4,105,839,416,058,394   | 1,530,394  |
| c + 31 d    | 4,242,700,728,345,600   | 4,242,700,728,345,600     | 4,242,700,729,927,007   | 1,581,407  |
| c + 90 d    | 12,317,518,243,584,000  | 12,317,518,243,584,000    | 12,317,518,248,175,182  | 4,591,182  |
| c + 12 mo   | 50,091,240,857,241,600  | 50,091,240,857,241,600    | 50,091,240,875,912,408  | 18,670,808 |
| c + 24 mo   | 100,045,620,400,665,600 | 100,045,620,400,665,600   | 100,045,620,437,956,204 | 37,290,604 |
| c + 36 mo   | 150,000,000,000,000,000 | 150,000,000,000,000,000   | 150,000,000,000,000,000 | 0          |
| TGE + 47 mo | 145,894,160,529,561,600 | 145,894,160,529,561,600   | 145,894,160,583,941,605 | 54,380,005 |
| e - 1 s     | 149,999,998,360,046,616 | 149,999,998,360,046,616   | 149,999,998,415,957,015 | 55,910,399 |
| e           | 150,000,000,000,000,000 | 150,000,000,000,000,000   | 150,000,000,000,000,000 | 0          |

Maximum `V - W` is `R - 1`: 55,910,399 base units (0.0559 BAAL) for a 1096-day window and 17,807,999 (0.0178 BAAL) for 1095 days.

## 5. Recommended vesting solution

**None. No candidate passes every gate, and none is selected.** Phase 6 re-evaluated all three against Option A:

| Gate | Jupiter Lock | Streamflow | Bonfida |
| ---- | ------------ | ---------- | ------- |
| G7   | UNKNOWN      | UNKNOWN    | FAIL    |

Jupiter Lock additionally fails G3 (its two audits cover a four-instruction 2024 commit, not the live program) and G6 (the official source repository returns 404). Streamflow fails G6 (closed-source program). G2 is UNKNOWN for all three (OtterSec verified-build reports "On chain program not verified"), and G4, G5 and G8 are UNKNOWN for all three. The existence of an audit report was never treated as evidence of scope.

**Option B is required before production** unless a provider is later verified against every gate. No gate is weakened to avoid that.

## 6. Remaining blockers

1. **Enforcement:** no mechanism passes every gate; Option B (purpose-built, independently audited vesting, ADR-013) is required and not started.
2. **Audit coverage:** Jupiter Lock's audits cover a four-instruction 2024 commit, not the live 2025 program. Streamflow's published audits are from 2022 and its program is closed-source.
3. **Verification:** no candidate has a verified build tying source to the on-chain bytes.
4. **Authority:** the upgrade authority behind every candidate is an unclassified system-owned account; whether it is a multisig is unknown.
5. **Cancellation / seizure** enforcement in deployed code is unverified for Jupiter Lock and Streamflow (configuration options are documented; the code is not readable).
6. **Schedule demonstration:** Option A on a deployed provider is documented but not demonstrated (G7 UNKNOWN).
7. Still open from earlier phases: independent-signer count, vesting for the other six allocations, wallet/explorer rendering and name conflicts for metadata, TGE event timestamp.

## Sources (all retrieved 2026-10-04)

- Jupiter: <https://developers.jup.ag/docs/lock>, <https://developers.jup.ag/docs/resources/audits>, audit PDFs in `jup-ag/docs` (`static/files/audits/lock-sec3.pdf`, `lock-ottersec.pdf`), <https://github.com/jup-ag/lock-sdk>, unofficial mirror <https://github.com/LordGenry/jup-lock>, <https://verify.osec.io/status/LocpQgucEQHbqNABEYvBvwoxCPsSbG91A1QaQhQQqjn>.
- Streamflow: <https://github.com/streamflow-finance/rust-sdk> (README, `state.rs`, `protocol_audit.pdf`, `audit_reports/protocol_audit_001.pdf`, `partner_oracle_audit.pdf`), <https://docs.streamflow.finance/en/articles/9670413-create-a-vesting-contract>, <https://docs.streamflow.finance/en/articles/9338573-has-streamflow-been-audited>, <https://verify.osec.io/status/strmRqUCoQUgGUan5YhzUZa6KqdzwX5L6FpUxfmKg5m>.
- Bonfida: <https://github.com/Bonfida/token-vesting> (README, `audit/Bonfida_SecurityAssessment_Vesting_Final050521.pdf`), <https://verify.osec.io/status/CChTq6PthWU82YZkbveA3WDf7s97BWhBK4Vx9bmsT743>.
- On-chain: <https://api.mainnet-beta.solana.com> (read-only `getAccountInfo`, `getSignaturesForAddress`, `getBlockTime`).

## Reproducing the numbers

The probe table comes from `token/src/schedule-compat.ts` (`constantStepModel`, `legacyReferenceVested`, `probeTable`); `tests/providers.test.ts` asserts that the recorded checkpoint statuses equal what the oracle computes.
