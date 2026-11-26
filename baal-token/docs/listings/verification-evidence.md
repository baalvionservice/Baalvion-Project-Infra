# Verification evidence

What a platform may ask us to prove, and how each item is produced from this repository's tools. **None of this evidence exists for Mainnet yet; Devnet records exist only as rehearsals and must never be submitted as proof of a Mainnet fact.**

| Evidence                                                                         | Produced by                                                                                                                 | Where it is stored                                                       | Available now         |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------- |
| Mint address, 9 decimals, exact supply, no mint authority, no freeze authority   | `launch-tools/verify-onchain.mjs --cluster mainnet-beta ... --evidence-out` from two providers; repeated by a second person | `docs/07-deployment/evidence/` (a new file each time, never overwritten) | Devnet rehearsal only |
| Vesting program id, deployed bytes equal the audited build, no upgrade authority | Same tool with `--program` and `--expect-program-sha256`                                                                    | Same                                                                     | Devnet rehearsal only |
| Treasury multisig and vault address, threshold, members' count                   | Multisig account read on chain; published once the signers consent                                                          | Verify page                                                              | No                    |
| LP pool address, amounts, holder and lock                                        | [LP transparency policy](../liquidity/lp-transparency-policy.md) steps, checked by a second person                          | Verify page and launch record                                            | No                    |
| Founder schedule parameters                                                      | `Inspect` on the schedule; compared with the approved schedule file                                                         | Launch record                                                            | No                    |
| Independent audit                                                                | The auditor's published report                                                                                              | `docs/audit/` link                                                       | **No audit exists**   |
| Legal entity                                                                     | Company registry details (Baalvion Industries Private Limited, CIN U43121OD2025PTC048479)                                   | Website                                                                  | Yes                   |
| Contact                                                                          | `founder@baalvion.com` (a security mailbox is open)                                                                         | Website                                                                  | Partly                |
| Social accounts                                                                  | Company X and LinkedIn today; a BAAL-specific account is open                                                               | Website                                                                  | Partly                |

## Rules

- Evidence is generated, not written by hand, and each file records the tool's own hash, the providers used and the time.
- Never present an evidence file for a different cluster or a different mint.
- Do not quote "audited", "verified" or "locked" to a platform beyond what the evidence shows.
- Keep evidence files immutable; a re-check produces a new file.
