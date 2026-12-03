# LP lock policy (draft)

**Draft for the founder and counsel; no policy is adopted.** The aim is that nobody, including the project, can remove the pool's liquidity quietly, and that anyone can verify this from the chain.

## Principles

1. **A lock must be checkable on chain.** A claim of "locked" or "burned" is made only after the lock exists and a second person has verified it from the chain, with the venue's mechanism named.
2. **A lock proves liquidity cannot be pulled, not that the price is stable or the token is safe.** The wording says exactly that.
3. **The holder of any unlocked LP position is the treasury multisig**, never an individual's wallet, and the fact is published.
4. **No lock is renewed or released casually.** Any release follows the [transaction approval policy](../security/transaction-approval-policy.md), class A, with public notice before and after.

## Options by venue (see the [comparison](dex-comparison.md))

| Option                  | How                                                                                                                      | Reversible            | Evidence                                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permanent lock, Raydium | Burn & Earn: LP token or full-range position moved into a program-owned escrow; fees claimable by the Fee Key NFT holder | No                    | The escrow account and Fee Key (official docs) **Rehearsed on Devnet:** the lock authority held the full LP afterwards.                                 |
| Permanent lock, Meteora | DAMM v2 "Permanently lock my liquidity" at pool creation                                                                 | No                    | Pool lock state on chain (official docs) **Rehearsed on Devnet:** the program refused a withdrawal (`InsufficientLiquidity`) and fees stayed claimable. |
| Timed lock, Meteora     | DLMM launch pool lock release duration (none, 1 week, 1 month, 3, 6 months, 1 year, custom) or DAMM v2 vesting lock      | Releases at the end   | Lock parameters on chain (official docs)                                                                                                                |
| Multisig custody, Orca  | The position NFT is held by the treasury multisig; no native lock is documented                                          | Yes, by three signers | Position NFT holder is the multisig (disclose the policy)                                                                                               |

## Recommended default (to be confirmed by the founder with counsel)

If the venue offers a permanent lock, **lock the project's initial liquidity permanently** and keep the fee rights with the multisig. A permanent lock is irreversible: choose the amounts and the price carefully, and rehearse first. If the venue has no lock, hold the position in the multisig and publish a written commitment, with the limits of that commitment stated.

## Fee rights

Locked positions keep earning fees. Decide who may claim them (the multisig), how they are used (disclosed), and how they are taxed (counsel). Losing a Fee Key NFT loses access to fees permanently; keep it in the multisig.

## Not allowed

Providing liquidity from an individual's personal wallet; changing venue or pulling liquidity without notice; claiming "locked" for a timed lock without stating the expiry; counting unlocked third-party liquidity as the project's.
