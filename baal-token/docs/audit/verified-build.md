# Verified build procedure

Updated 2026-10-05. **A procedure and a first test, not an independent verification.** Both container builds below were run by the same operator on one machine.

## Procedure (chosen)

The canonical build of the vesting program is the one produced in a **pinned Linux container** (`contracts/baal-vesting/verified-build/`): the base image is pinned by digest, the Rust toolchain by `rust-toolchain.toml`, the Solana toolchain by version (v4.3.0), and the source is mounted read-only from a clean checkout of the audited commit. Each builder runs:

```bash
cd contracts/baal-vesting
BAAL_VESTING_MINT_HEX=<64 hex> BAAL_VESTING_AUTHORITY_HEX=<64 hex> sh verified-build/build.sh <out-dir>
```

It prints the SHA-256 of the program. Two independent builders must print the same hash, and that hash must equal the one the auditor reviewed and the one `verify-onchain.mjs --expect-program-sha256` finds on chain. A binary built any other way (for example directly on macOS) is **not** canonical and must not be deployed to Mainnet.

## Results of the first test (2026-10-05, public test constants from `harness/keys.mjs`)

| Build                                           | SHA-256                                                            | Size         |
| ----------------------------------------------- | ------------------------------------------------------------------ | ------------ |
| Container build 1                               | `53e14abbae7beb99a36a3626f51ae85977f814977f62be7ae6ff3b41cf8379c4` | 63,840 bytes |
| Container build 2 (fresh container, same image) | `53e14abbae7beb99a36a3626f51ae85977f814977f62be7ae6ff3b41cf8379c4` | 63,840 bytes |
| macOS build with the same constants             | `b94ce49799654fd4fb95fdebd37904ec0d62c6ac3eb54dc40e5a2f18602ec2bb` | 58,592 bytes |

- **Reproducible inside the pinned environment:** two container builds are byte-identical.
- **Not reproducible across operating systems:** the macOS and Linux-container builds differ in hash and size (about 5 KB). The cause was not investigated (a different toolchain build or linker output is the likely reason). **Do not claim cross-platform reproducibility.**
- **Both behave correctly:** the container binary passes the runtime harness (26 long-window and 47 hostile-account checks).
- **Consequence:** the Devnet rehearsal binaries were macOS builds and are not canonical. For the audit and for Mainnet, the builds must be the container build, and the Devnet rehearsal should be repeated with a container-built binary before launch.

## Limits

- The image is built from `apt` and downloads toolchains at build time; rebuilding the image later may pick up newer system packages. The output depends mainly on the pinned Rust and Solana toolchains, but to remove the doubt the first builder should publish the built image digest, and every builder should use that exact image.
- The Solana platform tools are downloaded when the build runs; their version follows the Solana release pinned in the Dockerfile.
- Two builds by one operator are not independent. Gate 5 needs two different people on two different machines.
- Auditor input is still needed: they may prefer another verified-build tool (for example a community verifiable-build container) and should say so.
