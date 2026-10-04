# Vesting provider evaluation (Phase 3 result: nothing verified, no provider selected)

**Status: the decision is OPEN ([ADR-008](../01-architecture/adr/ADR-008-vesting-enforcement-decision-framework.md)). Founder vesting cannot proceed to production until a candidate passes every mandatory gate.**

## What Phase 3 could and could not do

Phase 3 ran **with no network access**. No documentation, audit report, explorer or program account could be read. Therefore:

- Every one of the 27 facts for **Jupiter Lock** and **Streamflow** is **UNKNOWN**, with no evidence recorded. Nothing was taken from memory, marketing or reputation, because the rule is that unknown never becomes PASS.
- Both candidates were named by the founder. No other candidate was identified, because discovery needs search.
- The comparison below is a **mathematical specification of what a compatible schedule must do**, run against generic schedule shapes. It says nothing about what any real provider does.

Machine-readable record: [token/vesting-providers.json](../../token/vesting-providers.json), checked by `token/src/providers.ts`. The validator makes it impossible to record PASS without dated https evidence, to record a gate PASS when its facts, audit scope or schedule comparison do not support it, to record a mismatch as anything but FAIL, or to mark a candidate RECOMMENDED unless all seven gates are PASS.

### Candidate results

| Candidate    | G1 compat | G2 audit | G3 authority | G4 schedule | G5 cancel/seize | G6 verify | G7 no blocker | Recommendation  |
| ------------ | --------- | -------- | ------------ | ----------- | --------------- | --------- | ------------- | --------------- |
| Jupiter Lock | UNKNOWN   | UNKNOWN  | UNKNOWN      | UNKNOWN     | UNKNOWN         | UNKNOWN   | UNKNOWN       | NOT RECOMMENDED |
| Streamflow   | UNKNOWN   | UNKNOWN  | UNKNOWN      | UNKNOWN     | UNKNOWN         | UNKNOWN   | UNKNOWN       | NOT RECOMMENDED |

No FAIL results exist. No audit evidence exists: auditor, report, date, audited version and whether the deployed program is covered are all UNKNOWN for both.

### Questions the verifier must answer for each candidate (all 27 facts)

Solana compatibility; classic SPL compatibility; deployed program id; audit report; audit date; auditor; whether the audit covers the **deployed** version (match the audited commit to the on-chain program via a verifiable build); upgrade authority (who, threshold, timelock); admin authority; emergency authority; cancellation rights; seizure or force-transfer; recipient-change rights; schedule precision; cliff behaviour; linear behaviour; time calculation (does it take absolute timestamps, or month counts?); rounding; calendar-month support; ability to reproduce `V(t)`; public verification; historical incidents; operational status; fees; custody model; upgradeability; failure and recovery behaviour.

## Schedule compatibility test (BAAL side, computed locally)

`token/src/schedule-compat.ts` computes the BAAL reference `V(t) = floor(A x (t - c) / (e - c))` (zero up to and including `c`) at twelve checkpoints, and compares a candidate model against it. `A` = 150,000,000 BAAL. Values in whole BAAL. The last three columns are **generic shapes, not providers**.

| Checkpoint              | Instant (UTC)        | BAAL V(t)     | Absolute `c`/`e`, per-second linear, floor | Fixed 30.4-day months | Calendar boundaries, daily steps |
| ----------------------- | -------------------- | ------------- | ------------------------------------------ | --------------------- | -------------------------------- |
| tge                     | 2026-10-04T00:00:00Z | 0.000         | match                                      | match                 | match                            |
| one-second-before-cliff | 2027-10-03T23:59:59Z | 0.000         | match                                      | MISMATCH (27410.694)  | match                            |
| exact-cliff             | 2027-10-04T00:00:00Z | 0.000         | match                                      | MISMATCH (27412.281)  | match                            |
| one-second-after-cliff  | 2027-10-04T00:00:01Z | 1.584         | match                                      | MISMATCH (27412.283)  | MISMATCH (-1.584)                |
| leap-day-29-feb         | 2030-02-28T00:00:00Z | 49954379.562  | match                                      | MISMATCH (100444.999) | match                            |
| thirty-day-month        | 2027-05-01T00:00:00Z | 4105839.416   | match                                      | MISMATCH (33414.970)  | match                            |
| thirty-one-day-month    | 2027-04-01T00:00:00Z | 4242700.730   | match                                      | MISMATCH (33615.060)  | match                            |
| thirtieth-august        | 2028-02-29T00:00:00Z | 25045620.438  | match                                      | MISMATCH (64028.685)  | match                            |
| month-24                | 2028-01-31T12:00:00Z | 49954379.562  | match                                      | MISMATCH (100444.999) | match                            |
| month-36                | 2029-01-31T12:00:00Z | 100045620.438 | match                                      | MISMATCH (173677.808) | match                            |
| month-47                | 2029-12-31T12:00:00Z | 145757299.270 | match                                      | MISMATCH (240507.747) | match                            |
| final-vesting-timestamp | 2030-10-04T00:00:00Z | 150000000.000 | match                                      | match                 | match                            |

Reading the table:

