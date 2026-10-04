# Signer policy (operational)

Updated 2026-10-04. **Nothing here is decided or in force.** No signer has been chosen, no hardware wallet bought, no Mainnet key exists. The independence analysis (why three of five must be independent) is in [../05-treasury/signer-policy.md](../05-treasury/signer-policy.md); the decisions the founder must make are in [signer-decisions.md](../05-treasury/signer-decisions.md). This file turns them into operating rules once decided.

## Who may be a signer

Five named humans, each a real person who controls their own hardware wallet. At least three are independent under the criteria in `token/treasury-policy.json` (no financial or personal tie to the team, free to refuse without penalty, distinct from each other). A signer must not hold a vesting beneficiary key, an allocation role, or custody of another signer's device. A company or a shared device is not a signer.

## What a signer does and does not do

- Verifies every transaction independently on their own device before signing (the [approval policy](transaction-approval-policy.md)).
- Keeps the device and recovery material private, offline and in a location only they control.
- Answers check-ins and attends rehearsals; reports loss, theft, coercion or any conflict of interest immediately.
- **Never** shares a seed phrase, a recovery phrase or a PIN with anyone, including the founder, the project, an auditor or a lawyer, and never types it into a computer or phone. The project never asks for one. A request for it is a sign of fraud.
- Never signs a transaction they cannot read and verify, and never signs under time pressure.

## Rules for the signer set

| Rule                                                                    | Setting                                                                                                               |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Threshold                                                               | 3 of 5                                                                                                                |
| Independent signers                                                     | At least 3                                                                                                            |
| Time lock on administrative changes (members, threshold, configuration) | Required; recommended 48 hours; rehearsed on Devnet ([run](../07-deployment/devnet-multisig-admin-run-2026-10-04.md)) |
| Multisig configuration authority                                        | None: changes go through the same threshold                                                                           |
| Membership change                                                       | Only by 3 signers, after the time lock, with a public notice                                                          |
| Re-attestation                                                          | Annually and on any change of circumstances (independence ends immediately on a tie)                                  |
| Compensation and liability                                              | Agreed in writing with counsel; independence must not be compromised by payment                                       |

## Records (kept outside the repository)

For each signer: identity, public address, device model and serial last digits, date of verification, attestation, backup location class (not the location itself). The repository records only that an attestation exists, by reference, in `token/mainnet-approval.json`. **No name, address or key belongs in this repository** (a guard enforces it for allocation roles).

## Related

[hardware-wallet-procedure.md](hardware-wallet-procedure.md), [multisig-procedure.md](multisig-procedure.md), [emergency-recovery-procedure.md](emergency-recovery-procedure.md), [signer-onboarding-checklist.md](signer-onboarding-checklist.md).
