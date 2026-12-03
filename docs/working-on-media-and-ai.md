# Working on Baalvion Media and Baalvion AI

Both are live, and `main` holds their code (1 December 2026).

## Start

```bash
git clone git@github.com:baalvionservice/Baalvion-Project-Infra.git
cd Baalvion-Project-Infra
```

| Project | Read first | Run it | Pending work |
|---|---|---|---|
| Media | `Frontend/media.baalvion.com/README.md` | `scripts/media-local.sh up` | `docs/baalvion-media-pending.md` |
| AI | `Backend/services/ecosystem/ai-service/README.md` | see that README | `Backend/services/ecosystem/ai-service/PENDING_AFTER_LIVE.md` |

You need Node 24+, pnpm 9 and Docker. Keys and passwords are never in the repository; ask the owner.

## Get other people's changes

```bash
git switch main && git pull
pnpm install
```

Work on a branch (`feat/<project>-<what>` or `fix/<project>-<what>`), open a pull request, and merge
after the checks that cover your code pass. Merging does not release anything: releases are done by
hand, and only from `main`.

## Shared code

The login service, the gateway and `Backend/packages/*` are used by every Baalvion site. A change
there reaches a site only when that site is rebuilt and released, so release it deliberately.

## Checks that fail for known reasons

State on 1 December 2026. Read a failure before assuming it is one of these.

| Check | Why |
|---|---|
| Gitleaks, some builds | GitHub artifact storage quota is full. Gitleaks itself reported no leaks |
| Lockfile Integrity | Node base images differ from `versions.json` across many Dockerfiles |
| Tenant RLS Coverage Audit | 16 AI tables, see the AI pending list |
| Many "Trivy" scans | vulnerable packages in several services |
| Workers Builds, `changes` | build and permission settings outside the code |

Until these are fixed a red result is easy to ignore, which is the main risk. Clearing the storage
quota and the vulnerable packages should come first.
