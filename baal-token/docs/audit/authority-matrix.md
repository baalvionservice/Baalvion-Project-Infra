# Authority matrix

Updated 2026-10-04. **No Mainnet authority exists yet.** This is the intended end state and the order in which authorities are created and removed. "Verified by" says how anyone can check the claim from the chain; a claim that cannot be read from the chain must not be made publicly.

## End state (after the launch sequence)

| Authority                                              | Holder at the end                                                              | Powers                                                     | Must NOT be able to                                                         | Verified by                                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| BAAL mint authority                                    | **None** (removed)                                                             | None                                                       | Mint any more BAAL                                                          | Mint account: mint authority empty (`verify-onchain.mjs`)            |
| BAAL freeze authority                                  | **None** (never set)                                                           | None                                                       | Freeze or thaw any holder                                                   | Mint account: freeze authority empty                                 |
| Vesting program upgrade authority                      | **None** (removed at deployment)                                               | None                                                       | Replace the program code                                                    | Program-data account: authority field empty, read from two providers |
| Vesting schedule creation                              | Treasury multisig vault (compiled into the binary)                             | Create new schedules funded from its own tokens            | Change, cancel, redirect or withdraw from any existing schedule; be rotated | Binary constants (hash-checked); creation transactions               |
| Founder schedule claim                                 | The founder beneficiary address (set at creation, permanent)                   | Claim exactly the vested amount to a token account it owns | Claim early, claim more, change the beneficiary                             | Schedule account fields                                              |
| Treasury multisig (3-of-5)                             | Five signers, at least three independent                                       | Move treasury tokens; sign schedule creation               | Act with fewer than three signatures                                        | Multisig account: threshold, members                                 |
| Multisig configuration (members, threshold, time lock) | The multisig itself, through its own threshold, with a time lock (recommended) | Change its own signer set                                  | Be changed by one person or without a delay (recommended)                   | Multisig account: config authority empty, time lock set              |
| Metadata update authority                              | **Open decision** (ADR-011/012)                                                | Change the token's name, symbol, image link                | Affect balances or supply                                                   | Metadata account                                                     |

## Order of creation and removal during launch

1. A one-session **launch signer** (a fresh hardware wallet) is mint authority and fee payer. This is the only moment a single key can mint.
2. Mint exactly 1,000,000,000 BAAL into the multisig vault's token account.
3. **Remove the mint authority in the same session**; verify. The launch signer then holds nothing and is retired.
4. Deploy the vesting program with the production constants; **remove the upgrade authority**; verify the program-data field.
5. The multisig creates the founder schedule.
6. The metadata authority decision is applied and recorded.

## Residual single points of trust

- **The launch session (steps 1 to 3):** one hardware key can mint during that window. Mitigations: fresh key used for nothing else, witnessed session, scripted order from `mint-guard.mjs`, verification by a second person before announcing.
- **The multisig signer set:** three colluding or compromised signers can move the treasury. They cannot touch an existing vesting schedule.
- **The beneficiary key:** loss or compromise is permanent for the founder schedule (no recovery by design).
- **Metadata:** if the update authority is kept it must be on the multisig; otherwise remove it at launch.

## What is explicitly absent by construction

Arbitrary minting, freezing, seizure, transfer taxes or hooks, permanent delegates, price oracles, admin balance changes, emergency withdrawal, any instruction beyond the three documented.
