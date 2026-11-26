# Devnet run: multisig time lock and signer rotation, 2026-10-04

**Rehearsal only, throwaway keys, worthless tokens.** Same Squads v4 multisig as the [earlier multisig run](devnet-multisig-run-2026-10-04.md) (`HVM5PZPjcDEA3aJ6LswW1f7HfoZnA21siAt3np7uLMBU`, threshold 3 of 5). It tests the administrative procedures the signer documents rely on.

| Check                                                                                                       | Result            |
| ----------------------------------------------------------------------------------------------------------- | ----------------- |
| A configuration change (set a 15-second time lock) executes with 3 of 5 approvals                           | Passed            |
| The multisig time lock reads 15 seconds afterwards                                                          | Passed            |
| A rotation (add a replacement signer, remove the "lost" signer) cannot execute before the time lock elapses | Passed (rejected) |
| The signer set is unchanged after that early attempt                                                        | Passed            |
| The same rotation executes once the time lock has elapsed                                                   | Passed            |
| Still 5 members, threshold still 3                                                                          | Passed            |
| The replacement is a member and the lost signer is not                                                      | Passed            |
| The removed signer can no longer approve a proposal                                                         | Passed            |
| The replacement signer can approve                                                                          | Passed            |

**What this settles:** a time lock on administrative changes works as the signer worksheet recommends, and a lost or compromised signer can be replaced by a threshold vote without any single key. **Not shown:** hardware-wallet signing, a time lock appropriate for production (hours or days, not 15 seconds), a real recovery after loss of a quorum, and a second operator. The early rejection is attributed to the time lock because the identical call succeeded after the delay; the error text was not asserted.
