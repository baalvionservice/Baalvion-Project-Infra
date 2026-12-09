# Architecture

Updated 2026-10-04. **NOT AUDITED. No Mainnet component exists.** This describes the design and what has been built locally; detailed rules are in the [security spec](../security/vesting-program-security-spec.md), which is authoritative for the program.

## System at a glance

```
                      OFF-CHAIN (this repository)                          ON-CHAIN (Solana)
  token/allocation.json ──┐                                       ┌─────────────────────────────┐
  token/treasury-policy ──┼─► final-token-config.json ─► mint-guard │  Classic SPL Token program  │
  vesting-program-gate  ──┘     (blockers, approval)      (prints   │  (not ours, not audited)    │
                                                         plan only)│   └─ BAAL mint (9 dec, 1B,   │
  human approval record ──────────────────────────────►            │       no mint/freeze auth)   │
                                                                   │            │                 │
  verify-onchain.mjs ◄──── two independent RPC providers ◄─────────┤   Treasury multisig vault     │
     (read-only, evidence file)                                    │   (Squads 3-of-5, holds 1B    │
                                                                   │    until schedules are made)  │
  humans on hardware wallets ──── sign every step ────────────────►│            │ CreateSchedule  │
                                                                   │   Vesting program (ours,      │
  website (static, informational) ◄── publishes verified facts     │   no upgrade authority)       │
                                                                   │   ├─ schedule PDA (224 bytes) │
                                                                   │   └─ vault token account      │
                                                                   └─────────────────────────────┘
```

## Components

| Component                        | Role                                                                                                                                      | Trust                                                         |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Classic SPL Token program        | Holds balances; the BAAL mint is an ordinary mint of this program                                                                         | External, assumed correct (A2)                                |
| BAAL mint                        | 1,000,000,000 x 10^9 base units, 9 decimals; mint authority removed, no freeze authority                                                  | Verified from chain after creation                            |
| Treasury multisig (Squads v4)    | Holds the supply; sole creator of vesting schedules (its vault address is compiled into the program)                                      | External product; signer set is the key risk                  |
| Vesting program (`baal-vesting`) | Locks the founder allocation and pays it out over time. Three instructions: CreateSchedule, Claim, Inspect. No admin, no pause, no cancel | Custom code: the primary audit target                         |
| `vesting-core` crate             | All rules and arithmetic, dependency-free, unit and property tested                                                                       | Audit target                                                  |
| `baal-vesting` glue crate        | Maps accounts, makes CPIs, copies data back                                                                                               | Audit target (covered by the runtime harness, not unit tests) |
| `mint-guard.mjs`                 | Read-only; prints the mint plan only when every approval condition holds                                                                  | Off-chain safeguard; not a security boundary                  |
| `verify-onchain.mjs`             | Read-only; proves the final chain state from two providers; writes evidence                                                               | Off-chain verification aid                                    |
| Website                          | Static informational pages                                                                                                                | Public-claim risk, not custody risk                           |

## Key design properties

- **One custom program, deliberately small.** The token is a plain SPL mint. Custom code exists only to lock the founder allocation (ADR-004, ADR-013).
- **Compile-time configuration.** The mint and the creation authority are constants in the binary; there is no initialize instruction and no config account (no initialization race).
- **No privileged instruction.** Beyond creating schedules, nobody (including the founder and the multisig) can change, cancel, redirect or withdraw from a schedule.
- **No upgrade authority in production** (ADR-014 option A, still Proposed): a defect cannot be patched and funds in vaults follow the code. This is the principal residual risk and is accepted explicitly or revisited after the audit.
- **Supply sealed before use.** The program refuses to create a schedule if the mint still has a mint authority or any freeze authority.
- **Effects before interaction, then exact post-conditions.** `claimed` is updated before the token transfer; balances are re-read and must change by exactly the claimable amount.
- **No automated Mainnet capability in the repository** (ADR-005): CI has no deploy, signing or secret path, and a test enforces it.

## What exists today versus at launch

| Item             | Today                                             | At launch                                                                                 |
| ---------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Mint             | Devnet test mints only                            | One Mainnet mint, created and sealed in one human-signed session                          |
| Vesting program  | Devnet rehearsal builds with disposable constants | Reproducible build with the real mint and vault, deployed once, upgrade authority removed |
| Multisig         | Devnet Squads 3-of-5 with throwaway keys          | Real 3-of-5, at least three independent hardware-wallet signers                           |
| Verifier / guard | Tested on Devnet and with fakes                   | Run from two real Mainnet providers by two people                                         |
