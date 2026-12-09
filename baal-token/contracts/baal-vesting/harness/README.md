# baal-vesting harness

Runs the built `.so` in an in-process Solana runtime ([LiteSVM](https://github.com/LiteSVM/litesvm)) with a controllable clock, so the real founder schedule (150,000,000 BAAL, 12-month cliff, linear to month 48, with the 2028 leap day) can be exercised over its whole life in seconds.

```bash
cd contracts/baal-vesting/harness
npm install          # exact versions are pinned in package.json
sh build.sh          # builds out/baal_vesting.so with the public test constants
node long-window.mjs   # 26 checks: real founder schedule over its whole life
node hostile.mjs       # 47 checks: hostile accounts and malformed input, each with its exact error code
python3 glue-mutation-check.py   # breaks the on-chain glue four ways in a temp copy; the suites must fail
```

The keys come from fixed labels (`keys.mjs`): they are public test keys, not secrets, and the binary built here is a test artifact that must never be deployed to Mainnet. Requires the Solana toolchain (`cargo-build-sbf`). This directory is outside the package's pnpm workspace on purpose; it is excluded from lint and format checks (own dependencies, test-only).

**Not an audit.** It checks the schedule's behaviour at chosen instants. It does not replace the auditor's own review, mutation testing or hostile-account tests.
