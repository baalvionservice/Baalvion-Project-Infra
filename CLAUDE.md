# CLAUDE.md

Guidance for AI coding agents (and new engineers) working in this repository.

## What this is

Baalvion is a **pnpm + Turborepo monorepo**:

- `Backend/services/<domain>/<service>/` — backend services by bounded context
  (`identity`, `platform`, `commerce`, `knowledge`, `ecosystem`, `infrastructure`)
- `Backend/packages/` — shared libraries (`@baalvion/*`)
- `Frontend/<app>/` — Next.js / Vite applications
- `Backend/catalog/` — service catalog + enforced architecture contract
- `docs/` — architecture, ADRs, runbooks

## Commands

```bash
pnpm install                  # install the whole workspace
pnpm run dev                  # run everything (Turbo)
pnpm run dev:identity         # identity stack + admin platform
pnpm run build                # build all
pnpm run lint                 # lint all workspaces
pnpm run type-check           # type-check all workspaces
pnpm test                     # unit tests (Jest)
pnpm run test:e2e             # end-to-end (Playwright)
pnpm run architecture:check   # validate + enforce the service catalog
pnpm run infra:up             # Postgres + Redis (+ pgAdmin) via Docker
pnpm run migrate:auth         # identity migrations
pnpm run generate:keys        # local RS256 keypair
```

## Conventions

- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/),
  enforced in CI. Scope = service/package name (e.g. `feat(auth-service): …`).
- **Branches:** trunk is `main` (protected — PR + green CI required). Work on
  `feat/<scope>-<desc>` or `fix/<scope>-<desc>`.
- **Never commit secrets.** `.env*`, keys, certs, and DB dumps are `.gitignore`d
  and injected at deploy time. Secret-scanning push protection is enabled.
- **Credentials live outside the repo.** All keys, API credentials and passwords are
  kept in `D:\Company Data\Baalvion Industries Pvt Ltd\Credentials` (the owner's
  machine). When a task needs a key or credential (Reloadly, AWS SES, OpenAI,
  payment providers, encryption keys, etc.), look for it there first and ask the
  owner before opening a file. Never copy values into the repo, docs, commits,
  logs, chat output or PR text. Refer to them by variable name only. To deploy
  one, put it in the server's `.env` through a command the owner runs or approves.
  Newly generated keys (e.g. `GIFTCARD_CODE_ENCRYPTION_KEY`) must be saved to that
  folder too, because losing one can make stored data unreadable.
- **Auth is centralized:** RS256 via `@baalvion/auth-node` — do not hand-roll
  JWT verification or introduce a second issuer.
- **Frontend quality bar:** `@baalvion/design` supplies the shared type scale,
  spacing rhythm, elevation and loading/empty/error primitives. It ships no
  palette — each property keeps its own colours and personality. Its classes are
  namespaced `bv-`, so prefer them over inventing new spacing or shadows.
- **Match surrounding code.** TypeScript-first; Prettier for formatting
  (`.prettierrc`).

## Live domains and websites

6 domains, 23 public websites (homepages checked 2026-12-06). Update this table
when a site is added or removed.

| Domain | Public | Websites |
|---|---|---|
| `baalvion.com` | 15 | `baalvion.com` and the subdomains `about`, `ai`, `baal`, `canwemarry`, `ir`, `jobs`, `media`, `mining`, `newaiskillsteam`, `research`, `sales`, `ships`, `signal`, `trade` |
| `marketunderworld.com` | 3 | `marketunderworld.com`, `community.`, `forum.` |
| `baalvionstack.com` | 2 | `baalvionstack.com`, `proxy.` |
| `lawelitenetwork.com` | 1 | `lawelitenetwork.com` |
| `amarisemaisonavenue.com` | 1 | `amarisemaisonavenue.com` |
| `imperialpedia.com` | 1 | `imperialpedia.com` |

Not counted: admin and login pages (`admin.baalvion.com`, `auth.baalvion.com`,
`admin.media.baalvion.com`) and API hosts (such as `api.` and `news.`).

## Website go-live rule (mandatory)

Applies to every property under `Frontend/` and any other public site, before a
new site or a new public page goes live. Items 1–33 **block the launch**. Items
34–39 are checked at launch too, but may be fixed soon after.

