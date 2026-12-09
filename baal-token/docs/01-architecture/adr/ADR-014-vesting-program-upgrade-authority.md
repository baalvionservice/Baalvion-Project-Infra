# ADR-014: Upgrade authority of the BAAL vesting program

**Status:** **Proposed** (Phase 7, 2026-10-04). Needs the founder's decision before any deployment. **Scope:** policy only. No program is deployed, no key exists, and the BAAL mint does not exist.

## Context

[ADR-013](ADR-013-vesting-decision-options.md) accepted Option A as the founder schedule and made a purpose-built vesting program (Option B) the production fallback because no provider passes every gate. The program is specified in the [security spec](../../security/vesting-program-security-spec.md). It has no admin instruction of its own, but on Solana the **loader** gives whoever holds the program's upgrade authority the power to replace the code, and therefore every guarantee in the spec. An upgrade authority is the largest privileged instruction a program can have, and it is not visible in the program's source.

Two facts constrain this decision:

- Whether a program can still be upgraded is a property of the on-chain program-data account (an upgrade-authority field that is either set or empty). It is **not** a property of the source code, the documentation or any user interface. A page that hides an "upgrade" button proves nothing.
- A program with no upgrade authority cannot be patched. A defect in it is permanent, and tokens in its vaults follow the defective code.

## Options

| #   | Criterion                            | A. No production upgrade authority                                                                                                        | B. Time-limited development authority, removed before production                                                                             | C. Permanent multisig upgrade authority                                                                                                       |
| --- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | What beneficiaries must trust        | The reviewed bytes and nothing else. Verifiable by reading one account.                                                                   | During the window: the development key. After removal: as A. The removal must be proven by chain data, which is the same check as A.         | The multisig, forever: its signers, their keys, their future behaviour, and any change to the multisig itself.                                |
| 2   | Can a defect be fixed                | No. Mitigation is audit, rehearsal and a deliberately small program. Funds already in vaults cannot be rescued.                           | Yes during the window; none after. The window should end before any real schedule is funded.                                                 | Yes, quickly, by a threshold of signers. The same power can also replace the vesting rules.                                                   |
| 3   | Can the vesting guarantee be revoked | Not by the project.                                                                                                                       | Only before the window ends, when no beneficiary funds exist.                                                                                | Yes: five-signer threshold can ship code that moves vault tokens. Vesting becomes a promise about governance, not code (the ADR-008 concern). |
| 4   | Consistency with published rules     | Matches [ADR-004](ADR-004-no-custom-program-v1.md)'s requirement of "an immutable-program policy" and the no-admin design of the program. | Matches, provided the removal is verified.                                                                                                   | Contradicts the stated no-admin, no-seizure design. Needs its own public disclosure.                                                          |
| 5   | Principal new risk                   | A permanent bug. Probability reduced by the audit; impact is not.                                                                         | A removal step done wrongly or skipped (authority left set while documentation says otherwise); a compromised development key in the window. | Signer collusion or compromise; coercion; key loss that blocks urgent fixes.                                                                  |
| 6   | Operational cost                     | Lowest after deployment. One final deploy step that cannot be repeated.                                                                   | One extra ceremony (set authority to none) and one verification.                                                                             | Ongoing signer operations, rotation, and monitoring of the authority forever.                                                                 |
| 7   | How a third party verifies           | Read program-data: no authority. Done once, can be repeated by anyone.                                                                    | Same read after the window; the window itself is a documented period.                                                                        | Read program-data: authority equals the multisig; then continuously verify the multisig's membership.                                         |

## Decision (recommended)

**Option A: the production program has no upgrade authority.** B is accepted only for Devnet and local use, which is where fixes are expected. C is rejected for production: it would turn the vesting guarantee into a governance promise, which is exactly what ADR-008 refused to treat as equivalent to on-chain enforcement.

No compelling reason to depart from A has been documented. The condition that would justify revisiting it is a finding in the audit that a class of defect is plausible enough that an unpatchable program is the greater risk. In that case the founder must decide explicitly, in a new ADR, and the public text must say plainly that an upgrade authority exists and who holds it.

## Rules that follow from this decision

1. **The word "immutable" (or "final", "locked", "cannot be changed") may be used about the production program only after the upgrade-authority field of its program-data account has been read from the network and found empty, and the read is recorded in the deployment record.** Until then the documentation says "no upgrade authority is intended" and nothing stronger.
2. A claim must never be derived from the code, a UI, a README or a transaction log of the removal step. It is derived from the account.
3. The production binary is deployed once, as final, only after every item of the [release gate](../../07-deployment/vesting-program-release-gate.md). There is no staging upgrade on mainnet.
4. Devnet and local builds may use a development authority. They must use a **different program id** from production and must be described as test deployments.
5. The upgrade-authority check is part of every audit pass and every Devnet rehearsal (checklist section 5), and is repeated by an independent operator.
6. If the authority is ever set on a production program (option B window on mainnet, or option C), the program must not be described as final, and this ADR must be superseded first.

## Consequences

- A defect after deployment cannot be patched. The recovery path is a new program id and a beneficiary-signed migration of future allocations, which does not rescue tokens already in the old vaults.
- Because of that, Option A raises the standard for the audit, the number of rehearsals and the independence of reproduction. It is the reason the gate requires two rehearsals and an independent operator.
- The binary embeds the mint and creation authority. Rehearsal binaries therefore differ from production in two constants; the audit must verify that this is the only difference.
- ADR-004 is not superseded by this ADR. It stays in force until a custom program is authorised by the founder and cleared by the release gate. This ADR only fixes what the upgrade policy would be.

## Not decided here

Whether to build the program at all in production (ADR-004/ADR-008 stay open), the auditor, the verified-build tooling, and the identity of the creation authority.
