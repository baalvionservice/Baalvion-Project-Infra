# Liquidity sizing framework

**A framework, not a decision.** The pair and the amount are left to the founder with counsel. Figures below are arithmetic on assumed inputs, labelled ILLUSTRATIVE; they are not recommendations, forecasts or market values.

## Inputs the founder must choose

| Input | Meaning                          | Constraint                                                                 |
| ----- | -------------------------------- | -------------------------------------------------------------------------- |
| B     | BAAL put into the pool           | At most the 100,000,000 BAAL liquidity allocation, drawn from the multisig |
| Q     | Quote asset put in (SOL or USDC) | Real money of the project                                                  |
| Pair  | BAAL/SOL or BAAL/USDC            | See below                                                                  |
| Lock  | Permanent, timed or none         | [lp-lock-policy.md](lp-lock-policy.md)                                     |

## Arithmetic (exact)

- **Opening price** P = Q / B (quote per BAAL). It is set by the project's deposit ratio, not by the market, and must never be presented as a market price.
- **Arithmetic implied value** of the whole supply at that price = P x 1,000,000,000. This is a number, not a valuation: most of the supply is not circulating and the price has no trading history. Do not publish it as market capitalisation.
- **Depth.** In a full-range constant-product pool, buying with a quote amount T moves the average execution price by about T / Q relative to the opening price, so slippage for a trade is T / Q. A larger Q makes the pool harder to move and costs more.

ILLUSTRATIVE slippage for an average-price buy (T / Q), quote side Q in USD:

| Q (quote side) | Buy 100 | Buy 1,000 | Buy 10,000            |
| -------------- | ------- | --------- | --------------------- |
| 10,000         | 1.00%   | 10.00%    | 100% (pool exhausted) |
| 50,000         | 0.20%   | 2.00%     | 20.00%                |
| 100,000        | 0.10%   | 1.00%     | 10.00%                |
| 250,000        | 0.04%   | 0.40%     | 4.00%                 |
| 500,000        | 0.02%   | 0.20%     | 2.00%                 |

Add the pool fee on top (about 1% was observed on a Devnet Splash pool; a tier must be chosen and verified on the venue).

## BAAL/SOL versus BAAL/USDC

| Consideration               | BAAL/SOL                                                                           | BAAL/USDC                                                                                                                                                   |
| --------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Price reference             | Moves with SOL; the dollar price of BAAL changes even with no BAAL trading         | A stable dollar reference                                                                                                                                   |
| Holder convenience          | Nearly everyone on Solana holds SOL                                                | Needs USDC; slightly more friction                                                                                                                          |
| Project exposure            | The quote side is volatile; the project's SOL contribution changes in dollar value | Predictable dollar contribution                                                                                                                             |
| Counterparty or issuer risk | None beyond the network                                                            | USDC is issued by a company and its mint has a freeze authority held by that issuer (confirm on chain before relying on it); a freeze could affect the pool |
| Aggregators and trackers    | Both are widely indexed                                                            | Both are widely indexed                                                                                                                                     |
| Starting point              | The common default                                                                 | A reasonable choice if the founder wants a stable reference                                                                                                 |

A project may also run both pools eventually; start with one.

## Process to decide (founder with counsel)

1. Decide how much of the quote asset the project is prepared to commit and lose. Treat it as a cost, not an investment.
2. Choose B and Q to give a depth the founder is comfortable defending (use the table), and an opening price the founder is willing to explain truthfully.
3. Choose the pair and the lock policy; confirm the legal model ([questions](../legal/liquidity-and-launch-questions.md)).
4. Rehearse the exact amounts on Devnet with test tokens ([rehearsal](devnet-rehearsal.md)).
5. Publish the plan (amounts, pair, lock, holder) before or at creation ([transparency policy](lp-transparency-policy.md)).

**Rule:** the sizing is never set automatically, never copied from another project's numbers, and never presented as a promise of price support.
