# Baalvion AI — development status

Last updated 2026-11-30. Branch `feat/ai-platform-internal` (on top of
`fix/ai-service-phase-a-security`, `feat/ai-multi-provider-gateway` and
`feat/ai-baalvion-platform`). Local only: not pushed, not deployed.

**Not launched and not ready to launch.** No AI provider, payment gateway or social platform has
ever been called with real credentials.

**Owner rules:** nothing goes live until the whole platform is complete to production standard.
Design bar: a funded AI company, not a template. External integrations are deliberately deferred
(owner, 2026-11-30).

See also [roadmap](PRODUCT_ROADMAP.md), [security review](SECURITY_REVIEW.md),
[launch checklist](LAUNCH_CHECKLIST.md), [deployment](PRODUCTION_DEPLOYMENT.md),
[competitive analysis](COMPETITIVE_ANALYSIS.md), [API](API_DOCUMENTATION.md),
[providers](PROVIDER_INTEGRATION_STATUS.md).

## Built, and working without any external service

| Area | What works | Migration |
|---|---|---|
| Accounts, credits, history | Wallet with reservations and append-only ledger, projects, favourites, notifications, data export and erasure | 001-008 |
| Gateway | fal, Replicate and Runware adapters, registry, routing and failover, per-channel and testing permissions | 009-010 |
| Model selection | Auto, best quality, lowest cost within a budget, with reasons; saved preferences; `model: "auto"` | 011 |
| Files | Streamed uploads, developer upload API with expiry, metadata removal, scanning hook, term list, reports, takedown | 012 |
| Teams | Roles, invitation links, shared projects, owner-funded generation with limits, dashboard, activity | 013 |
| Brands and publishing | Brands, prompts, library and folders, per-platform post preparation, calendar, queues, manual publishing | 014 |
| Workflows | Visual builder, approvals, retries, cost estimate and limit, five ready-made | 015 |
| Staff | Finance with ledger reconciliation, operations, support notes and timeline, report queue, audit search | 016 |
| Hardening | See the security review | 017 |

## Built but never run against the real thing

- **AI providers:** no generation has run. Workflows with AI steps refuse to start until a model is
  connected.
- **Razorpay:** coded, never called, not even in test mode.
- **Malware scanning:** tested against a stand-in clamd; no scanner is running.
- **S3 storage:** the code path is not exercised; everything was tested on local disk.
- **Webhooks from providers:** signature checks tested with generated keys only.

## Ready for a future connection

| Integration | Where it plugs in | Until then |
|---|---|---|
| More AI providers | `providers/<name>.js` plus registry rows | Provider listed as "No adapter yet" |
| Social publishing | `social/platforms.js` `PUBLISHERS` (connect, publish); `posts.releaseDue` marks posts due | Posts are handed to the customer to publish and mark done |
| Social analytics | Nothing built: no data source | No analytics page, no numbers |
| AI captions, hashtags, translation | A text model task in the registry | Templates, brand text and hashtag sets |
| Malware scanner | `SCANNER=clamav` | Files recorded `not_scanned` |
| Content classifier | `service/moderation.js` | Staff term list and reports |
| Email (invites, receipts, finished jobs) | notification-service | Invite links are copied by hand; in-app notifications |
| Benchmarks | `models.quality_score` and `quality_source` | Quality ranked by catalogue tier, and says so |

## Verified

2026-11-30, on a development laptop:

- ai-service: **328 tests in 17 suites** pass (providers and Razorpay answered by stand-ins),
  including a sweep of every workspace route for isolation.
- Web: type-check clean, lint 0 errors (25 warnings), production build succeeds.
- Browser, production build against the real service and database with the sign-in gateway
  simulated: **116 page loads** (visitor, customer, admin; desktop and 390 px) with no console
  errors, failed requests or sideways scroll; plus flows for model comparison, writing and
  scheduling a post, publishing by hand, upload, brand apply, team invite and workflows.
- Database account from `db/roles.sql`: app works, other schemas and ledger edits refused.
- Migrations 011 to 017 applied over the existing local `ai` data; the local stack runs this code.
- Both Docker images build; each was started and answered (service in production mode against a
  throwaway schema, with its worker). The web image was not built with a real bucket origin.
- A 60 MB upload through the web app's proxy arrived byte for byte, piped rather than buffered.
- Read load, see the security review. No generation, upload or payment load.

Not verified: signing in through the real auth-service and using the new screens (only public
and signed-out routes were checked through the real gateway); S3; the server.

## Known gaps

- `/api/v1` has no workspace, brand, post or workflow endpoints; those are web only.
- API keys have no per-key spend limit or scopes.
- Workflows are a straight line: no branches, loops or schedules.
- The publishing calendar has month view only, and drag-to-reschedule needs a mouse.
- Queues cannot be edited in the web app (delete and recreate).
- No in-app 3D viewer, mask painter, prompt history, video trimming or clip extraction.
- No music generation (no licensed provider chosen).
- Google sign-in, international payments, referrals, blog: not built.
- Only the English language.
- The public marketing pages do not yet describe brands, publishing, teams or workflows.

## Decisions needed from the owner

1. Credit allotments and pack prices (current figures are proposals).
2. Provider accounts and written permission; whether Kling launches.
3. Razorpay account, keys, plans; `SELLER_GSTIN`.
4. Lawyer review: terms, privacy, the erasure fingerprint, team content after erasure.
5. Support inbox.
6. Limits chosen without you: upload 2 GB per 30 days and 5 GB stored; API files expire in 7 days;
   50 team members; 5 teams per owner; invitations last 7 days.
7. Which customer comes first (see the competitive analysis).
