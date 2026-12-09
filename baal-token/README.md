# baal-token

Engineering repository for **BAAL**, a planned global token associated with the broader Baalvion vision.

> **Status: pre-launch. Nothing is deployed to Mainnet and BAAL does not exist as a token.** Current status, blockers and approvals: [STATUS.md](STATUS.md) and [docs/LAUNCH-READINESS-REPORT.md](docs/LAUNCH-READINESS-REPORT.md). The repository has no signer, no key-reading code and no Mainnet deployment capability, and tests enforce that. It contains specifications, validators, a custom vesting program (**not audited**), read-only launch tools, Devnet rehearsal records, and an informational website.

BAAL does not represent equity, ownership, revenue rights, or assets of Baalvion unless a future legally valid structure explicitly establishes such rights.

## Approved design (Phase 0)

Classic Solana SPL Token, 1,000,000,000 fixed supply, 9 decimals, mint authority to be permanently revoked, no freeze authority, no public sale. The token itself uses no custom program; a purpose-built vesting program locks only the founder allocation (ADR-013, ADR-014). Allocation and vesting are in [token/allocation.json](token/allocation.json), the single source of truth. Reasoning is in [docs/01-architecture/adr](docs/01-architecture/adr/).

## Layout

| Path                                                         | Purpose                                                                                                                     |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `token/`                                                     | `allocation.json`, `metadata.json`, `treasury-policy.json`; validators, vesting calculator and supply model in `token/src/` |
| `deployment/`                                                | Network config validation, the deployment safety gate, and a CLI that always refuses in Phase 1                             |
| `contracts/`                                                 | The vesting program (`baal-vesting`, not audited) and its runtime harness; no token code                                    |
| `config/`                                                    | `devnet.json`, and `mainnet.json` (inert)                                                                                   |
| `tests/`                                                     | Unit and integration tests, including negative tests                                                                        |
| `scripts/`                                                   | `validate`, `scan-secrets`, `check-workflows`, `build-website`                                                              |
| `security/`                                                  | Secret scanner, gitleaks config, threat model, key policy                                                                   |
| `ci/`                                                        | Workflow policy checker (no deployment path may exist)                                                                      |
| `website/`                                                   | Static informational site (no JavaScript, no wallet connection)                                                             |
| `docs/`, `operations/`, `monitoring/`, `legal/`, `branding/` | Documentation and planning placeholders                                                                                     |

### Deviations from the requested structure

1. **Source code placement.** Code lives next to what it validates (`token/src`, `deployment/src`, `security/src`, `ci/`) rather than in a separate `src/`.
2. **CI workflow location.** GitHub only runs workflows from the repository root's `.github/workflows`. While this package lives inside the Baalvion monorepo, its workflow is `.github/workflows/baal-token-ci.yml` at the monorepo root (path-filtered to `baal-token/**`). If extracted into its own repository, move it to `baal-token/.github/workflows/`; `scripts/check-workflows.ts` finds it in either place. `ci/` holds the policy checker instead.
3. **Standalone package.** `baal-token/` is deliberately outside the monorepo's pnpm workspace globs, has its own `pnpm-workspace.yaml` and `pnpm-lock.yaml`, and does not touch the monorepo's dependencies.
4. **No TypeScript build step.** Node 24+ runs `.ts` directly (type stripping) and `tsc --noEmit` type-checks. "Build" generates and verifies the static website.
5. **Docs inside `docs/`** follow the requested 00-13 numbering; ADRs are under `docs/01-architecture/adr/`.

## Commands

```bash
pnpm install --frozen-lockfile
pnpm run verify          # format, lint, typecheck, tests, secret scan, workflow policy, build
pnpm run validate        # allocation + metadata + configs, cross-checked
node deployment/src/deploy.ts plan      # print the plan (no network)
node deployment/src/deploy.ts deploy    # always refuses in Phase 1
```

Toolchain: Node >= 24 (verified on 26.5.0), pnpm 9.15.0, TypeScript 5.9, ESLint 9, Prettier 3. The only dependencies are dev tools; the runtime has none.

## Rules that must not be relaxed without a recorded decision

- No private key, seed phrase or keypair path in the repository, environment or CI.
- No automated Mainnet deployment, ever (ADR-005). Production signing is human, hardware-wallet, outside CI.
- No fabricated stats, partners, users, volume or activity anywhere, including the website.
