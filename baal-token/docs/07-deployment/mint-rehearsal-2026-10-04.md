# Mint procedure rehearsal (Devnet, real CLI), 2026-10-04

**Rehearsal only. Test tokens have no value. All keys were disposable, held outside the repository and are not reused anywhere.** It exercises the exact command sequence that [launch-tools/mint-guard.mjs](../../launch-tools/README.md) prints, with `spl-token-cli 5.6.1` and `solana-cli 4.3.0`, a keypair file standing in for the hardware wallet.

## Sequence run

| Step | Command (abridged)                                           | Observed                                                                                                                                                          |
| ---- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `spl-token create-token <MINT_KEYPAIR> --decimals 9`         | Mint `GYix2g33TGUTPNTXsqLZ2eNXWHtNrpJGh7quhFGWQXSk`, classic Token program, 9 decimals, mint authority set to the signer, freeze authority **not set** by default |
| 2    | `spl-token create-account <MINT> --owner <VAULT>`            | Token account created for the Squads vault `Duq11Yvqc2FqS1CeMZnqxnjCxDgU8pasos1e5yov7BS7` (an off-curve owner works)                                              |
| 3    | `spl-token mint <MINT> 1000000000 <VAULT_TOKEN_ACCOUNT>`     | Supply `1000000000000000000` base units                                                                                                                           |
| 4    | `spl-token authorize <MINT> mint --disable`                  | Mint authority removed                                                                                                                                            |
| 5    | `verify-onchain.mjs` with two providers and `--evidence-out` | 16 of 16 checks passed; evidence in [evidence/devnet-mint-rehearsal-verification.json](evidence/devnet-mint-rehearsal-verification.json)                          |

## Failure scenarios (all behaved as required)

| Scenario                                        | Result                                                                   |
| ----------------------------------------------- | ------------------------------------------------------------------------ |
| Mint again after revoke                         | Rejected by the Token program: "the total supply of this token is fixed" |
| Disable a freeze authority that was never set   | Rejected: "This token mint cannot freeze accounts" (proves none exists)  |
| Verifier on a mint whose authority is still set | FAIL on `mint authority removed` and on supply, on both providers        |
| Verifier with the wrong cluster flag            | FAIL on genesis hash                                                     |
| One provider tampers with the freeze authority  | FAIL on `freeze authority removed` and on `agree on the mint`            |
| Evidence file already exists                    | Refused (`EEXIST`): evidence is never overwritten                        |
| A second provider that is a faithful relay      | Passes, and is listed as a distinct provider                             |

## Lessons recorded

- Global options (`--url`, `--fee-payer`) go **before** the subcommand; `--mint-authority` and `--authority` go after it. A wrong order fails harmlessly with a usage error.
- The default `create-token` already omits the freeze authority and uses the classic program; do not pass `--enable-freeze` or `--program-2022`.
- A pre-generated mint keypair makes the creation step single-use: running it twice fails because the account exists.

## Not shown

Hardware-wallet signing (a Ledger or Trezor), a real second RPC provider (the second provider here was a local relay to the same Devnet node, since no free second Devnet provider was found), the Mainnet cluster, and a second operator.

## Program finalisation rehearsal (upgrade authority removal)

Run on the run-3 rehearsal program `HJ9JRuoWJGPjrVafGAkeuCLpCszTGFpM1NXLhDB61tBz` (deployed bytes SHA-256 `40f585417cf793ce9294a489ef4c1acda8757f07c50b96d34e46c7e1c13a019f`, equal to the clean-tree build).

| Step                                                     | Result                                                                                                                                                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Verifier before removal, expecting no authority          | FAIL on `program has no upgrade authority` (authority was the disposable deploy key) on both providers; the bytes-hash check passed                                                                  |
| `solana program set-upgrade-authority <PROGRAM> --final` | `Authority: none`                                                                                                                                                                                    |
| `solana program show`                                    | `Authority: none`, data length 58,592 bytes                                                                                                                                                          |
| Verifier after removal (no `--allow-upgradeable`)        | All checks passed on both providers, including the bytes hash and provider agreement; evidence in [evidence/devnet-program-final-verification.json](evidence/devnet-program-final-verification.json) |
| Redeploy attempt                                         | Refused: "no longer upgradeable"                                                                                                                                                                     |

This is the only step in the sequence that cannot be repeated or reversed. In production it must run only after the audit, the reproduced build and the founder's written decision to accept an unpatchable program (ADR-014).
