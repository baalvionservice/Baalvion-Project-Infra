# Post-mint playbook: site, pool, discovery

Prepared 2026-10-04. **Draft. None of these steps may start before the release gate is fully met and counsel has approved the launch.** It turns the last three phases of the launch into checklists. Facts about platforms are from [discovery-eligibility.md](discovery-eligibility.md) and must be re-read on the day.

## Phase 1: publish the mint address (only after the mint exists)

1. Run `launch-tools/verify-onchain.mjs --cluster mainnet-beta ...` from two independent providers; save the `--json` output as gate evidence. Any FAIL stops everything.
2. Ask a second person to run it too, from their own machine.
3. Update the website following [website-launch-day.md](../launch/website-launch-day.md) (verify page first; every other pre-launch statement reviewed), rebuild, deploy. The address appears on the site **before** it appears anywhere else, so people can cross-check.
4. Announce from the official X and LinkedIn: the mint address, how to verify it, and the sentence "BAAL is not yet trading" until the pool exists.
5. Pin a scam warning: no airdrops, no pre-sale, no DMs, only the site's address counts.

## Phase 2: pool and trading (a separate event)

**Founder decisions needed first:**

| Decision             | Options                                                        | Note                                                                                                 |
| -------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Where the pool lives | Raydium, Orca, Meteora                                         | Pick one deep-liquidity venue; start with one                                                        |
| Pair                 | BAAL/SOL or BAAL/USDC                                          | SOL is simplest; USDC gives a stable price reference                                                 |
| Amount               | A portion of the 10% liquidity allocation plus the quote asset | Real money. Counsel confirms the plan first                                                          |
| Opening price        | Set by the ratio of the two amounts                            | It is your price decision, not a market fact; never publish it as market cap without trading history |
| LP tokens            | Held by the multisig, burned, or time-locked                   | Say publicly which, and verify it. Unlocked LP is the usual reason communities distrust a launch     |
| Who signs            | The treasury multisig on hardware wallets                      | Never an individual's hot wallet                                                                     |

**Steps:** rehearse the exact pool creation on Devnet first with test tokens; create the pool with human signing; verify the pool address and the LP holder; publish both on the site; only then say "trading is open".

## Phase 3: discovery (after real trades exist)

| Order | Platform                           | Trigger                                | Action                                                                                                                |
| ----- | ---------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1     | DEX Screener                       | Pool plus one trade                    | Automatic. Check the page shows the right mint and logo; consider their paid enhanced info only if you want it        |
| 2     | GeckoTerminal                      | Pool plus trades                       | Automatic indexing; "Update Token Info" is paid (US$199 at last check) and needs the information on the official site |
| 3     | CoinGecko                          | Actively trading on a tracked exchange | Listing request form; prepared answers in the submission pack                                                         |
| 4     | CoinMarketCap                      | Trading with material volume           | Request form; no paid "listing service" is sanctioned by them                                                         |
| 5     | CoinCodex, CoinPaprika, CryptoRank | Market pair on a supported exchange    | Their forms                                                                                                           |
| 6     | DEXTools                           | Pool exists                            | Research its current process first (not yet researched)                                                               |

Submit only true facts: mint, supply, decimals, website, logo (200x200 PNG), socials, an honest description. Circulating supply stays undetermined until the unscheduled allocations are settled; do not invent a number. Expect some platforms to wait weeks or refuse; do not pay anyone promising a guaranteed listing.

## What can be built now

Done: the read-only verifier, the site, the submission fields. Not done: a site mechanism to publish the mint address from a verified record (to be added with the mint), the BAAL-specific X account, and the pool Devnet rehearsal.
