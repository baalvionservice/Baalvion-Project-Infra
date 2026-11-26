# Emergency and recovery procedure

Updated 2026-10-04. **Draft. Chain state cannot be paused or corrected**: there is no freeze authority, the mint authority will be removed, and the vesting program has no admin or upgrade path. Response means containment, rotation and communication. See also [12 Incident response](../12-incident-response/README.md). The signer-rotation and time-lock behaviour was rehearsed on Devnet ([record](../07-deployment/devnet-multisig-admin-run-2026-10-04.md)); the other scenarios are written, not yet drilled.

## Severity

| Level | Meaning                            | Examples                                                                         |
| ----- | ---------------------------------- | -------------------------------------------------------------------------------- |
| 1     | Funds or control at immediate risk | A signer reports theft of a device; a transaction proposed that nobody asked for |
| 2     | Possible exposure, no loss yet     | A signer's recovery phrase may have been seen; a phishing success                |
| 3     | Operational                        | A signer is unavailable; a device is damaged                                     |

## Scenarios

**One signer's device is lost, stolen or suspect (levels 1 to 3).** The signer tells the other four immediately through the agreed channel. Treat the signer's key as compromised from that moment: no approval from it is accepted until the situation is explained. Propose, in one proposal, adding a replacement and removing the signer; three others approve; wait the time lock (a compromised signer cannot stop this by themselves); execute; verify the member list from the chain. If a malicious proposal exists, the other signers reject it and cancel it. Public notice after rotation.

**A recovery phrase may have been exposed.** Same as above, even with no sign of misuse. The device is retired; a new device and a new phrase are created.

**Two signers unavailable.** The remaining three can still act. Replace the unavailable signers through the normal rotation as soon as they are confirmed unavailable, before a third becomes unreachable.

**Quorum loss (fewer than three signers reachable).** The treasury cannot move. Existing vesting schedules are unaffected and keep paying their beneficiaries. Recovery relies on pre-agreed recovery arrangements for signer keys (counsel to design, for example sealed instructions with an escrow agent), never on a central key. **If three are lost permanently, treasury tokens are permanently locked.** This risk is accepted by the 3-of-5 design.

**Collusion by three signers.** Not preventable by procedure; independence criteria, a time lock and the public notice period give the community and the other signers a window to react. Existing vesting schedules cannot be touched.

**Launch-session error (wrong parameter, extra authority left set).** Stop. Record the state from two providers. If a mint authority remains and the signer is intact, remove it and verify. If the mint is wrong, it cannot be fixed: abandon the mint, publish a notice, and decide a new mint with counsel. Do not deploy the vesting program against a wrong mint.

**A defect found in the final vesting program.** No patch is possible. Stop creating schedules. Publish a notice. Tokens already in vaults follow the code. A migration would use a new program id and cannot move tokens out of old vaults; decide with the auditor and counsel.

**Website or social-account compromise.** Take the site down, restore from the reproducible build, rotate credentials, and publish a warning on every channel that the mint address on the verify page is the only one that counts.

**Impersonation and phishing.** Report to the platform, post a warning, point to the verify page; never respond to private messages offering BAAL.

## Contacts and roles (to be filled by humans)

Incident lead, signer contact list and out-of-band channel, counsel on call, auditor contact, communications owner, platform report links. Security reports address: not yet published (open item). Keep the contact list outside this repository.

## Drills

Before Mainnet: rehearse a device loss and a two-signer loss on Devnet with the real devices; run a tabletop of the launch-session error; test that every signer can reach the others by the out-of-band channel.
