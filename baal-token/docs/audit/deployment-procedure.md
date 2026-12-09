# Deployment procedure

Updated 2026-10-04. **A plan for review, not an instruction to run.** Nothing here has been done on Mainnet. Every Mainnet step is performed by humans on hardware wallets, outside CI, after the [human approval checkpoint](../launch/human-approval-checkpoint.md) is satisfied and `launch-tools/mint-guard.mjs` agrees. Each step below was rehearsed on Devnet or with test fixtures; the records are linked. The ordering and the stop conditions are the point: **stop at the first unexpected output and do not run any step twice.**

## Preconditions (all must be true)

1. All 14 release-gate conditions are met with evidence, and the independent audit report names the commit and binary hash.
2. Counsel's written approval; five signers attested; hardware wallets provisioned and Devnet-rehearsed.
3. `pnpm run build:final-config` reports no blockers; `token/mainnet-approval.json` is complete and names the commit in use.
4. Two independent builders have produced a byte-identical program binary from the audited commit with the production constants, **using the pinned container build** ([verified-build.md](verified-build.md)); a macOS or other local build is not canonical.
5. The one-session launch signer (a fresh hardware wallet) and a single-use mint keypair exist; neither is in the repository.

## Procedure

| Step | Action                                                                                          | Rehearsal record                                                            | Stop if                                                                                  |
| ---- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1    | `mint-guard.mjs` with two Mainnet providers prints the plan                                     | Tested with fixtures and a fake RPC (tests/mint-guard.test.ts)              | It refuses for any reason                                                                |
| 2    | `create-token <MINT_KEYPAIR> --decimals 9` with the launch signer                               | [mint rehearsal](../07-deployment/mint-rehearsal-2026-10-04.md)             | The cluster is not mainnet-beta; the output address is not the pre-generated one         |
| 3    | `create-account <MINT> --owner <MULTISIG_VAULT>`                                                | same                                                                        | The owner address differs from the approved vault                                        |
| 4    | `mint <MINT> 1000000000 <VAULT_TOKEN_ACCOUNT>`                                                  | same                                                                        | The amount or recipient differs                                                          |
| 5    | `authorize <MINT> mint --disable`                                                               | same                                                                        | Any error; do not proceed to verification until it succeeds                              |
| 6    | `verify-onchain.mjs --cluster mainnet-beta --mint <MINT>` from two providers                    | same                                                                        | Any FAIL; a second person repeats it on their own machine                                |
| 7    | Deploy the vesting binary built with the real mint and vault constants                          | [Devnet run 3](../07-deployment/devnet-run-3-and-long-window-2026-10-04.md) | The deployed bytes do not hash to the audited build (verifier `--expect-program-sha256`) |
| 8    | Remove the upgrade authority (`solana program set-upgrade-authority <PROGRAM> --final`)         | [finalisation rehearsal](../07-deployment/mint-rehearsal-2026-10-04.md)     | Founder's written acceptance of an unpatchable program (ADR-014) is not on file          |
| 9    | Verifier with `--program` and no `--allow-upgradeable` from two providers                       | same                                                                        | Authority is not empty                                                                   |
| 10   | The multisig creates the founder schedule (proposal, three approvals, execute)                  | [multisig run](../07-deployment/devnet-multisig-run-2026-10-04.md)          | Allocation, window or beneficiary differ from the approved schedule file                 |
| 11   | `Inspect` the schedule; compare with the approved file independently                            | harness                                                                     | Any difference                                                                           |
| 12   | Record the mint and program ids and evidence files in `token/launch-record.json`; commit        | n/a                                                                         | Evidence missing                                                                         |
| 13   | A second person re-runs steps 6 and 9; only then publish the address on the website verify page | n/a                                                                         | They disagree                                                                            |

The mint address is published on the website first, then on other channels, and the announcement says "not yet trading" until a pool exists ([post-mint playbook](../10-roadmap/post-mint-playbook.md)).

## Re-execution protection

- The mint keypair is single-use: a second `create-token` fails because the account exists.
- `mint-guard.mjs` refuses once `token/launch-record.json` names a mint or the mint account exists on chain.
- The Token program itself rejects a second mint after the authority is removed ("the total supply of this token is fixed").
- Evidence files are written with exclusive-create and are never edited.

## Failure handling

If anything unexpected happens after step 2: stop, do not retry blindly, record the state from the chain, and follow the [incident response](../12-incident-response/README.md) and the emergency procedure in [docs/security](../security/emergency-recovery-procedure.md). A mint that exists with a live authority is not a catastrophe if the signer is intact: revoke it immediately, then verify. A mint created with the wrong parameters cannot be changed; the replacement is a new mint and a new announcement.

## What is not in this repository, on purpose

Signing code, key files, a Mainnet RPC with credentials, wallet addresses of the allocation roles, any script that submits a transaction.
