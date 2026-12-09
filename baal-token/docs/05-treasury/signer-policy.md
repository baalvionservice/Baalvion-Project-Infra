# Treasury signer policy (design only)

Machine-readable: [token/treasury-policy.json](../../token/treasury-policy.json). **No identities, addresses or keys exist.**

## Does 3-of-5 give independence? Only if three signers are independent.

With threshold 3 of 5:

| Independent signers | Can the non-independent signers approve alone? | Result                                                            |
| ------------------- | ---------------------------------------------- | ----------------------------------------------------------------- |
| 1                   | yes (4 >= 3)                                   | The independent signer has no veto. Independence is cosmetic.     |
| 2                   | yes (3 >= 3)                                   | Same.                                                             |
| 3                   | no (2 < 3)                                     | Every valid transaction needs at least one independent signature. |

So the founder's rule (at least 3 independent) is the minimum that makes the claim true, and the validator now enforces it (`independenceIntent: genuine-independent-approval` requires `minIndependentSigners >= 3` and that the others cannot reach the threshold).

**What it still does not give:** 3-of-5 with 3 independents means the three independents can move treasury funds **without** the team. The team can neither act alone nor block them. If a guarantee of two independent approvals per transaction is wanted, that needs a different threshold (for example 4-of-5 with 3 independent signers requires two independents on every transaction but tolerates only one unavailable signer). That is a founder decision, not made here.

Slot counts are not independence. The data shows slots; whether real people are independent depends on the criteria below and ongoing attestation.

## Operational implications of 3 independents

- Three outside people must be found, vetted, compensated and kept independent; this is a launch dependency for any treasury movement.
- Treasury operations depend on outsiders' availability and willingness; a team cannot override a refusal.
- Outsiders carry key-custody risk and possibly liability (counsel).
- Quorum loss is more likely if outsiders become unavailable together; the recovery plan must cover it.

## Selection criteria (independence)

No financial tie; no personal tie; free to refuse without penalty (in writing); independent of each other; annual re-attestation, ending immediately on a change of circumstances.

## Procedures (requirements, not yet runbooks)

- **Selection:** vetted by someone other than the founders, with counsel; record kept.
- **Geographic/device separation:** own hardware wallet bought through a separate channel, stored in a separate location, no shared building, network or backup.
- **Replacement:** itself needs the threshold, announced publicly, same vetting.
- **Compromised signer:** immediate report, freeze new proposals, rotate out before an attacker could collect the threshold, publish an incident record.
- **Lost hardware:** treated as a suspected compromise until the key is rotated out; the seed backup restores to a replacement device only.
- **Transaction review:** every proposal states purpose, destination, amount and public record; each signer decodes it independently on their own device.

The multisig mechanism is still not chosen; whether it can make specific signers mandatory, or add timelocks, is **VERIFY**.
