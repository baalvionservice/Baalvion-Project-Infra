# Verifier tool test on real Mainnet, 2026-10-04

**This is a test of the verification tool against existing, unrelated Mainnet accounts. It is NOT evidence about BAAL: no BAAL mint or program exists on Mainnet, and nothing here may be shown to a platform or a user as BAAL evidence.** It closes the gap that the verifier had only been run against Devnet and a local relay. Read-only: only `getGenesisHash` and `getAccountInfo` were sent. Nothing was signed or submitted.

## Providers

Two independent operators: `api.mainnet-beta.solana.com` (the Solana Foundation's public endpoint) and `solana-rpc.publicnode.com` (PublicNode). Other public endpoints tried (dRPC, Ankr, Helius, GetBlock) required paid plans or keys and were not used.

## Results

| Test                                                                                                            | Expected | Result                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The wrapped-SOL native mint (9 decimals, no mint authority, no freeze authority, supply field 0), two providers | Pass     | All checks passed, including provider agreement. [Evidence file](evidence/mainnet-verifier-tool-test-native-sol-mint.json)                                                                                                                                                                      |
| USDC (6 decimals, mint and freeze authorities set) against BAAL's expectations                                  | Fail     | 8 checks failed on both providers: decimals, supply, mint authority, freeze authority                                                                                                                                                                                                           |
| Wrong cluster flag (`devnet`) against Mainnet providers                                                         | Fail     | Failed on genesis hash for both providers                                                                                                                                                                                                                                                       |
| The same provider listed twice                                                                                  | Fail     | Failed: not two distinct providers                                                                                                                                                                                                                                                              |
| Squads v4 multisig program (finalised on Mainnet): upgrade authority and deployed-bytes hash, two providers     | Pass     | Passed. Cross-checked with `solana program show` (authority `none`); the SPL Token program also reports no upgrade authority. Both providers returned the identical program-data hash for a 1,470,416-byte program. [Evidence file](evidence/mainnet-verifier-tool-test-immutable-program.json) |

## What this settles

- The hard-coded Mainnet genesis hash matches the real chain.
- The tool reads real Mainnet mints and programs through two independent providers, detects non-sealed mints and set authorities, rejects a wrong cluster and a single provider, and handles a large program-data account.
- An immutable upgradeable-loader program reports `upgradeAuthority: none` with its program-data account present, which is exactly what a finalised BAAL vesting program will look like.

## What it does not settle

- It has not run against a BAAL mint or the BAAL program (they do not exist).
- Programs on the legacy (non-upgradeable) loaders have no program-data account, and how the tool treats them is **untested** (the two real programs tried, Squads v4 and the SPL Token program, both use the upgradeable loader and are finalised). BAAL's program will use the upgradeable loader and be finalised, so this does not affect it; do not read a result for a legacy-loader program without checking the loader by hand.
- Public endpoints can rate-limit or disagree momentarily for a mint whose supply is changing; for BAAL (fixed supply) disagreement means a problem.
