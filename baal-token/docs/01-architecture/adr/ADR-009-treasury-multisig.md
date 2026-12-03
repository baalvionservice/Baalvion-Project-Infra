# ADR-009: Treasury multisig threshold and signer requirements

**Status:** Accepted as an initial design; nothing implemented. **Date:** 2026-10-04.

## Context

The treasury holds 20% of supply. A single key is unacceptable. The founder approved an initial 3-of-5 multisig with, in Phase 3, at least three signers independent of the founding team (only then does 3-of-5 give genuine independent approval), with no wallets or keys created and no signers named.

## Decision

- Threshold 3, signer count 5, **at least three independent signers** (amended in Phase 3; Phase 2 said one). Recorded in `token/treasury-policy.json` with five unnamed slots; identities and addresses must be `null` (validator-enforced).
- **Independent** means: not an employee, contractor, equity or token holder from the allocations, relative, or financially dependent party of the founding team, and able to refuse to sign without consequence. Counsel should refine this definition.
- Recovery requirements (recorded, not yet procedures): single-signer key loss, signer compromise, two signers unavailable, signer rotation, loss of quorum.
- Signer hardware: hardware wallets, no hot keys. The multisig mechanism (for example a native SPL Token multisig or a dedicated multisig program) is **not chosen**; any program involved needs the same verification as in ADR-008. VERIFY current capabilities before choosing.

## Rationale

3-of-5 tolerates two unavailable or lost signers and requires a majority to act. An independent signer adds a check beyond the team.

## Consequences

- **Resolved in Phase 3:** with one or two independent slots the others can reach 3 alone, so independence is cosmetic. With three independent slots the others (2) cannot, so every transaction needs at least one independent signature. The cost: the three independents can act without the team. See [signer-policy](../../05-treasury/signer-policy.md). Whether a specific signer can be made mandatory depends on the mechanism (VERIFY).
- No treasury movement can occur until signers exist, which is a launch dependency.

## Unresolved questions

1. What do the two non-independent slots represent?
2. Who selects and vets independent signers, and how is independence monitored over time?
3. Multisig mechanism, and whether timelocks or per-member permissions are available (VERIFY).
4. Geographic, organisational and device separation requirements.
5. Whether the launch/mint authority and other role keys use a separate structure.
6. Compensation or liability arrangements for signers (counsel).
