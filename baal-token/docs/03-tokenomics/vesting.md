# Vesting specification

Approved for founder/team: 15%, 12-month cliff, 0% claimable before the cliff, no lump sum at the cliff, then a **constant per-second rate with any remainder released at the end** (36 months), calendar months in UTC. This is the **approved constant-rate-with-final-remainder schedule** ([ADR-013](../01-architecture/adr/ADR-013-vesting-decision-options.md), Option A, founder-approved 2026-10-04). **It is not identical to the previous continuous formula** of [ADR-006](../01-architecture/adr/ADR-006-founder-vesting-interpretation.md).

```
D = e - c              r = floor( A / D )              R = A - r * D
W(t) = 0               t <= c      (c = TGE + 12 calendar months)
W(t) = r * (t - c)     c < t < e   (e = TGE + 48 calendar months)
W(t) = A               t >= e      (the remainder R is released at e)
```

The superseded formula was `V(t) = floor(A * (t - c) / (e - c))`. `V(t) - W(t) = floor(R * (t - c) / D)`: never negative, at most `R - 1` base units, i.e. 55,910,399 (0.0559 BAAL) for a 1096-day window and 17,807,999 (0.0178 BAAL) for a 1095-day window. `W` never releases early and never exceeds `A`.

`W` is the amount **eligible** for distribution. Eligible is not distributed and not circulating ([supply model](supply-model.md)).

Other allocations (treasury, community/ecosystem, future development, liquidity, marketing/partnerships, operations reserve): **schedule TBD**, not approved. Nothing is calculated for them ([ADR-007](../01-architecture/adr/ADR-007-unspecified-allocation-schedules.md)).

## Status

| Item                                              | State                                                                                                                                                                          |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Founder/team schedule                             | approved                                                                                                                                                                       |
| Other six schedules                               | TBD                                                                                                                                                                            |
| Specification calculator (`token/src/vesting.ts`) | implemented, tested                                                                                                                                                            |
| Founder schedule (Option A)                       | **approved and fully specified** (`token/src/constant-rate.ts`, `tests/constant-rate.test.ts`)                                                                                 |
| On-chain enforcement                              | **not yet implemented; decision OPEN; no provider passes every gate, Option B required** ([ADR-008](../01-architecture/adr/ADR-008-vesting-enforcement-decision-framework.md)) |

The calculator is a specification and test oracle. Multisig custody would be a different, trust-based mechanism and is not equivalent to on-chain vesting.

## Tested behaviour

Cliff boundary (before, at, one second after), continuous growth with no lump sum, final date and exact cap, floor rounding, monotonicity, calendar edge cases (31st, leap day, shorter months, no drift), impossible claim histories. Files: `tests/vesting.test.ts`, `tests/founder-vesting.test.ts`, `tests/constant-rate.test.ts` (Option A acceptance suite, golden vectors in `tests/constant-rate-vectors.ts`).
