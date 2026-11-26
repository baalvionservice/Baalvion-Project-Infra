# Second rehearsal and long-window tests, 2026-10-04

**Rehearsal and tests only. Not an audit.** Same single operator as run 1, so this does **not** satisfy the "second independent operator" requirement of the [rehearsal plan](vesting-program-devnet-rehearsal.md).

## A. Second Devnet rehearsal (fresh keys, clean-tree build)

| Item                | Value                                                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| Source              | Exported from commit `a36daf25ba4dd2d7b10f38d28ee106a321c34dcf` with `git archive` (no working-tree files) |
| Keys                | New disposable authority, mint, program and beneficiary; none reused from run 1                            |
| Program id (Devnet) | `HJ9JRuoWJGPjrVafGAkeuCLpCszTGFpM1NXLhDB61tBz`                                                             |
| Binary SHA-256      | `40f585417cf793ce9294a489ef4c1acda8757f07c50b96d34e46c7e1c13a019f`                                         |
| Deployed vs built   | Dumped from Devnet; identical hash                                                                         |
| Result              | The same 16 checks as [run 1](devnet-run-2026-10-04.md): all passed                                        |

**Reproducible build (same machine):** two separate exports of the same commit, built with the same constants in two directories, produced byte-identical binaries. A build on a different machine or toolchain has not been tried, and the gate requires two independent builders.

## B. Long-window tests (LiteSVM, controllable clock)

Harness in [contracts/baal-vesting/harness](../../contracts/baal-vesting/harness/README.md): `npm install`, `sh build.sh`, `node long-window.mjs`. Result: **26 of 26 checks passed.** Schedule used: 150,000,000 BAAL, TGE 2027-01-01, cliff 2028-01-01 (12 calendar months), end 2031-01-01 (month 48), duration 94,694,400 seconds (1,096 days, includes the 2028-02-29 leap day), rate 1,584,042,984 base units per second, remainder 55,910,400.

Verified, each against an independently computed expected value:

- Creation rejected for a start in the past, a zero-rate allocation, a non-authority, and a repeated schedule id.
- No release at TGE, 6 months in, 1 second before the cliff, or exactly at the cliff.
- Exactly one second of rate at cliff plus 1 second; exact amounts 30 days and 59 days after the cliff (across the leap day), at month 24, month 36 and 1 second before the end, each as a partial claim.
- A second claim at the same instant pays nothing; a rewound clock never pays twice.
- A non-beneficiary signature is rejected; the beneficiary cannot redirect to a token account owned by someone else.
- At the end the final remainder is released and the beneficiary holds exactly 150,000,000 BAAL, the vault is empty, and a claim a year later pays nothing.

## What is still not shown

Hostile account substitution beyond the cases above (covered later the same day by the 47-check hostile suite; see the release-gate evidence), the exact clock source on Mainnet (the harness sets the clock directly), a different operator, a different build machine, and any audit. All 14 release-gate conditions remain `not-met`; the program is NOT AUDITED.
