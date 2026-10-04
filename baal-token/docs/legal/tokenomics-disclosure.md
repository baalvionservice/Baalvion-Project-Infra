# Tokenomics disclosure

For counsel. **Not legal advice.** The figures come from `token/allocation.json` and `token/final-token-config.json` and are checked by tests. A public disclosure must state at least the following, in plain words.

## Facts

| Item                                  | Value                                                                                                                                                                                          |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Supply                                | 1,000,000,000 BAAL, fixed; mint authority to be removed; no freeze authority; 9 decimals; classic SPL Token on Solana                                                                          |
| Founder / team                        | 15% (150,000,000). 0% at launch, a 12-month cliff, then released at a constant per-second rate to month 48, remainder at the end. Enforced by a custom vesting program that is **not audited** |
| Treasury                              | 20% (200,000,000). **Release schedule not defined**                                                                                                                                            |
| Community / ecosystem                 | 30% (300,000,000). **Release schedule not defined**                                                                                                                                            |
| Future development / contributors     | 12% (120,000,000). **Release schedule not defined**                                                                                                                                            |
| Liquidity                             | 10% (100,000,000). **Release schedule not defined**                                                                                                                                            |
| Marketing / partnerships              | 8% (80,000,000). **Release schedule not defined**                                                                                                                                              |
| Operations / security / legal reserve | 5% (50,000,000). **Release schedule not defined**                                                                                                                                              |
| Circulating supply                    | **Undetermined** until the six undefined schedules are set. No figure may be published                                                                                                         |
| Public sale                           | None                                                                                                                                                                                           |

## Concentration (must be disclosed honestly)

Every allocation except community and ecosystem (30%) is controlled by the founder, the treasury multisig or the project: **70% of supply**. If treasury, development, marketing and operations tokens are unlocked at launch, project-controlled tokens could be sold into the market. Six allocations have no lock at all today, and only the founder allocation is restricted by a program. The treasury multisig (3-of-5) can move the treasury allocation without any on-chain lock.

## What the numbers are today (modelled, not decided)

From the [schedule options](../03-tokenomics/schedule-options.md) (generated from `token/allocation.json`; the six schedules there remain TBD):

- **85% of supply has no on-chain lock at launch.** Only the 15% founder allocation is restricted.
- **45% of supply is both unlocked and held by the project at launch** (treasury 20%, development 12%, marketing 8%, operations 5%); the founder's 15% is locked and community and ecosystem tokens are held by the project until distributed.
- Under the "mirror the founder" option the project's unlocked share is 0% at launch and 19.98% at month 24; under the "staggered" option 0% at launch and 18.75% at month 24. These are illustrations for the founder and counsel to choose among; none is approved.

## What cannot be said

- A circulating supply, market capitalisation or fully diluted valuation as a market fact. A number derived from a chosen opening price is the founder's choice, not market value.
- "Locked" or "vested" about any allocation other than the founder allocation, and only once the program is deployed and verified.
- "Fair launch", "community-owned", "decentralised" or "audited" without evidence and counsel's view.

## Questions for counsel

1. Is the disclosure adequate if six of seven allocations have no schedule at launch? Should launch wait until every allocation has a schedule?
2. Does 70% project control, with a 3-of-5 treasury, create obligations (custody, fiduciary, tax, disclosure)?
3. Who is the legal holder of the allocations (the company, a foundation, individuals), and what are the tax and related-party consequences of the 15% founder allocation?
4. What disclosure is required before liquidity is funded from the liquidity allocation, and who bears any gains or losses?
5. Must founder and insider holdings and transactions be disclosed on a continuing basis?

The owner of the vesting rules for the six undefined allocations is the founder; nothing in this repository invents them.
