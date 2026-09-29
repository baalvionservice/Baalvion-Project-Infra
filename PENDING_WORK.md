# Pending Work

## Imperialpedia article structure de-templating (deferred — do later)

**Status:** Not started. Tracked here per explicit user instruction to defer it until after the current commit/PR lands.

**Context:** All 477 published Imperialpedia articles now have real-data, sourced content
(published via `Backend/services/knowledge/cms-service/scripts/publish-imperialpedia-content-rewrites.cjs`),
and a site-wide topic-matched author/reviewer/fact-checker byline
(via `Backend/services/knowledge/cms-service/scripts/assign-imperialpedia-contributors.cjs`).

A mechanical cleanup pass has already been run and published across all 477 articles: the
repeated `"real"/"genuinely"` filler adjective (was ~5,600 occurrences, now ~260 and all
legitimate — "real estate," "real-time," "real GDP," "real interest rate," etc.) and the
identical `"Insider move:"` callout label (now removed/varied) are fixed.

**What's still outstanding:** ~387 of the 477 articles (everything written before the
"no formulaic AI content" feedback landed mid-session) still share one identical paragraph
skeleton:

```
intro paragraph
  → H2
  → definition/mechanism paragraph
  → one callout-tip box
  → exactly two callout-info "Someone doing X:" persona boxes
  → H2 ("... the Real Way" style)
  → 3-item <ol> action list
  → closing paragraph with 1-2 internal links
```

This structural sameness across ~387 pages is a genuine content-quality issue distinct from
the word-choice tic already fixed — a script can safely strip a repeated word, but cannot
safely rewrite paragraph shape without a real risk of breaking meaning, so it needs the same
manual, per-article treatment given to the last ~90 articles written after the feedback (varied
openers, tables vs. prose vs. straight lists, varied/absent callouts, topic-specific insight
instead of a templated tip).

**Scope:** ~387 articles across every non-final category in
`Backend/services/knowledge/cms-service/scripts/publish-imperialpedia-content-rewrites.cjs`.
Realistically this is comparable in size to the batches already done for the later categories
in this session — i.e., a large multi-batch effort, not a quick pass.

**How to resume:** pick up the same workflow used for the later categories in this session —
draft a batch of rewrites with genuinely varied structure (no repeated skeleton, no filler
tic), `node --check` + duplicate-slug + tag-balance validation, then publish with a fresh
`CMS_TOKEN` from the user (each token is short-lived, ~15 min). The
`Backend/services/knowledge/cms-service/scripts/publish-imperialpedia-content-rewrites.cjs`
script already re-publishes the full `REWRITES` array on every run, so replacing an entry's
`body` in place and re-running is sufficient — no separate "which articles changed" tracking
needed.

## Frontend domain rename + deploy cleanup — remaining work (deferred — do later)

**Status:** Core rename/cleanup is done across 4 stacked PRs — #669 (renames + Docker/lockfile
fixes), #670 (registry fixes), #671 (deploy docs + AWS retirement), #672 (admin-web build-args +
wrangler fix). Merge in that order (each is stacked on the previous). Everything below is
follow-up not included in those PRs.

**Folders/domains still needing a decision:**
- `baalvion-marketing` — never renamed. No domain for it anywhere (not in
  `Backend/packages/sites/src/registry.ts`, no Caddy block). Needs an owner decision (live/
  planned/dead) before it can be renamed or wired up.
- `Global-Trade-Infrastructure-main` — never renamed. Serves `ships.baalvion.com` live; the
  `trade.baalvion.com` domain the registry/code comments claim it also serves has no actual
  Caddy block. Held pending that domain being sorted out.
- `Imperialpedia-nextjs-main` — never renamed. Held specifically because
  `.claude/worktrees/imperialpedia-people-preview` (branch
  `feat/imperialpedia-people-knowledge-layer`) has active WIP on this folder; rename after that
  branch merges to avoid conflict.
- `Frontend/2022 /Controlthemarket-real-main` — a broken git submodule reference (mode 160000,
  commit `a9196c5984...`, no `.gitmodules` entry anywhere in history). User said explicitly:
  do not touch yet, will decide later.
