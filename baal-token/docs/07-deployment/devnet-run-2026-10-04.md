# Devnet run 1, 2026-10-04

**Rehearsal only. Not an audit, not production, and test tokens have no value.** Disposable keys held only on the author's machine; none are in the repository. Part of the plan in [vesting-program-devnet-rehearsal.md](vesting-program-devnet-rehearsal.md); the plan requires two full runs, so this is run 1 of 2.

| Item                       | Value                                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Cluster                    | Devnet                                                                                                                          |
| Program id                 | `CM3yKXPabBPmJgshPBrS1ms9A53WddfvTbeFBL91p4g8`                                                                                  |
| Deploy transaction         | Look up by program id in a Devnet explorer (the 88-character signature is omitted: it matches the secret scanner's key pattern) |
| Rehearsal mint (test BAAL) | `2UTZTUPMnzqcoZmqkkHmYX3bUVGFqYkyTh2MJfprvjQU`                                                                                  |
| Creation authority         | `DKB4JJTiNbfBGcjFetBDHsjmhA3oLGWxMyrQgmorzCDm` (disposable)                                                                     |
| Upgrade authority          | the same disposable key (rehearsal only; production must have none, ADR-014)                                                    |
| Binary SHA-256             | `bc632e928412c96a2144fc0ac69cf429deb695cc37f89b624ab63dad84456523` (58,592 bytes)                                               |
| Deployed bytes vs build    | Dumped from Devnet and compared: identical hash                                                                                 |
| Test BAAL sent to          | `GWx59eWzKLjX8Sk64RE6WTGVvJxUauPrrza1LN3VLDwU` (1,000 test BAAL)                                                                |

## Result: 16 of 16 checks passed

Same checks as the [local run](local-validator-run-2026-10-04.md): sealed mint (1,000,000,000 supply, no mint or freeze authority, 9 decimals), non-authority rejected, vault funded exactly, schedule account shape, early and non-beneficiary claims rejected, mid-window claim equal to rate times elapsed seconds, final balance exactly the allocation, empty vault, further claim rejected.

## Not shown

Cliff-length windows, leap days, a second independent operator, the upgrade-authority-removed state (this deploy still has an upgrade authority), reproducible build by a second party, and any audit. All 14 release-gate conditions remain `not-met`. The program is NOT AUDITED.
