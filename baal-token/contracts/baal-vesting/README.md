# baal-vesting

**AUDIT STATUS: NOT AUDITED. NOT DEPLOYED. NOT CONNECTED TO THE BAAL MINT** (which does not exist).

Local design and development of the purpose-built vesting program required by ADR-013. Read first: [security spec](../../docs/security/vesting-program-security-spec.md), [ADR-014](../../docs/01-architecture/adr/ADR-014-vesting-program-upgrade-authority.md), [release gate](../../docs/07-deployment/vesting-program-release-gate.md).

| Path                        | What it is                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------------- |
| `crates/vesting-core`       | arithmetic, state layout, validation engine, invariants; no Solana dependency; all local tests  |
| `programs/baal-vesting`     | thin on-chain glue (account mapping, CPIs). Not covered by local tests                          |
| `vectors/`                  | Option A golden vectors exported from the frozen TypeScript vectors (`pnpm run export:vectors`) |
| `scripts/mutation-check.py` | breaks one rule at a time and requires the suite to fail                                        |

## Local checks

```
cargo test --workspace --features baal-vesting/test-config
cargo clippy --workspace --all-targets --features baal-vesting/test-config -- -D warnings
python3 scripts/mutation-check.py
```

`test-config` embeds obviously fake constants so the crate can be type-checked. A real build needs `BAAL_VESTING_MINT_HEX` and `BAAL_VESTING_AUTHORITY_HEX` (64 hex characters each) and fails to compile without them. Nothing in this directory builds a deployable artifact, creates a key, or talks to a network.
