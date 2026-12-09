# BAAL vesting program: independent audit checklist

**AUDIT STATUS: NOT AUDITED.** This checklist is for an independent auditor. A box is ticked only by the auditor, with the evidence recorded beside it. Nothing here has been run against a deployed program: none exists.

Commands are illustrations of what to establish. Confirm each against the tool versions in use; do not treat a command's mere existence in this file as evidence that it behaves as described. Record tool versions with the results.

Companion documents: [security spec](vesting-program-security-spec.md), [ADR-014](../01-architecture/adr/ADR-014-vesting-program-upgrade-authority.md), [Devnet rehearsal plan](../07-deployment/vesting-program-devnet-rehearsal.md), [release gate](../07-deployment/vesting-program-release-gate.md).

## 1. Source

- [ ] Obtain the source from the repository at the exact commit under review. Record the full 40-character hash and that the working tree is clean.
- [ ] `git ls-files contracts/baal-vesting` lists every file in scope; no untracked or ignored file is needed to build.
- [ ] `Cargo.lock` is committed; `rust-toolchain.toml` pins an exact toolchain.
- [ ] Dependency list is exactly `solana-program` (plus its transitive set in `Cargo.lock`) for the program and none for the core. Record the resolved version of `solana-program` and review its advisories.
- [ ] `grep -rn "unsafe"` in `crates/` and `programs/`: only inside external macro expansion. Both crates declare `#![forbid(unsafe_code)]`.
- [ ] Confirm there are exactly three instructions (tags 0, 1, 2) and that `Instruction::unpack` rejects everything else.
- [ ] Confirm no code path writes any schedule byte other than offsets 144..152, and that offset is written only in `claim`.
- [ ] Confirm no `invoke`/`invoke_signed` target other than the Token program id and the System program id.
- [ ] Walk every rule in spec section 4 against `engine.rs`; list any missing rule.
- [ ] Review `programs/baal-vesting/src/lib.rs` line by line (the glue is not covered by local tests): `to_view`, `flush`, `refresh`, `create_account` (top-up, allocate, assign), `init_token_account`, `token_transfer`, the PDA helpers and `process_instruction`.

## 2. Local tests

- [ ] `cargo test --workspace --features baal-vesting/test-config` passes (50 tests; the property file runs 2,000 cases per property). Record the output.
- [ ] `cargo clippy --workspace --all-targets --features baal-vesting/test-config -- -D warnings` is clean.
- [ ] Regenerate the golden vectors independently (do not reuse `tests/constant-rate-vectors.ts`), diff against `vectors/option-a-vectors.json`.
- [ ] Apply your own mutations to `engine.rs`/`math.rs` (the authors' list is `contracts/baal-vesting/scripts/mutation-check.py`) and confirm the suite fails for each.
- [ ] Extend the simulator or run `solana-program-test` / a local validator against the built `.so` to cover the glue.

## 3. Reproducible build

- [ ] Build the program from the recorded commit with the production constants, on a machine the authors did not use, using the verified-build procedure agreed with the authors. (No procedure has been chosen yet.)
- [ ] Two independent builds yield byte-identical `.so` files. Record SHA-256 of each.
- [ ] A build without `BAAL_VESTING_MINT_HEX` or `BAAL_VESTING_AUTHORITY_HEX` fails to compile; a build with a malformed value fails to compile.
- [ ] A binary built with `--features test-config` is recognized as a test binary and rejected (it embeds `0x11..` and `0x22..` constants).
- [ ] Build the Devnet rehearsal binary and the production candidate from the same commit. A binary diff shows differences only inside the two 32-byte constants.

## 4. Deployed program bytes, program id, mint, authority configuration

Only after a deployment exists (Devnet rehearsal first):

- [ ] The program id equals the id in the deployment record and in every public document.
- [ ] Dump the deployed executable and compare it byte for byte with the reproduced build (after trimming loader padding, as the verified-build tool defines). Record both hashes.
- [ ] Search the binary for the mint constant and the creation-authority constant. They equal the approved mint and authority, each exactly once, and nothing else resembles a key.
- [ ] The mint account: owned by the classic Token program, 9 decimals, mint authority none, freeze authority none, supply equals 1,000,000,000 x 10^9. (Before the production mint exists this item cannot be satisfied and the release gate is blocked.)
- [ ] The creation-authority address is the approved treasury multisig address with the approved threshold and signer set (3-of-5, at least three independent). Record each signer's verification, per the signer policy.

## 5. Upgrade authority

- [ ] Read the program account, find its program-data account, and read the upgrade-authority field from the network (not from a dashboard). Record the raw account bytes and the interpretation.
- [ ] Production: the field is empty. Record cluster, slot and time. Repeat from a second, independent RPC provider.
- [ ] Devnet: the field is a documented disposable key, and that key is not reused anywhere else.
- [ ] Confirm that the program cannot be closed or redeployed with no authority set. (Verify against loader documentation current at the time; do not assume.)
- [ ] Confirm the documents use "immutable"/"final" about the program only after this check passes (ADR-014 rule 1).

## 6. Initialization state

- [ ] There is no initialization instruction and no config account; confirm by reading the instruction list and by sending an unknown tag on Devnet (expected `InvalidInstruction`).
- [ ] For each schedule: the schedule address equals the PDA derived from (mint, beneficiary, id); the account is owned by the program id; length 224; discriminator `BAALVST1`; version 1; reserved bytes zero.

## 7. Schedule accounts

For every schedule, compare chain data with the approved schedule file (the file is the source of truth; ADR-006/013 rules and TGE-derived timestamps recomputed independently):

- [ ] beneficiary, mint, vault, id, allocation, start, end, claimed.
- [ ] `start` and `end` recomputed from the TGE with the calendar rule; 1095 or 1096 days as expected.
- [ ] vault: owned by the Token program, mint = BAAL, token-owner = schedule PDA, no delegate, no close authority, balance = allocation - claimed.
- [ ] sum of all vault balances plus claimed equals the sum of approved allocations; no other schedule exists.
- [ ] `Inspect` return data agrees with an independent calculation at start-1, start, start+1, midpoint, end-1, end, end+1.

## 8. Authority configuration

- [ ] Only the creation authority has ever signed `CreateSchedule`; list every transaction that touched the program from slot of deployment.
- [ ] No transaction other than creation funding and beneficiary claims moved tokens out of any vault or schedule-related account.
- [ ] The authority's token account balances and the treasury ledger reconcile with creation records.
- [ ] No upgrade, close or authority-change transaction exists for the program.

## 9. Findings

For each finding record: id, severity, description, affected file/line, exploit scenario, recommendation, authors' response, fix commit, re-review result. Any change to in-scope source after review invalidates the review of the changed code and requires re-review and a new reproducible build.

## 10. Sign-off

The audit is complete only when the auditor states in writing the exact commit hash, the exact SHA-256 of the reviewed binary, the scope and the open findings. Until a document with that content exists, this repository must describe the program as **NOT AUDITED**.
