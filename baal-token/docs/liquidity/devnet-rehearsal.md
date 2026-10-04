# Liquidity Devnet rehearsal (Orca), 2026-10-04

**Rehearsal only. Worthless test tokens, throwaway keys outside the repository, Devnet.** Only Orca was rehearsed. Raydium and Meteora were researched from documentation but not exercised.

## Setup

| Item          | Value                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------------- |
| Venue and SDK | Orca Whirlpools, Devnet deployment, `@orca-so/whirlpools` 8.0.1                                                   |
| Base asset    | Rehearsal BAAL mint `3xndsdWABY3aUChCXgEsjB8sjwvLJuNWvaMAKqNR2xMW` (9 decimals, the run-3 rehearsal mint, sealed) |
| Quote asset   | A test token with 6 decimals standing in for USDC, `68Wy3B1kehE43DY3GonywYki6wfyBrZJxjkcY3WmDuFv`                 |
| Pool          | Splash Pool `HGf5K6sKW4x9hukVmezY5Wc8QPoDnmGXZLpd27qM2TSz`; BAAL was token A in Orca's address ordering           |
| Opening price | 0.001 test-quote per test BAAL                                                                                    |
| Liquidity     | Full range, 1,000,000 test BAAL and 1,000 test quote                                                              |

## Results

| Check                                                                 | Result                                                                                      |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Pool created and initialised                                          | Passed (initialisation cost 0.0097 SOL)                                                     |
| Owner holds a position NFT for the pool                               | Passed (one position)                                                                       |
| A swap of 10 test quote returned test BAAL close to the opening price | Passed: 9,802 test BAAL, about 2% under 10,000 (fee plus price impact on a pool this small) |
| Fees from the swap can be harvested by the position owner             | Passed: 96,999 base units of the quote asset (about 0.97% of the swap input)                |

## Lessons recorded

- **Transaction confirmation on Devnet often times out although the transaction landed.** The procedure must re-read the chain state after every step, never trust the confirmation call. The rehearsal script was rewritten to do so.
- **The public Devnet RPC rate-limits (HTTP 429)** under the SDK's call volume. Production must use a dedicated RPC with credentials kept out of the repository.
- **Mint order decides which way the price is quoted.** The script computed the order with the SDK and checked it; the procedure makes this an explicit two-person check.
- **No lock exists on Orca**; the position NFT sits in a wallet. The lock policy treats this explicitly.

## Not shown

A Mainnet pool, a lock (Raydium Burn & Earn or Meteora permanent lock), hardware-wallet or multisig signing of the pool transactions, a pool created from the treasury multisig, the Raydium and Meteora procedures, and any real liquidity, price or volume.
