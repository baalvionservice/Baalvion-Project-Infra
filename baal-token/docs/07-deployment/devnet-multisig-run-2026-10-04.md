# Devnet run 2: multisig as creation authority, 2026-10-04

**Rehearsal only. Not an audit, not production, and test tokens have no value.** All keys (five members, the multisig create key, the mint, the program) were disposable and exist only on the author's machine; none are in the repository. This tests open item 1 of [mainnet-launch-sequence.md](mainnet-launch-sequence.md).

| Item                       | Value                                                                          |
| -------------------------- | ------------------------------------------------------------------------------ |
| Multisig product           | Squads v4, program `SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf` on Devnet     |
| Multisig account           | `HVM5PZPjcDEA3aJ6LswW1f7HfoZnA21siAt3np7uLMBU`, threshold 3 of 5, no time lock |
| Vault (creation authority) | `Duq11Yvqc2FqS1CeMZnqxnjCxDgU8pasos1e5yov7BS7` (vault index 0)                 |
| Vesting program id         | `5dmXvsAZfJyEnEix7YDGaj5o4PhdMCeWm3bUCcECcL9i`                                 |
| Rehearsal mint             | `2wVS3Tt7syvus2Af4mgkQe8NpXs8aMHtoTCJ3Tb448X6`                                 |
| Binary SHA-256             | `918093f93c38c5fb8736423734276c9129ad2c77dc468d631ff66818e91ee04e`             |

The binary was built with the mint and the **vault address** as its two embedded constants. The full supply was minted straight to the vault's token account, then the mint authority was revoked.

## Result

A `CreateSchedule` instruction was proposed through Squads (vault transaction, proposal, approvals). With 2 of 5 approvals execution did not create a schedule; with a third approval it executed, the program accepted the vault PDA as a signing creation authority, the schedule vault held exactly the allocation, and the beneficiary later claimed exactly the allocation. The multisig token account was debited by exactly the allocation each time (two schedules were created across two attempts, so 1,999,998,000... see note).

Note: the flow was run twice (the first run's check raced the confirmation). The vault finished at 999,998,000 test BAAL, which equals 1,000,000,000 minus two schedules of 1,000.

## What this settles and what it does not

**Settled:** a Squads-style multisig vault can act as this program's creation authority. The open item is closed for Squads v4 on Devnet.

**Not shown:** real hardware-wallet signers, a time lock, member changes, threshold changes after launch (an authority that can edit the multisig can change who controls future schedules: decide and disclose the multisig's own config-authority and upgrade policy), cliff-length windows, a second operator, and any audit. The program is NOT AUDITED and all 14 release-gate conditions remain `not-met`.
