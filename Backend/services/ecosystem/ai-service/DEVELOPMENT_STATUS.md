# Baalvion AI — development status

Last updated 2026-11-30 (directive features). Branch `feat/ai-admin-ops-and-launch`, the top of a
stack of local branches. Local only: not pushed, not deployed.

**Not launched and not ready to launch.** No AI provider, payment company or social platform has
ever been called with real credentials.

**Owner rules:** nothing goes live until the whole platform is complete to production standard.
Design bar: a funded AI company, not a template.

What is done and not done, line by line against the master directive:
[DIRECTIVE_CHECKLIST.md](DIRECTIVE_CHECKLIST.md).

See also [roadmap](PRODUCT_ROADMAP.md), [security review](SECURITY_REVIEW.md),
[launch checklist](LAUNCH_CHECKLIST.md), [deployment](PRODUCTION_DEPLOYMENT.md),
[competitive analysis](COMPETITIVE_ANALYSIS.md), [API](API_DOCUMENTATION.md),
[providers](PROVIDER_INTEGRATION_STATUS.md), [keys](KEYS.md).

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

- **Social platforms, PayPal, Google sign-in and the content check:** stand-ins only.
- **AI providers:** no generation has run. Workflows with AI steps refuse to start until a model is
  connected.
- **Razorpay:** coded, never called, not even in test mode.
- **Malware scanning:** tested against a stand-in clamd; no scanner is running.
- **S3 storage:** the code path is not exercised; everything was tested on local disk.
- **Webhooks from providers:** signature checks tested with generated keys only.

## Directive features (2026-11-30)

Built after the owner asked for everything in the directive, one branch per area:

| Branch | Added |
|---|---|
| `feat/ai-text-and-copy` | Writing models (Claude, OpenAI, Google), captions to translation, optional content check |
| `feat/ai-social-publishing` | Sign-in, publishing, retries and figures for seven platforms |
| `feat/ai-workflows-advanced` | Conditions, schedules, writing, publishing and video steps; clip cutting |
| `feat/ai-developer-platform` | Key permissions and limits, workspace API, JavaScript and Python files |
| `feat/ai-studio-editing` | 3D viewer, mask painter, earlier prompts, batch, Report, screen gaps |
| `feat/ai-signin-and-international` | Google sign-in through the gateway; PayPal dollar packs |
| `feat/ai-more-media-providers` | Meshy and Deepgram |
| `feat/ai-admin-ops-and-launch` | Staff view of keys, worker heartbeat, backup scripts, brand accounts, fixes |

### Found by the real-browser check and fixed

- The 3D viewer could not load a model (no CORS header on signed files; WebAssembly blocked).
- The Writing page showed an error, not "no model is connected", when writing models were off.

### How it was checked

- Real browser, real sign-in, on the laptop: 14 checks of the new screens, and the earlier library,
  social, workflow, team, isolation, cross-team and layout checks re-run.
- The earlier "delete my data" browser step was not repeated: it needs email logging, which is off.
  Its automated tests pass.
- Google sign-in was tested only against stand-ins, through a second gateway on port 3199; the
  gateway already running was not restarted.
- Backup and restore were rehearsed on the test schema in a throwaway database.
- Migrations 018 to 025 were applied to the local development database.

## Six more providers (2026-11-30, branch `feat/ai-more-providers`)

OpenAI, Google AI, Runway, Stability AI, Black Forest Labs and ElevenLabs: connectors, 29 models
(all switched off), keys in the console or environment. Providers that return the file in the same
request run beside the worker loop; a worker that dies mid-call refunds the job and never resends
it. 53 tests against stand-ins in the documented shapes; ai-service 405 tests in 20 suites.
**No real call has been made to any of them.** Details and open points:
[providers](PROVIDER_INTEGRATION_STATUS.md).

## Payments and key connection (2026-11-30, branch `feat/ai-payments-connect`)

Added, and tested only against a stand-in Razorpay (no real Razorpay or provider call was made):

- Worker catch-up for payments and renewals whose notification never arrived.
- A plan cannot be bought if Razorpay would charge a different amount or period than shown.
  Changing a price disconnects the plan.
- "Create in Razorpay" and a Payment setup panel in the admin console.
- Authorised-but-not-captured payments, lost disputes, stalled subscriptions before a new one.
- A declined card no longer throws away a successful retry in the same checkout window.
- A provider key is checked as soon as it is saved; each provider shows what is still left.

Tests: 16 new, ai-service 352 in 19 suites. Through the real screens with a fake Razorpay and fake
checkout window, in a throwaway database schema: 10 checks.

**Still to do with real test keys:** Razorpay's own checkout window, webhooks from Razorpay, a real
subscription renewal, and a refund. Fetching a plan and the payment event names were not confirmed
from Razorpay's documentation pages read.

## Verified with real sign-in (2026-11-30, development laptop)

