# Local validator run, 2026-10-04

**Not an audit and not a Devnet record.** One run of the vesting program on a local `solana-test-validator` (Agave 4.3.0, `cargo-build-sbf` 4.4.0, platform-tools v1.57) with disposable keys that existed only on the author's machine and were never committed.

## Setup

- Rehearsal constants: a disposable mint and creation authority (not the production ones); a disposable program id. Built from commit `5209de1195` with `BAAL_VESTING_MINT_HEX` and `BAAL_VESTING_AUTHORITY_HEX` set. Binary SHA-256 `bc632e928412c96a2144fc0ac69cf429deb695cc37f89b624ab63dad84456523` (58,592 bytes). This binary is a rehearsal artifact, never a release candidate.
- A throwaway client (outside the repository: it reads key files, which this package forbids) created a classic SPL mint, 9 decimals, no freeze authority, minted 1,000,000,000, revoked the mint authority, then drove the program.

## Results (16 of 16 passed)

Mint supply, revoked mint authority, no freeze authority and 9 decimals verified; a non-authority could not create a schedule; the vault held exactly the allocation (1,000 test BAAL); the schedule account was program-owned, 224 bytes, discriminator `BAALVST1`; a claim before the start and a claim by a non-beneficiary were rejected; a mid-window claim equalled the per-second rate times elapsed seconds (349,999,999,986 base units at 8,333,333,333 per second); after the end the beneficiary held exactly the allocation and the vault was empty; a further claim was rejected.

## What this does and does not show

It exercises the on-chain glue (account mapping, PDA creation, token CPIs) on a real runtime for the first time, covering part of release gate `implementation-complete`. It does **not** cover: the cliff-at-12-months shape (the window here is 120 seconds), 1,095-day windows, leap days, hostile account substitution beyond the two negative cases, or any audit. All 14 gate conditions remain `not-met` and the program is NOT AUDITED.