- Only the shape that takes **calendar-derived absolute start and end timestamps** and releases **per second** with floor rounding matches everywhere. That is the shape a provider must offer, or be configurable into, to pass G4.
- **Fixed-duration months (30.4 days) are a mismatch** at every interior checkpoint (off by up to roughly 240,000 BAAL at month 47). This must be flagged FAIL for any provider that counts months this way, unless an equivalent configuration with calendar-derived absolute timestamps is demonstrated.
- **Stepped release** matches only when the probe happens to fall on a step boundary; one second after the cliff it mismatches. A daily-step provider is not exactly compatible. (The matches in the daily column are an artefact of midnight-aligned test instants, not equivalence.)
- A lump sum at the cliff fails at the exact cliff (tested).
- Calendar edges are covered: 29 Feb (TGE on 29 Feb 2028, month 24 = 28 Feb 2030), a 30-day step (1 Apr), a 31-day step (1 Mar), 30 Aug + 18 months = 29 Feb 2028 (clamped, no drift), months 24, 36 and 47, and the final timestamp.

Even a provider with per-second absolute-timestamp linear vesting still needs its **rounding, cliff-boundary inequality (`t <= c` is zero) and on-chain clock behaviour** verified, and the `t = c` instant must yield zero. All remain UNKNOWN.

## Required schedule (from ADR-006)

Start at absolute timestamp `c`, end at absolute timestamp `e`, nothing releasable before `c`, no lump sum, continuous linear release between, full allocation exactly at `e`. The schedule must be representable without calendar logic on-chain. Granularity and rounding must reconcile with `V(t)`.

## Gates (all must pass; failing any one disqualifies)

| #   | Gate                                                                                                                     | What counts as verification                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | Works with the classic SPL Token program on Solana today                                                                 | Mainnet usage with classic SPL mints; current docs; tested on devnet (VERIFY)                                                                   |
| G2  | Independent security audit exists and covers the **deployed** program version                                            | Audit report obtained from the auditor (not the vendor), commit/hash matched to the on-chain program via a reproducible/verified build (VERIFY) |
| G3  | Upgrade authority is revoked, or held by a multisig with a timelock and a published signer policy                        | Read the program's upgrade authority on-chain (VERIFY)                                                                                          |
| G4  | Our exact schedule is expressible, and the program's maths reconciles with `V(t)` to the base unit or a documented bound | Test with the program's own tooling on devnet and compare                                                                                       |
| G5  | No party can seize, redirect or cancel founder vesting unless that behaviour is explicitly chosen and disclosed          | Read the code and accounts model (VERIFY)                                                                                                       |
| G6  | Anyone can verify the schedule and balances publicly from on-chain accounts without trusting the vendor's website        | Demonstrate with a block explorer or RPC                                                                                                        |
| G7  | No unresolved critical incident or exploit in its history, and incident handling is documented                           | Search incident databases and audit follow-ups (VERIFY)                                                                                         |

## Scored criteria (after gates)

Record the evidence, source and date for each. Do not score from memory.

| Criterion                       | Questions                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------- |
| Current Solana compatibility    | Maintained against current Solana versions? Deprecation notices? Last deployment/update date?     |
| Audited security                | Number and independence of auditors; scope; findings and whether all critical/high were fixed     |
| Audit recency                   | Date of last audit versus date of last program change; are post-audit changes covered?            |
| Program upgrade authority       | Who, what threshold, timelock, history of upgrades                                                |
| Custody model                   | Are tokens escrowed in a program-owned account? Who can move them? Can the vendor?                |
| Beneficiary control             | Who can change the recipient? What happens if the beneficiary key is lost or compromised?         |
| Revocation behaviour            | Can the creator cancel? Partially? What happens to unvested tokens?                               |
| Emergency behaviour             | Pause, freeze or admin override functions? Who holds them? Failure modes if the vendor disappears |
| Token compatibility             | Classic SPL; decimals 9; mint with no freeze authority; behaviour with wallets and explorers      |
| Transparency                    | Open-source code, verifiable build, public docs of the account layout                             |
| Historical incidents            | Exploits, outages, disputed claims, response quality                                              |
| Operational reliability         | Uptime of any off-chain components needed to claim; works if the vendor's site is down?           |
| Documentation                   | Complete, current, consistent with the code                                                       |
| Fees                            | Creation, claim and any percentage fees; who pays; changeable by the vendor?                      |
| Public verifiability of vesting | Third parties can recompute vested amounts from chain data alone                                  |

## Candidates

Jupiter Lock and Streamflow were named by the founder and are recorded with every gate UNKNOWN (see above). Additional candidates should be found by fresh online research. If a candidate fails a gate it is dropped; if none pass, the decision stays OPEN and the options in ADR-008 apply (openly trust-based custody, which is **not equivalent**, or delaying launch).

See the results table at the top of this document.

## Process

1. Build a candidate list from independent sources; record how each was found.
2. For each, fill the gate table with evidence and dates. Another person re-verifies the audit link, program address and upgrade authority independently.
3. Rehearse the winning option on devnet (see [devnet-rehearsal](../07-deployment/devnet-rehearsal.md)) and reconcile against `V(t)`.
4. Record the decision as an amendment to ADR-008 before any data-model change.
5. Re-verify immediately before Mainnet; the facts above change over time.