### Blocks launch: search and content

1. Server-side rendering (or static pre-rendering) for public pages
2. `robots.txt`
3. `sitemap.xml`
4. Unique title tag on every page
5. Meta description on every page
6. Exactly one H1 per page
7. Canonical tags
8. Open Graph images
9. Custom 404 page
10. 301 redirects for every moved or removed URL
11. Alt text on images
12. WebP images
13. Lazy loading for below-the-fold images and media
14. Organization schema (JSON-LD)
15. Breadcrumbs
16. Internal links
17. Google Analytics
18. Search Console
19. Privacy policy
20. Working contact form

### Blocks launch: security

21. HTTPS everywhere, with a certificate that renews automatically
22. Security headers (CSP, HSTS, `X-Content-Type-Options`, frame protection)
23. Rate limits and spam protection on login, sign-up, reset and public forms
24. No secrets in the repository, browser bundle or logs

### Blocks launch: accounts, email, payments, legal

25. Sign-up, verification, login and password reset work with a real inbox
    (sites with accounts)
26. SPF, DKIM and DMARC pass for the sending domain (sites that send email)
27. A real small payment and its refund work, and the webhook records both
    (sites that take payments)
28. Terms of use, plus refund and cancellation policy where anything is sold
29. Cookie consent before analytics or other non-essential cookies load
30. Company legal name, address and support contact on the site
31. No placeholder text, dead buttons, simulated features or invented figures

### Blocks launch: operations

32. Automatic database backups, with a restore actually tested (sites that store
    data)
33. A tested way to roll back to the previous version

### Fix soon after launch

34. Downtime and error alerts that reach the owner
35. Layout works on a real phone
36. Core Web Vitals in the "good" range
37. Keyboard navigation and readable colour contrast
38. No broken links or browser console errors
39. Favicon, and loading, empty and error states

### How to apply

- Add whatever is missing as part of the launch work, without waiting to be asked.
- Verify against the built or running site, not just the source. For item 20,
  submit the form and confirm the message arrives.
- Report each item as pass, fail, not applicable (with the reason) or waiting on
  the owner. Never mark an item done without checking it.
- Anything under "fix soon after" that fails is listed for the owner as open work.
- Ask the owner before running a real payment (item 27) or restoring anything on
  production (items 32 and 33).
- Legal pages (items 19, 28, 29) may be drafted by an agent, but the owner
  approves the wording.
- Items 17 and 18 need the owner's Google account and IDs. Ask for them; never use
  placeholder IDs. Make sure the site's CSP allows the analytics script.
- Logged-in and admin pages are not public: keep them `noindex` and out of the
  sitemap.

## Boundaries

- Each domain owns an isolated PostgreSQL schema.
- Changes to another bounded context's contract require that context's review
  (see [CODEOWNERS](CODEOWNERS)).
- `Backend/packages/**` changes ripple platform-wide — change with extra care
  and run `pnpm run architecture:check`.

See [README.md](README.md), [CONTRIBUTING.md](CONTRIBUTING.md), and
[docs/](docs/) for full detail.

## AI Agent File Access Policy

### Primary Development Areas

Focus on these paths first:

- Backend/
- Frontend/
- scripts/
- docker/
- package.json
- pnpm-workspace.yaml
- turbo.json
- docker-compose.yml
- .env.example
- README.md

### Do Not Read Unless Explicitly Requested

The following files are archival, reporting, planning, compliance, or historical documentation and should be ignored during normal development tasks:

- RELEASE_NOTES.md
- CHANGELOG.md
- CODE_OF_CONDUCT.md
- SUPPORT.md

### Ignore These Folders Unless Specifically Required

- observability/
- warroom/
- .turbo/
- node_modules/

### Documentation Access Rules

Do not scan all Markdown files by default.

Only open documentation when directly relevant to the task.

Preferred order:

1. README.md
2. docs/
3. docs/operations/vps-health-and-safe-deploy-runbook.md — the actual production
   deploy doc (Hostinger VPS, `baalvion-prod`, ~19 sites). DEPLOYMENT_GUIDE.md and
   RUNBOOK.md describe a local/limited-beta stack only, not production — do not
   treat them as deploy instructions for the live sites.

All other documentation should be treated as optional context.