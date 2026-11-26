# BAAL vesting program: production release gate

**AUDIT STATUS: NOT AUDITED.** **PRODUCTION DEPLOYMENT: BLOCKED.**

Production deployment of the vesting program is **BLOCKED** unless **all** of the following are true, each with recorded evidence:

| #   | Condition                                   | Evidence required                                                                                                                       | Status  |
| --- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1   | Implementation complete                     | Every instruction implemented; the CPI glue exercised against a real runtime; no open TODO in scope                                     | not met |
| 2   | Local tests pass                            | Output of cargo test, clippy, the mutation check and the TypeScript suite on the exact commit                                           | not met |
| 3   | Security review complete                    | Internal review of the spec's questions with all findings closed                                                                        | not met |
| 4   | Independent audit complete                  | Written auditor report naming exact commit and binary hash; no open high or critical finding                                            | not met |
| 5   | Exact source-to-binary build reproduced     | Two independent byte-identical builds equal to the deployed bytes                                                                       | not met |
| 6   | Deployed program identity verified          | Program id, bytes and embedded constants checked from chain data                                                                        | not met |
| 7   | Upgrade authority verified                  | Program-data upgrade-authority field read from the network, empty (ADR-014), by two independent readers                                 | not met |
| 8   | Devnet rehearsal completed twice            | The [rehearsal plan](vesting-program-devnet-rehearsal.md) run in full, twice, every criterion met                                       | not met |
| 9   | Independent operator reproduces the result  | An operator who did not run the rehearsal reproduces it from the written plan alone                                                     | not met |
| 10  | BAAL mint verified                          | Production mint exists, classic, 9 decimals, mint and freeze authority removed, supply 1,000,000,000 BAAL, equals the compiled constant | not met |
| 11  | Schedule accounts verified                  | Every schedule and vault matches the approved schedule file, recomputed independently                                                   | not met |
| 12  | Treasury and signers approved               | Creation-authority multisig exists with approved threshold and at least three independent, verified signers                             | not met |
| 13  | Legal approval obtained                     | Written legal approval                                                                                                                  | not met |
| 14  | Public documentation matches implementation | Every public statement checked against the implementation and on-chain state                                                            | not met |

Rules:

- The machine-readable form is [token/vesting-program-gate.json](../../token/vesting-program-gate.json), evaluated by `vestingProgramBlockers` in `token/src/vesting-program-gate.ts`. A condition cannot be set to `met` without an evidence reference (enforced by the parser and tests), and the gate additionally stays blocked while the audit status is anything other than an independently completed audit.
- All 14 are required. Partial satisfaction is not a lesser gate. No condition may be waived by the founder to meet a date.
- An empty blocker list is necessary, never sufficient. Deployment still requires the founder's explicit written go-ahead in the same session in which it is performed.
- Any change to in-scope source, build configuration, constants or toolchain after items 4 to 9 invalidates those items.
- This repository contains no deployment capability for the program and the CI policy forbids adding one (ADR-005).
- Until items 4 to 7 are met, no document may call the program audited, secure, trustless or immutable.

Related: [security spec](../security/vesting-program-security-spec.md), [audit checklist](../security/vesting-program-audit-checklist.md), [ADR-014](../01-architecture/adr/ADR-014-vesting-program-upgrade-authority.md), [TGE blockers](../01-architecture/adr/ADR-010-tge-definition-and-event-separation.md).
