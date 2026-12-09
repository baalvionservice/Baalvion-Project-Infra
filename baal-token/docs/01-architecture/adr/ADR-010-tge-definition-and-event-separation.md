# ADR-010: TGE definition and event separation

**Status:** Accepted (Phase 3, founder-approved wording). **Date:** 2026-10-04.

## Decision

> The TGE occurs when the fixed 1,000,000,000 BAAL supply has been minted, the approved initial allocation structure has been established, all required initial allocation/vesting arrangements have been completed, and the project is technically ready for the public launch event. Public trading/liquidity is a separate event and must not be treated as evidence that the token supply was created.

Seven separate events, in order, none of which has occurred (`token/events.json`, validated):

1. Token generation (supply minted, mint authority revoked)
2. Allocation and vesting initialization
3. Public announcement
4. Liquidity creation
5. Trading opening
6. Market-data submission
7. Public product launch

The TGE is the composite of events 1 and 2 plus technical readiness. Events 4 to 6 are explicitly **not** TGE prerequisites and the validator rejects any document that makes them so. "Launch" is never used alone: the validator rejects a bare "launch" label, and the website says "token generation" and "TGE".

The website must never imply that creating the token creates demand, value, liquidity or an exchange listing. Every page now says so, and a test enforces it.

## Phase 4 note (2026-10-04)

Event 2 (allocation and vesting initialization) cannot occur while vesting enforcement is open, and Phase 4 verified that no evaluated provider qualifies ([ADR-008](ADR-008-vesting-enforcement-decision-framework.md)). `token/src/release-gates.ts` lists the TGE blockers and a test asserts the TGE stays blocked; the events validator still rejects any event marked occurred. Metadata finalization is not a TGE event and must not precede the rehearsal ([ADR-012](ADR-012-metadata-metaplex-lifecycle.md)).

## Remaining ambiguity (recorded in `events.json`)

1. **Which instant is the TGE timestamp for `c` and `e`?** The TGE needs the vesting arrangement completed, but a vesting arrangement that takes absolute start and end times needs the TGE timestamp first. The timestamp must be fixed and published before the arrangement is created (a pre-committed time), or the arrangement must accept a later start. Undecided.
2. "Technically ready for the public launch event" has no checklist, and "the public launch event" is not mapped to one of the seven.
3. "All required arrangements" is undefined while six schedules are TBD: must TBD allocations have arrangements before the TGE?
4. Who declares that the TGE occurred, and on what evidence.
5. Tolerance between validator-reported block time and wall-clock time.

## Consequences

- With vesting enforcement OPEN ([ADR-008](ADR-008-vesting-enforcement-decision-framework.md)), event 2 cannot complete, so **the TGE cannot occur**.
- Token generation by itself (event 1) would not be the TGE under this definition.
