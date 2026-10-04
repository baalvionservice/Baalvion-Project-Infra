# Liquidity Devnet rehearsals (Orca, Meteora, Raydium), 2026-10-04

**Rehearsal only. Worthless test tokens, throwaway keys outside the repository, Devnet.** All three venues were rehearsed: Orca (first section), then Meteora and Raydium, the two with a documented permanent LP lock.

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

## Meteora DAMM v2 (permanent lock at creation)

| Item | Value                                                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SDK  | `@meteora-ag/cp-amm-sdk` 1.5.1; program `cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG`                                                                  |
| Pool | `5qah18vygYS9hFZCawaPpPdETh6Wb8EvoE43X7egwNDK`, the same test pair, 100,000 test BAAL and 100 test quote, 1% fee, created with `isLockLiquidity: true` |

| Check                                                                                                                         | Result                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Pool created                                                                                                                  | Passed                                                                                                                   |
| The initial position is **permanently locked** (permanent-locked liquidity recorded, unlocked liquidity zero)                 | Passed                                                                                                                   |
| The chain refuses to remove liquidity: a remove-liquidity instruction built directly from the program interface was simulated | **Passed: the Meteora program returned `InsufficientLiquidity` (error 6023)**. This is enforced on chain, not by the SDK |
| A swap of 5 test quote delivered test BAAL                                                                                    | Passed (4,714 test BAAL)                                                                                                 |
| Trading fees remain claimable from the locked position                                                                        | Passed (fees received in test BAAL)                                                                                      |

A first version of the withdrawal check passed for the wrong reason (my script threw before anything reached the chain); it was replaced by the on-chain simulation above.

## Raydium CPMM (Burn & Earn lock)

| Item | Value                                                                                                                                                                                         |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SDK  | `@raydium-io/raydium-sdk-v2` 0.2.73-alpha; CPMM program `DRaycpLY18LhpbydsBWbVJtxpNv9oXPgjRSfpF2bWpYb`, lock program `DRay25Usp3YJAi7beckgpGUC7mGJ2cR1AVPxhYfwVCUX` (both deployed on Devnet) |
| Pool | `GQi8LYhi7LCLAqpoVn97qfQsrBWg1eeurBrPJtEmtG8J`, 100,000 test BAAL and 100 test quote, fee tier index 0 (0.25%)                                                                                |

| Check                                                 | Result                                                             |
| ----------------------------------------------------- | ------------------------------------------------------------------ |
| CPMM pool created                                     | Passed                                                             |
| The creator received LP tokens                        | Passed (99,999,999,900)                                            |
| Lock all LP with Burn & Earn                          | Passed: the wallet's LP balance went to zero                       |
| The locked LP is held by the lock program's authority | Passed: read from the chain, the authority holds 99,999,999,900 LP |
| A Fee Key NFT was minted to the wallet                | Passed (`64FAxQp7PmKFHoSpjRCqGD8pTHqwYaoMUA9rZqzptAmy`)            |

## Lessons recorded (all three venues)

- **Devnet confirmations often time out although the transaction landed.** Always re-read chain state after each step; never trust the confirmation call.
- **The public Devnet RPC rate-limits (HTTP 429).** Production needs a dedicated RPC with credentials kept out of the repository.
- **Mint order decides which way a price is quoted**, and each SDK orders mints differently; make the order an explicit two-person check.
- **Lock behaviour differs.** Meteora locks at creation (or later with a separate instruction) and the chain refuses withdrawal; Raydium moves the LP into a program-owned lock and gives back a transferable Fee Key NFT that controls the fees; **Orca has no lock** and was only rehearsed with a wallet-held position.
- **A permanent lock is irreversible**: pick the amounts and the opening price before locking.

## Not shown

A Mainnet pool, hardware-wallet or multisig signing of any pool or lock transaction, a pool created from the treasury multisig, fee harvest through the Raydium Fee Key (exercised on Orca and Meteora only), a lock applied to a position after creation on Orca, and any real liquidity, price or volume.
