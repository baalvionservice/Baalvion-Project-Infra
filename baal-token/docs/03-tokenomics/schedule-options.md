# Vesting schedule options (not decisions)

**Generated from `token/schedule-options.json` and `token/allocation.json` by `pnpm run build:options`. Do not edit by hand.** Status: OPTIONS-NOT-APPROVED. These sets illustrate what each choice would mean for how much of the supply the project could sell. They are inputs for the founder and counsel, who decide; `token/allocation.json` still marks six schedules TBD, and nothing here changes that.

"Unlocked" means released from any lock, not circulating or sold. Percentages are shares of the 1,000,000,000 supply. Months are an approximation of the program's calendar-month schedule. "Held by the project" is the founder, treasury, development, marketing and operations allocations; community and ecosystem tokens are held by the project until distributed but are modelled separately, and liquidity is modelled as available at launch because it seeds the pool.

### Today's specification: only the founder allocation is locked

The six TBD allocations have no on-chain lock, so the treasury multisig could move all of them at launch. Modelled as unlocked at month 0 (worst case).

| Month after TGE | Unlocked, whole supply | Unlocked and held by the project | Founder |
| --- | --- | --- | --- |
| 0 | 85.00% | 45.00% | 0.00% |
| 6 | 85.00% | 45.00% | 0.00% |
| 12 | 85.00% | 45.00% | 0.00% |
| 18 | 87.50% | 47.50% | 2.50% |
| 24 | 90.00% | 50.00% | 5.00% |
| 36 | 95.00% | 55.00% | 10.00% |
| 48 | 100.00% | 60.00% | 15.00% |

### Project allocations mirror the founder; community released gradually

Treasury, development, marketing and operations: 12-month cliff then linear to month 48 (like the founder). Community and ecosystem: no cliff, linear over 48 months. Liquidity: available at launch (it seeds the pool).

| Month after TGE | Unlocked, whole supply | Unlocked and held by the project | Founder |
| --- | --- | --- | --- |
| 0 | 10.00% | 0.00% | 0.00% |
| 6 | 13.75% | 0.00% | 0.00% |
| 12 | 17.50% | 0.00% | 0.00% |
| 18 | 31.24% | 9.99% | 2.50% |
| 24 | 44.98% | 19.98% | 5.00% |
| 36 | 72.49% | 39.99% | 10.00% |
| 48 | 100.00% | 60.00% | 15.00% |

### Staggered: shorter locks for operating allocations, long lock for treasury

Operations and marketing: 6-month cliff, linear over 24 months. Development: 12-month cliff, linear over 36 months. Treasury: 24-month cliff, linear over 36 months. Community: 6-month cliff, linear over 42 months. Liquidity at launch.

| Month after TGE | Unlocked, whole supply | Unlocked and held by the project | Founder |
| --- | --- | --- | --- |
| 0 | 10.00% | 0.00% | 0.00% |
| 6 | 10.00% | 0.00% | 0.00% |
| 12 | 17.53% | 3.25% | 0.00% |
| 18 | 29.57% | 11.00% | 2.50% |
| 24 | 41.60% | 18.75% | 5.00% |
| 36 | 69.08% | 37.66% | 10.00% |
| 48 | 93.33% | 53.33% | 15.00% |

## What the program can and cannot do

The vesting program locks one allocation for one beneficiary: a start (the cliff end) and an end, constant per-second release, nothing before the start. It can express every option above, with one schedule per allocation and a recipient address for each. It cannot express lump-sum unlocks, step releases, or releases conditional on events; those would need different code and a new audit. Locking an allocation with the program also fixes its recipient permanently.

## Reading the numbers

- **Today's specification** leaves 85% of the supply with no on-chain lock: only the 15% founder allocation is restricted.
- Locking the project allocations shrinks what the project could sell in the first year to the liquidity allocation, and makes the claim "the project cannot sell more than X before month Y" provable from the chain.
- No option removes the concentration: the project still controls most of the supply for years. The choice is how visible, gradual and enforceable the release is.