A real browser (Chromium) used the production build of the web app, which talked to the real
auth-gateway, auth-service, ai-service, worker, Postgres and Redis. Nothing was intercepted.
Accounts were new test accounts registered through the sign-up screen, not the owner's account.
Email sending was switched off for the test and links were read from the sign-in service log.

| Checked | Browser checks passing |
|---|---|
| Sign-up, verification, sign-in, sign-out, cookies, password reset, session renewal, two tabs | 21, plus the two-tab case 5 times out of 5 |
| Customer, super_admin and staff roles, suspension | 9 |
| Model comparison, preferences, uploads, limits, expiry, deletion, developer API and webhooks | 10 |
| Posts, library, accounts, queues, calendar, manual publishing, brands | 14 |
| Workflows: build, edit, run, approve, reject, cancel, retry, delete | 11 |
| Teams with three accounts: invitations, roles, limits, transfer, deletion | 14 |
| One customer against another (62 direct attempts, 12 attempts to borrow, lists, API key, links) | 7 |
| One team against another | 4 |
| Admin screens: users, credits, coupons, plans, models, routing, providers, moderation, audit | 17 |
| History, favourites, projects, billing details, credits, data export and deletion | 13 |
| 25 customer and 14 admin pages at 390 px and 1366 px (78 page loads) | 5 |

The sign-in, role and session checks ran before the later fixes; the sign-in code did not change
after them. The admin and the two access groups last ran just before a one-line layout change to the
studio page. All other groups passed on the final build.

**How far "real" goes.** These steps were arranged by hand and are not what a customer does:

- `super_admin` was set directly in the database; there is no screen that creates one.
- Expiry of uploads and of the access cookie was forced instead of waited for.
- History, favourites and project checks used stand-in results written into the database and
  labelled "SEEDED TEST RESULT, not generated". They were removed afterwards.
- Permission checks, and some setup, were requests sent from the signed-in page rather than clicks.

**Database.** The upgraded local `ai` schema is identical to a fresh build of migrations 001-017:
61 tables, 105 foreign keys (all validated), 130 indexes, no orphaned or cross-workspace rows, and
the ledger agrees with the wallets. Two unused older tables have no primary key. No new migration
was needed for the fixes below.

**Automated tests** (stand-ins for providers, Razorpay and sign-in tokens): ai-service 336 tests in
18 suites, auth-sdk 2, web app 2. All pass. Type check clean, lint 0 errors, architecture check 0
violations.

### Found and fixed in this pass

| Problem | Regression test |
|---|---|
| A result deleted from history kept its file for ever; a deleted upload stayed downloadable until the worker ran | `deletion.test.js` |
| Two tabs renewing the session at once signed the customer out (shared sign-in code, all sites using it) | auth-sdk `refresh-lock.test.mjs` |
| Deleting a brand left its saved prompts, and posts and workflows that named it could not be saved | `social.test.js` |
| A cancelled workflow run still offered "Approve and continue" | `workflows.test.js` |
| "Your name in teams" was always blank, so Save erased it | `workspaces.test.js` |
| Team activity showed codes such as `workflow.run` | none (wording) |
| A viewer of a shared project was shown Delete and Remove buttons | `workspaces.test.js` |
| "Delete my data" ended on the sign-in screen with no confirmation | none (browser only) |
| Granting credits and creating a coupon crashed after saving, inviting a second grant | web `event-after-await.test.mjs` |
| The 3D studio page was twice the width of a phone screen | none (browser only) |

### Not verified

Real email delivery, Google sign-in, any AI generation, payments, social publishing, S3, the
malware scanner, the production server, Safari, Firefox, a physical phone, and the owner's own
account. The Docker images were not rebuilt after these fixes. No load test with real work.

### Seen once and not explained

- (Explained since) Now and then one test saw a 401 or 404, because another program on the laptop
  held the same port and answered it. Test requests now go over `::1`.
- One browser run of the team checks stalled on the shared-content step and did not do so again.
  Other stalls coincided with another build overloading the laptop.

## Known gaps

- One account per platform on a post.
- Long-video highlights are not detected; captions are not burned into video.
- No AI video-editing models.
- No single sign-on, referrals, blog or other languages; marketing pages do not describe the newer
  features.
- Dollar sales are not in the rupee revenue totals; no dollar subscriptions.
- Removing a staff role takes effect when the person's session next renews (up to 15 minutes).
- The Docker images have not been rebuilt since these changes.

## Decisions needed from the owner

1. Credit allotments and pack prices (current figures are proposals).
2. Provider accounts and written permission; whether Kling launches.
3. Razorpay account, keys, plans; `SELLER_GSTIN`.
4. Lawyer review: terms, privacy, the erasure fingerprint, team content after erasure.
5. Support inbox.
6. Limits chosen without you: upload 2 GB per 30 days and 5 GB stored; API files expire in 7 days;
   50 team members; 5 teams per owner; invitations last 7 days.
7. Which customer comes first (see the competitive analysis).
