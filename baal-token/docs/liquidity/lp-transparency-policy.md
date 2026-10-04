# LP transparency policy (draft)

**Draft for the founder and counsel.** The liquidity arrangement must be publicly verifiable by anyone with a block explorer. This policy lists exactly what is published, when, and how it is checked.

## What is published at pool creation (all of it, together)

1. Venue, pool type, pool address, the two mint addresses and their order.
2. Amounts deposited at creation (BAAL and the quote asset) and the opening price **described as set by the project's deposit, not a market price**.
3. Fee tier.
4. Who holds the LP position or Fee Key, as an address (the multisig vault), and the lock status: permanent, timed with an expiry date, or none (with the reason).
5. The transaction ids of creation and of any lock.
6. How to verify each item from an explorer, in plain steps.

All of it goes on the website verify page first, then on other channels, using the same words.

## Verification

- A second person checks every item from the chain before publication.
- The verifier is extended, before launch, to read the pool and the LP holder (not yet built; the current verifier covers the mint and the program only). Until then the second person checks the pool and the lock manually from the explorer and records the result.

## Changes after launch

- Adding liquidity: published with the amount and the transaction id.
- Removing liquidity, releasing a timed lock, moving the position, changing venue: **announced in advance** (at least the time lock period of the multisig), approved as class A, and published afterwards with transaction ids.
- Fee claims: published periodically (for example monthly) with amounts and destination.

## What the project never does

Hide the holder of the LP; use a personal wallet; describe a timed lock as permanent; remove liquidity without notice; wash-trade, self-trade to create volume, or pay for fake volume; present the opening price as a valuation.

## Monitoring

Watch the pool, the LP holder and the lock for unexpected change; alert the signers on any movement. Publish a short incident note if anything unplanned happens ([emergency procedure](../security/emergency-recovery-procedure.md)).
