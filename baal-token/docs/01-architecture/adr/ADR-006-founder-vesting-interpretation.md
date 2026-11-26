# ADR-006: Founder/team vesting interpretation

**Status:** Accepted in Phase 2; **the rounding and release rule below is superseded by [ADR-013](ADR-013-vesting-decision-options.md) (Option A, founder-approved in Phase 6)**. The cliff, 0% before and at the cliff, no lump sum, 12 + 36 calendar months in UTC and absolute `c`/`e` remain in force. **Date:** 2026-10-04.

## Context

Phase 0 approved "12-month cliff followed by 36-month linear vesting" for the 15% founder/team allocation (150,000,000 BAAL). The phrase has two common readings: a lump sum released at the cliff, or nothing at the cliff followed by linear release. It also leaves open how months are counted and how amounts round.

## Decision

Let `A` be the founder allocation in base units, `s` the TGE timestamp (UTC unix seconds), `c = s + 12 calendar months`, `e = s + 48 calendar months`. The vested (eligible) amount at time `t` is:

```
V(t) = 0                                  for t <= c
V(t) = floor( A * (t - c) / (e - c) )     for c < t < e
V(t) = A                                  for t >= e
```

- **0% is claimable before the cliff, and at exactly the cliff.** There is no lump-sum release at the cliff.
- Vesting is **continuous**, per second, from month 12 through month 48 (not monthly steps).
- TGE unlock is 0%.
- **Calendar months in UTC**, always counted from `s` (never from a previous boundary, so there is no drift). If the target month is shorter, the day is clamped to its last day (31 Jan + 1 month = 28/29 Feb). Time of day is preserved. Month lengths differ, so `e - c` is not exactly 3 x 365 days and 24 months after TGE is about, not exactly, one third vested.
- **Rounding:** floor, in base units, so `V(t)` never exceeds the ideal line and `V(e) = A` exactly with no dust.
- `V` is the **eligible** amount. It says nothing about what has been distributed or is circulating (see the supply model).

Originally encoded in `token/allocation.json` as `releaseShape: "zero-before-cliff-then-continuous-linear"` (now `"zero-before-cliff-then-constant-rate-with-final-remainder"`, see the Phase 6 amendment) and `monthCounting: "calendar-months-utc-from-tge"`; the validator rejects any other value. Implemented in `token/src/vesting.ts` and tested in `tests/founder-vesting.test.ts`.

## Phase 6 amendment (2026-10-04): superseded by Option A

The founder approved Option A in [ADR-013](ADR-013-vesting-decision-options.md). The authoritative schedule is now:

```
D = e - c           r = floor(A / D)           R = A - r x D
W(t) = 0                  t <= c
W(t) = r x (t - c)        c < t < e
W(t) = A                  t >= e              (R is released at e)
```

**This is the approved constant-rate-with-final-remainder schedule. It is NOT identical to the continuous formula `V(t)` above.** `V(t) - W(t) = floor(R x (t - c)/D)` is never negative and at most `R - 1` base units (55,910,399, i.e. 0.0559 BAAL, for a 1096-day window; 17,807,999 for 1095 days). `W` never exceeds `V` and never exceeds `A`. The `V(t)` text above is kept as the historical decision; only `W(t)` is the specification. Everything else in this ADR (0% at and before the cliff, no lump sum, calendar months in UTC counted from the TGE, absolute offline `c` and `e`, "eligible is not circulating") is unchanged. "Rounding: floor" now applies to the rate `r`, not to a running amount.

## Rationale

It is the reading that matches "0% claimable before the cliff" and "no lump-sum cliff release" exactly, is simple to state publicly, and can be verified independently by anyone with the formula. Per-second vesting maps directly onto on-chain vesting schedules that take a start time, an end time and a per-second rate, with absolute timestamps `c` and `e` computed offline from the calendar.

## Consequences

- Any enforcement mechanism must be configured with start `c` and end `e` as absolute timestamps, zero before `c`, and must equal Option A's `W(t)` (ADR-013), not the superseded `V(t)`; a mechanism that cannot do this does not implement the approved schedule.
- The calendar calculation is done offline, so on-chain behaviour does not depend on calendar logic.

## Unresolved questions

1. **What event is TGE?** Defined in [ADR-010](ADR-010-tge-definition-and-event-separation.md); which instant supplies the timestamp is still ambiguous there. It must be one fixed, publicly recorded timestamp.
2. On-chain clocks are validator-reported estimates and can differ slightly from wall-clock time. What tolerance is acceptable?
3. Resolved by ADR-013: Option A is the specification, so a provider must equal `W(t)`; the difference from `V(t)` is disclosed publicly.
4. If the mechanism is funded after TGE, does the schedule start still use `s`?
5. Tax and legal treatment of vesting is for counsel.
