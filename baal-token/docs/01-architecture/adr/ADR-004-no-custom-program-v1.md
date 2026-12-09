# ADR-004: No custom program in v1

**Status:** Accepted (Phase 0, founder-approved). **Date:** 2026-10-04.

## Context

Custom on-chain programs (vesting, staking, sale) add audit cost, upgrade-authority risk and exploit surface. v1 has no sale, no staking and no governance requiring one.

## Decision

Version 1 uses only the standard SPL Token program. `contracts/` stays empty. The vesting calculator is a specification and test oracle only.

## Consequences

- Nothing bespoke to audit or exploit.
- **Vesting cannot be enforced on-chain by this project's own code.** Locked allocations would need a third-party on-chain mechanism or a custody arrangement. This is addressed by [ADR-008](ADR-008-vesting-enforcement-decision-framework.md): the decision is open, and custody-based release is not equivalent to on-chain vesting.
- Any later requirement for a program needs a new ADR, an independent audit, and a decision on upgrade authority.

## Phase 5 update (2026-10-04)

Unchanged and still in force. [ADR-013](ADR-013-vesting-decision-options.md) compares three ways to resolve vesting enforcement. The founder accepted Option A for the schedule in Phase 6, which does not change this ADR. Option B (a purpose-built vesting program) would supersede it, and per the Phase 6 decision it is **required before production if no existing provider passes every gate**; on current evidence none does. Building it needs its own go-ahead, an independent audit and an immutable-program policy. No custom program is written or authorised by this update.

## Phase 7 update (2026-10-04)

Still in force for production. A **local, undeployed, unaudited** design and test suite for the Option B vesting program now exists in `contracts/baal-vesting/` (see the [security spec](../../security/vesting-program-security-spec.md)). It does not authorise a deployment: that stays blocked by the [release gate](../../07-deployment/vesting-program-release-gate.md). The upgrade policy is proposed in [ADR-014](ADR-014-vesting-program-upgrade-authority.md). This ADR is superseded only when the founder accepts ADR-014 and the gate is met.
