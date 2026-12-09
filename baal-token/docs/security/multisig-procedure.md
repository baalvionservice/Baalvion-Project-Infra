# Multisig procedure

Updated 2026-10-04. **Draft. The Mainnet multisig does not exist.** The steps below were rehearsed on Devnet with Squads v4 and throwaway keys ([creation and schedule run](../07-deployment/devnet-multisig-run-2026-10-04.md), [time lock and rotation run](../07-deployment/devnet-multisig-admin-run-2026-10-04.md)). Hardware-wallet signing has not been rehearsed.

## Roles

| Role     | Who                          | Can                                                         |
| -------- | ---------------------------- | ----------------------------------------------------------- |
| Proposer | Any one signer               | Create a transaction and its proposal                       |
| Approver | Any signer                   | Approve or reject; three approvals are needed               |
| Executor | Any signer                   | Execute an approved transaction after any time lock         |
| Verifier | A signer who did not propose | Reconstructs the transaction independently before approving |

## Creating the multisig (once, at launch preparation)

1. All five signers have attested ([onboarding checklist](signer-onboarding-checklist.md)) and confirmed their addresses on their devices.
2. Create a Squads v4 multisig: five members, threshold 3, **no configuration authority**, a time lock (recommended 48 hours) set at creation or by the first configuration change.
3. Derive the vault address (vault index 0). Each signer independently derives it and compares. This vault address is compiled into the vesting program and cannot be changed afterwards.
4. Record the multisig and vault addresses; publish them after verification.

## A routine transaction (for example creating the founder schedule)

1. The proposer writes the transaction (inner instruction, accounts, amounts) from the approved file, never from memory.
2. Each approver **independently** reconstructs what the transaction does from the approved schedule file and compares (allocation, start, end, beneficiary, mint, program id). A transaction that cannot be explained field by field is rejected.
3. Three approve. If any approver sees a difference, they reject and say why.
4. After any time lock, a signer executes. All observers confirm on chain.
5. Inspect the result independently ([deployment procedure](../audit/deployment-procedure.md), steps 10 and 11) and record it.

Rehearsed result: with two approvals execution does nothing; with three the vesting program accepted the multisig vault as the signing creation authority and created the schedule exactly as specified.

## Administrative changes (members, threshold, time lock)

Always by proposal, three approvals, then the time lock, with a public notice at proposal time. Rehearsed: a configuration change is refused before the delay and accepted after it; a removed signer immediately loses all power; a replacement gains it. A change that lowers the threshold or reduces the independent signers below three is rejected by policy regardless of votes.

## Rotation after a lost or compromised signer

See [emergency-recovery-procedure.md](emergency-recovery-procedure.md). In short: propose adding the replacement and removing the lost signer in one proposal, three approvals, wait the time lock, execute, verify the signer set from the chain.

## Devnet rehearsal procedure (required before Mainnet)

Using the real hardware devices on Devnet only, with test SOL: (1) create a Devnet multisig with the real five addresses; (2) create and execute a schedule on a test mint; (3) fail an execution with two approvals; (4) set a time lock and execute a configuration change after the delay; (5) rotate a signer; (6) have the replacement approve and the removed signer fail; (7) repeat as a second operator without the first operator's help; (8) record every result in `docs/07-deployment/`. Rehearse the loss of one device and of two. Never reuse a Devnet multisig or key on Mainnet.

## Never

Approve a transaction you cannot read; sign several approvals in one sitting without reading each; approve under time pressure or because another signer already did; use any signer's key from a shared computer; let the proposer be the only person who has examined a transaction.
