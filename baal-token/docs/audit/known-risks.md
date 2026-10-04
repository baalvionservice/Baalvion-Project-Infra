# Known risks and static-analysis results

Updated 2026-10-04. **NOT AUDITED.** An honest list of what is known to be imperfect. Absence from this list is not evidence of absence.

## Static analysis and dependency results (run 2026-10-04)

| Tool                                                    | Scope                                                          | Result                                                                                                                                                                                                                          |
| ------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cargo clippy --workspace --all-targets -- -D warnings` | Vesting program and core                                       | Clean                                                                                                                                                                                                                           |
| `cargo test --workspace`                                | Vesting program and core                                       | 50 passed, 0 failed                                                                                                                                                                                                             |
| Core mutation check                                     | `vesting-core`                                                 | 16 of 17 mutants killed; the survivor is the documented duplicate post-condition (spec limitation 12)                                                                                                                           |
| Glue mutation check                                     | On-chain glue                                                  | 3 killed; 2 survivors proven equivalent (state refreshed after a CPI that the core never reads, see I1 in the [internal review](../security/internal-security-review-2026-10-04.md))                                            |
| `cargo audit` (RustSec, 1,290 advisories, 203 crates)   | `Cargo.lock`                                                   | **0 vulnerabilities**; 3 warnings, below                                                                                                                                                                                        |
| `pnpm audit`                                            | TypeScript package (dev tooling only)                          | No known vulnerabilities                                                                                                                                                                                                        |
| `npm audit`                                             | Test harness (`contracts/baal-vesting/harness`, never shipped) | 9 advisories (6 moderate, 3 high) in test-only transitive dependencies (`bigint-buffer`, `uuid`, via `@solana/web3.js` 1.x and `@solana/spl-token`). Not part of any deployed artifact; do not feed the harness untrusted input |
| Secret scanner and gitleaks                             | Whole repository                                               | Clean (CI)                                                                                                                                                                                                                      |
| `launch-tools/`                                         | Verifier and guard                                             | Zero dependencies; 8 guard tests; verifier tested on Devnet and against tampering                                                                                                                                               |

### cargo-audit warnings (all upstream, none a vulnerability)

| Crate                | Advisory                                        | Why it is present                                      | Impact on BAAL                                 |
| -------------------- | ----------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------- |
| `bincode` 1.3.3      | RUSTSEC-2025-0141, unmaintained                 | Dependency of `solana-program`                         | Not called by the program                      |
| `libsecp256k1` 0.6.0 | RUSTSEC-2025-0161, unmaintained                 | Via `solana-secp256k1-recover` inside `solana-program` | The program does not use secp256k1 recovery    |
| `rand` 0.7.3         | RUSTSEC-2026-0097, unsound with a custom logger | Via `libsecp256k1`                                     | Not reachable: no randomness, no custom logger |

These are fixed by upgrading `solana-program` when upstream does; the auditor should confirm unreachability. The CI now runs `cargo audit` on every change.

## Design risks accepted or open

| ID  | Risk                                                                                                      | Status                                                                                                                                                                                |
| --- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **A defect in a final program is permanent.** With no upgrade authority, funds in vaults follow the code. | Accepted in the design (ADR-014 option A, Proposed). The audit and rehearsals reduce the probability; nothing reduces the impact. Revisit if the audit finds a plausible defect class |
| R2  | The founder beneficiary key is permanent and unrecoverable                                                | Accepted by design; custody must be decided before creation                                                                                                                           |
| R3  | The creation authority is compiled in and cannot rotate                                                   | Accepted; it is the multisig vault, whose own membership can change by threshold                                                                                                      |
| R4  | One hardware key can mint during the launch session                                                       | Mitigated by procedure only (fresh device, witnessed, same-session revoke, second-person verification)                                                                                |
| R5  | Three colluding signers can move treasury tokens                                                          | Inherent to 3-of-5; independence criteria and time lock reduce it                                                                                                                     |
| R6  | Six of seven allocations have no vesting schedule                                                         | Open: the allocation file records them as TBD; they cannot be created until defined, and the circulating supply is undetermined                                                       |
| R7  | The multisig product is a separate trust assumption                                                       | Open: review its published audits and pin the version                                                                                                                                 |
| R8  | The Solana clock is assumed accurate to seconds or minutes                                                | Documented (T17)                                                                                                                                                                      |

## Process and tooling gaps

| ID  | Gap                                                                                       | Owner                                                 |
| --- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| G1  | CI does not run the runtime harness (needs the Solana toolchain)                          | Engineering: add a CI job or run it as audit evidence |
| G2  | GitHub Actions are pinned by tag (`@v4`), not by commit hash                              | Engineering: pin to hashes before the audit           |
| G3  | No second operator has reproduced a build or a rehearsal                                  | A person other than the author                        |
| G4  | The verifier has not been run against two real independent providers or Mainnet           | Run on launch day by two people                       |
| G5  | Hardware-wallet signing has never been rehearsed                                          | Signers, after hardware is bought                     |
| G6  | The verified-build procedure (for example a pinned container) is not chosen               | Engineering with the auditor                          |
| G7  | Website wording had drifted from reality ("not deployed" while Devnet rehearsals existed) | Fixed in source; redeploy needs approval              |
| G8  | `README.md` still describes the package as "Phase 1"                                      | Engineering                                           |
