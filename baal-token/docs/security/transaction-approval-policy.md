# Transaction approval policy

Updated 2026-10-04. **Draft, not in force.** It defines what every multisig transaction must have before anyone signs, so approval is a decision rather than a habit.

## Classes of transaction

| Class                | Examples                                                                | Approvals                                       | Time lock                                                                 | Extra requirement                                              |
| -------------------- | ----------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------- |
| A. Launch-critical   | Creating the founder schedule; moving the treasury allocation to a pool | 3 of 5, at least 2 independent                  | Applied                                                                   | Counsel's written approval on file; second-person verification |
| B. Treasury movement | Paying a vendor, funding operations                                     | 3 of 5, at least 1 independent                  | Applied if over the policy limit                                          | Written purpose, amount and recipient; recorded afterwards     |
| C. Administrative    | Add or remove a signer, change threshold or time lock                   | 3 of 5, at least 3 independent after the change | **Required**                                                              | Public notice at proposal time                                 |
| D. Emergency         | Rotation after a compromise                                             | 3 of 5                                          | Time lock applies unless counsel and independent signers agree in writing | Incident record                                                |

## Before approving, a signer must confirm (all of them)

1. **Purpose:** a written request exists describing why, signed by the proposer, referencing an approved decision.
2. **Exact content:** programs called, accounts, amounts in base units, recipient addresses, as read from the device screen and a second independent decoding, not copied from the proposer.
3. **Matches the plan:** the amounts and addresses equal the approved schedule or budget file; nothing extra is bundled.
4. **Destination safety:** recipient addresses were confirmed through a channel independent of the proposal (for example by a call), not through the same message.
5. **Reversibility:** whether the action can be undone; if not, a second reviewer has examined it.
6. **No pressure:** the signer is under no deadline pressure; a request marked "urgent" gets more scrutiny, not less.
7. **Conflicts:** the signer has no interest in the outcome that they have not disclosed.

## Limits and records

- Any single transfer or cumulative monthly spend above a limit set by the founder and counsel is class A.
- Every proposal, approval and execution is recorded with date, signers and the explanation; the public record (transaction ids) is kept. Records are retained for at least seven years (counsel to confirm).
- A rejection is a normal outcome and never needs justification beyond a sentence.

## Prohibited

Blind signing, signing transactions that bundle unrelated instructions, approving on someone else's description, approving from a phone message, bypassing the time lock except as class D, and any transaction that would move tokens out of an existing vesting vault (the program makes this impossible; a request to do so is a red flag).