- ControlTheMarket identity — `newaiskillsteam.baalvion.com` (renamed from `testrank-baalvion`)
  is an owner-directed rebrand, NOT the same thing as `controlthemarket.com`, which is a
  separate, still-live Vercel deployment unrelated to any folder in this repo. The admin
  registry's `ctm` entry is deliberately still pointing at the real controlthemarket.com — open
  question whether ControlTheMarket is fully retired or still a real product.
- `newaiskillsteam.baalvion.com` isn't live yet — no DNS record, no Caddy block. Needs setting
  up once the domain/product direction is confirmed. (User offered Cloudflare access for this —
  not yet configured in any session.)
- `market.baalvion.com` in `registerProductionWebsites.cjs` still points its `linkedFrontend` at
  GTI with no evidence either way — left unresolved, flagged not fixed.
- `baalviongroup.com` → insiders app mapping in the same file is `confirmed: false` — still
  unconfirmed.

**Deploy/CI follow-ups:**
- `deploy/consolidated/` (the AWS EC2 compose/pm2/caddy config) is NOT removed — still
  referenced by `Backend/catalog/schema.json` and 2 service catalog YAMLs. Needs a coordinated
  catalog update first.
- `admin.baalvion.com`'s actual box-side deploy loop is still broken: `build-hostinger-images.yml`
  now builds a *correct* image (build-args fixed in #672), but SSH-confirmed the box is still
  running `admin-web:local` / `pull_policy: never`, completely ignoring the GHCR image. Needs
  either a manual one-time switch (compose entry → `ghcr.io/...`, `pull_policy: always`, plus a
  pull+restart script) or a proper CI deploy step — scoped out in an earlier message, not built.
- No real auto-deploy pipeline exists for the other 20 frontend apps or any backend service —
  everything is still manual SSH + on-box `docker build`. Building real path-filtered
  build→push→auto-pull for the whole fleet is a multi-day project, explicitly deferred pending
  the admin.baalvion.com pilot working first.
- `DEPLOYMENT_GUIDE.md` / `RUNBOOK.md` still describe the local/limited-beta stack but were never
  relabeled to make that scope explicit (only `CLAUDE.md`'s doc-order pointer was fixed).
- 5 backend workflow files (`ctm-service.yml`, `jobs-service.yml`, `law-service.yml`,
  `domain-services.yml`, `financial-services.yml`) have stale **comment-only** references to the
  deleted `deploy-consolidated-box2.yml` — non-functional, cosmetic cleanup only.
- Known pre-existing, unrelated CI issues (not caused by the rename, not fixed): bare
  `corepack enable` failing under the Node 26 base image (breaks `marketunderworld.com` and
  others — tracked separately per an earlier memory), `financial-services-java`'s Docker job
  missing a required `--build-arg SERVICE=`, `ml-service`'s Dockerfile has a broken `COPY`
  (`/app` not found).
- Local machine's Node 26 vs the repo's required `<=24` range still blocks a real
  `pnpm install` locally (lockfile was regenerated with `--config.engine-strict=false` as a
  workaround). Node 24 is now installed via Homebrew (`brew info node@24`) but not switched to
  as default.

**Security (real, pre-existing, surfaced by the rename — not introduced by it):**
- CodeQL flagged 13 alerts (4 high) on PR #669 — XSS, CSRF-adjacent open-redirect, and
  prototype-pollution findings in `community.marketunderworld.com`, `amarisemaisonavenue.com`,
  `connect.baalvion.com`, `ir.baalvion.com`. These are genuine pre-existing bugs that CodeQL only
  re-surfaced because `git mv` makes it treat the whole file as new; they were not fixed as part
  of the rename and need their own remediation pass.

**Payments — rail confirmation still needed (not folder work, but flagged in the same session):**
Amarisé, Law Elite Network, Baalvion Insiders, and Baalvion Intelligence all have
`railsBasis: 'code'` in the site registry (rails present in code, never human-confirmed with a
real transaction). See `Backend/packages/sites/src/registry.ts` for the full list per site.

**Access offered, not yet wired up:** user offered both AWS access (for SES/production issues)
and Cloudflare access (for DNS/CSP work) mid-session — neither has an MCP connector or token
configured in any session yet.
