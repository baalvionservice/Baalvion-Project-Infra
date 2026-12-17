# Contributing to Baalvion

Thank you for contributing. This is a pnpm + Turborepo monorepo housing the
Baalvion backend services, shared packages, and frontend applications. This
guide describes how we work so that changes land safely and predictably.

> This repository is published publicly as a source-available reference under
> the proprietary Baalvion [LICENSE](./LICENSE) — public visibility grants **no**
> rights to use, copy, or modify the Software. Canonical development is performed
> by Baalvion's internal engineers; by contributing you agree that your
> contributions are made under the terms of your engagement with Baalvion and the
> repository LICENSE.

## Prerequisites

- **Node.js** `26` (pinned in [`.nvmrc`](./.nvmrc): `nvm install && nvm use`)
- **pnpm** `9.15.0` exactly (`npm install -g pnpm@9.15.0`); not 10 or newer
- **Docker Desktop** (Postgres, Redis, MinIO for local infra)

## Getting Started

See the [README](./README.md#getting-started) for cloning and per-app settings.

```bash
pnpm install --frozen-lockfile   # install the whole workspace
pnpm run setup:env           # create local settings files
pnpm run infra:up            # start Postgres + Redis (+ pgAdmin)
pnpm run migrate:auth        # run identity migrations
pnpm run generate:keys       # generate the local keypair
pnpm run dev:identity        # run the identity stack + admin platform
```

Secrets are never committed. `setup:env` copies the `.env.example` templates;
fill in local values there; the deployer provides real values via the environment / secrets manager.

## Repository Layout

```
Backend/
  services/<domain>/<service>/   # bounded-context services
    commerce/  ecosystem/  identity/  infrastructure/  knowledge/  platform/
  packages/                      # shared libraries (@baalvion/*)
  catalog/                       # service catalog + architecture contract
  gateway/  database/  infra/    # cross-cutting infra
Frontend/<app>/                  # Next.js / Vite applications
docs/                            # architecture, ADRs, runbooks
```

Architecture is governed by a **service catalog** and an enforced contract. Run
`pnpm run architecture:check` before opening a PR that adds or moves a service.

## Branching Model

- `main` — protected trunk; always releasable. No direct pushes.
- `feat/<scope>-<short-desc>` / `fix/<scope>-<short-desc>` — short-lived
  branches off `main`.
- `release/*` — release stabilization lines when required.

Keep branches small and rebase on `main` before requesting review.

### Keeping the branch list clean

- One branch per pull request. Do not reuse a branch for unrelated work.
- Once merged, the branch is gone: GitHub deletes it automatically, so delete your
  local copy too (`git fetch --prune`, then `git branch -d <name>`).
- Do not keep long-lived side branches. Work that is not ready goes in a draft PR,
  not a parked branch; work that is abandoned is closed and its branch deleted.
- Never park work only on your machine. Push it in a draft PR so the team can see it.
- Before starting a change, check `main` first: the work may already be there.

## Commit Conventions

We follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <summary>

[body]
[footer]
```

Types: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`,
`chore`, `revert`. Scope is the service or package (e.g. `auth-service`,
`imperialpedia`, `pkg/auth-node`). Example:

```
feat(imperialpedia): wire live entities API into structured pages
```

## Pull Requests

1. Ensure the relevant checks pass locally:
   ```bash
   pnpm run lint
   pnpm run type-check
   pnpm test
   pnpm run architecture:check
   ```
2. Open a PR against `main` using the PR template. Link the issue it closes.
3. PRs require code-owner review per [CODEOWNERS](./CODEOWNERS) and a green CI
   summary check (`ci-success`). Code-owner routing currently resolves to the
   maintainer; per-context **team** ownership becomes active once the repo
   migrates to a GitHub organization (see the CODEOWNERS header).
4. A change that touches another bounded context's contract requires that
   context's code-owner approval — this is how boundaries are enforced.
5. Squash-merge with a Conventional-Commit title.

## Security

Never commit secrets, keys, or database dumps. Report vulnerabilities privately
per [SECURITY.md](./SECURITY.md) — not via public issues.

## Code Style

- TypeScript-first; `prettier` for formatting; ESLint per workspace.
- Match the conventions of the surrounding code.
- Keep public package APIs typed and documented.

Questions? See [SUPPORT.md](./SUPPORT.md).
