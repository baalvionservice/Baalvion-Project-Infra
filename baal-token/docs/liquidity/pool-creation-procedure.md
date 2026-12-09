# Pool creation procedure (draft)

**Draft. No Mainnet pool may be created without the founder's explicit approval, counsel's written approval of the launch model, a verified mint, and a completed Devnet rehearsal of the exact amounts.** This file is a procedure to review, not an instruction to run. All three venue paths were rehearsed on Devnet with test tokens ([record](devnet-rehearsal.md)); none has been run from a multisig or a hardware wallet, and the exact amounts must be rehearsed again before use.

## Preconditions

1. The mint exists and `verify-onchain.mjs` passed from two providers, repeated by a second person ([post-mint playbook](../10-roadmap/post-mint-playbook.md), phase 1).
2. The vesting program is deployed and verified; the website verify page shows the mint.
3. Decisions recorded: venue, pair, B and Q, fee tier, lock policy ([sizing](liquidity-sizing-framework.md), [lock](lp-lock-policy.md)).
4. Counsel's written approval of the liquidity model ([questions](../legal/liquidity-and-launch-questions.md)).
5. The quote asset (SOL or USDC) is in the treasury multisig vault; the BAAL for the pool is in the same vault.
6. Devnet rehearsal of the same steps with test tokens passed, and the signers rehearsed the approval of a pool transaction.

## Steps (human-signed from the multisig; each is a class A transaction)

1. **Prepare the transaction list from the approved decision record**, not from memory: pool creation, deposit, lock. Two signers independently reconstruct the amounts and mint order. Mint order matters: price is quote per token A in the venue's order; getting the order wrong sets a wrong price. Compute the opening price both ways and check.
2. **Create the pool** with the opening price from the record. Verify on chain: pool address, mints, fee tier, initial price.
3. **Deposit liquidity** (full range for simplicity). Verify the position and the amounts held.
4. **Apply the lock** as the policy states. Verify the lock on chain.
5. **Second-person verification** of items 1 to 6 of the [transparency policy](lp-transparency-policy.md); record the transaction ids.
6. **Publish** all items together on the verify page first, then on channels. Only then say "liquidity has been created". Say "trading is open" only after a first swap by someone other than the project has succeeded, and describe what that means (no price promise).
7. **Monitor** the pool; do not trade it from project wallets.

## Venue specifics

- **Orca (rehearsed on Devnet):** Splash Pool via the SDK or orca.so/create-pool: initialise the pool, then deposit; two transactions. Position is an NFT; hold it in the multisig. Orca has no documented lock.
- **Raydium (rehearsed on Devnet):** create a CPMM pool, then lock the LP with Burn & Earn if a permanent lock is chosen; keep the Fee Key NFT in the multisig.
- **Meteora (rehearsed on Devnet):** create a DAMM v2 pool and choose the permanent lock option at creation (irreversible), or a DLMM launch pool with a lock duration.

## Stop conditions

The opening price does not match the record; a mint address does not equal the verified mint; a signer cannot explain a field; any verification fails; the quote asset or BAAL amount differs from the record.

## After the pool exists

DEX Screener and Birdeye pick the pool up automatically after the first trade (search-sourced); GeckoTerminal indexes it; token-info updates and tracker submissions follow the [listing package](../listings/submission-checklist.md).
