#!/bin/sh
# Full quality gate for launch-readiness reporting. Read-only with respect to the chain: it runs
# tests and scans only. Needs Node, pnpm, Rust, the Solana toolchain (cargo-build-sbf) and
# cargo-audit. Prints one PASS/FAIL line per stage and exits non-zero if any stage failed.
# Usage: sh scripts/quality-gate.sh [--skip-slow]   (slow = mutation checks and glue mutation)
set -u
cd "$(dirname "$0")/.."
export PATH="$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:$PATH"
FAILED=0
SKIP_SLOW=0
[ "${1:-}" = "--skip-slow" ] && SKIP_SLOW=1

stage() { # stage <name> <command...>
  name="$1"; shift
  out=$("$@" 2>&1); code=$?
  if [ $code -eq 0 ]; then echo "PASS  $name"; else echo "FAIL  $name"; echo "$out" | tail -15 | sed 's/^/        /'; FAILED=1; fi
}

stage "format (prettier)"            pnpm run format
stage "lint (eslint, strict types)"  pnpm run lint
stage "type check (tsc)"             pnpm run typecheck
stage "tests (TypeScript, incl. mint guard, docs consistency, final config)" pnpm run test
stage "secret scan"                  pnpm run scan:secrets
stage "workflow policy (no deploy path)" pnpm run check:workflows
stage "config validation and website build" pnpm run build
stage "final config is regenerated identically" sh -c 'pnpm run build:final-config >/dev/null && git diff --exit-code -- token/final-token-config.json docs/launch/human-approval-checkpoint.md'
stage "deployment guard refuses to deploy" sh -c '! node deployment/src/deploy.ts deploy >/dev/null 2>&1'
stage "dependency audit (pnpm)"      pnpm audit --audit-level=low
stage "Rust tests (50)"              sh -c 'cd contracts/baal-vesting && cargo test --workspace --features baal-vesting/test-config --locked'
stage "Rust clippy -D warnings"      sh -c 'cd contracts/baal-vesting && cargo clippy --workspace --all-targets --features baal-vesting/test-config --locked -- -D warnings'
if cargo audit --version >/dev/null 2>&1; then
  stage "Rust advisories (cargo audit: no vulnerabilities)" sh -c 'cd contracts/baal-vesting && cargo audit'
else
  echo "FAIL  Rust advisories: cargo-audit is not installed (run: cargo install cargo-audit --locked)"; FAILED=1
fi
stage "program builds only with compiled-in constants" sh -c 'cd contracts/baal-vesting && ! cargo build -p baal-vesting --locked'
stage "runtime harness: build"       sh -c 'cd contracts/baal-vesting/harness && npm ci --no-audit --no-fund >/dev/null 2>&1 && sh build.sh'
stage "runtime harness: long-window (26)" sh -c 'cd contracts/baal-vesting/harness && node long-window.mjs'
stage "runtime harness: hostile accounts (47)" sh -c 'cd contracts/baal-vesting/harness && node hostile.mjs'
if [ $SKIP_SLOW -eq 0 ]; then
  stage "core mutation check"        sh -c 'cd contracts/baal-vesting && python3 scripts/mutation-check.py'
  stage "glue mutation check"        sh -c 'cd contracts/baal-vesting/harness && python3 glue-mutation-check.py'
fi
[ $FAILED -eq 0 ] && echo "QUALITY GATE: ALL STAGES PASSED" || echo "QUALITY GATE: FAILED"
exit $FAILED
