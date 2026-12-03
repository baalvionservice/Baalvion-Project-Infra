# Research platform: launch checklist and validation (phases 6–9)

Status: everything below marked **built** is implemented and tested locally. Nothing is deployed. Going live needs the owner's explicit "go A / go B".

## 1. What phases 6–8 added (built, tested)

| Area | What | Test |
|---|---|---|
| Plans | Free / Creator / Agency limits (saved, tracked, connected, AI credits, fresh searches per hour) enforced from one place (`service/researchPlans.js`) | `e2e/research-plans.js` |
| Billing | Razorpay subscriptions through hosted page; plan changes **only** on a signed webhook; duplicate events ignored; cancel at period end; expired period = Free | stand-in Razorpay in e2e |
| Staff | list users, set plan, suspend / reinstate (audited) | e2e |
| Suspension | suspended account blocked on every research feature | e2e |
| Privacy | "Download my data" export (no tokens); erase already existed | e2e |
| Ops | `GET /media/staff/research/health` (quota, counts, AI cost this month, paid plans, which services are on) | e2e |
| Extension 0.2 | Studio title check (local only), save-to-account link, store pack script | `node --test` (6) |
| Load | `scripts/research-load-check.cjs` | manual |

Deliberate deviation to confirm: AI credits are a **separate ledger** (`media_research_ai_usage`), not the ai.baalvion.com wallet. Say if you want them merged later.

## 2. How the opportunity score is validated (protocol, not yet run)

The score is a heuristic from real search results (small channels winning, view spread, freshness). No one outside YouTube can prove it predicts success, so we measure it:

1. Pick 50 keywords across 5 niches. Record the score and today's date.
2. Have creators (or us) publish or track videos on high-score and low-score keywords, 20+ each.
3. After 28 days compare median views per video for the high-score group vs the low-score group.
4. If high-score keywords do not beat low-score ones clearly, change the weights (documented in `researchExplorer.js`) and repeat.
5. Publish the result on /methodology only if it is real. Until then the site says "a guide, not a guarantee" (it does).

## 3. Go-live checklist (phase 9, NOT performed)

Needs the owner's permission first. In order:

1. Database: apply migrations 011–028 (schema `brand`) to the production brand-connector database; take a backup first.
2. admin.baalvion.com vault (CMS Integrations & Keys): Razorpay for site `research` (live keys + webhook secret), Razorpay for site `ai` if used, Anthropic key (category ai / provider anthropic).
3. Razorpay dashboard: switch on Subscriptions; add the webhook `https://research.baalvion.com/api/research/billing/webhook` with events subscription.activated, charged, updated, pending, halted, cancelled, completed, expired, resumed and payment.failed. Plans are no longer created by hand: staff set prices in the catalog and Baalvion creates the Razorpay plan (see SUBSCRIPTIONS_AND_BILLING.md). The old RESEARCH_RAZORPAY_PLAN_CREATOR / _AGENCY variables still work for monthly checkout of those two plans if no price is set.
4. Service settings: `YOUTUBE_API_KEY` (server key, restricted by IP), `RESEARCH_TOKEN_KEY` (64 hex, keep a copy in the credentials folder), `RESEARCH_SITE_URL`, `RESEARCH_PUBLIC_DAILY_QUOTA`, `RESEARCH_AUTO=true` only when ready for scheduled refreshes.
5. auth-service: `FRONTEND_URL_RESEARCH`, `OAUTH_GATEWAY_APP_ORIGINS` includes research.baalvion.com, SES sender verified, mail links not logged (`MAIL_DEV_LOG_LINKS` off).
6. Site: build with `AUTH_PROXY_TARGET`; DNS and TLS for research.baalvion.com; security headers already in `next.config.ts`.
7. Google console: redirect URIs `https://research.baalvion.com/auth-bff/...` (sign-in) and `https://research.baalvion.com/api/connect/google/callback` (channel connection); submit verification (owner-managed, external wait).
8. Registry: change the `research` site status from `not_live` to live in `Backend/packages/sites/src/registry.ts`.
9. Smoke test on production: sign up with a real mailbox, verification email arrives, search one keyword, save it, Razorpay **test** order first, then one real small payment and refund.
10. Extension: `node scripts/pack.mjs`, zip `dist-store/`, upload to Chrome Web Store (owner's developer account; review is an external wait).

## 3b. Before-launch verification: what a real business still needs

Six areas. For each: what is true today, what is missing, and how to verify it before the owner says "go". Nothing here has been performed against production.

| # | Area | Today | Still missing | Verify by | Lead time |
|---|---|---|---|---|---|
| 1 | **Google approvals** | "Connect YouTube" works locally against a stand-in. Scopes requested are read-only. | (a) Google OAuth app **verification** for the YouTube Analytics read scopes (consent screen, privacy policy URL, scope justification, demo video). (b) **YouTube API Services compliance review** to raise the daily quota above the default 10,000 units. | Verification status "Verified" in Google Cloud console; quota shown in the console after approval; a real account that is not a test user can connect a channel. | **Weeks, external.** Apply first, before any other launch step. |
| 2 | **Fresh data** | Tracked channels are snapshotted hourly by `service/researchJobs.js` when `RESEARCH_AUTO=true`, only while the day's allowance lasts. Growth and "subs gained" are computed from our own stored snapshots. | (a) Confirm the job runs once a day per channel at the expected quota cost (about 3 units per channel). (b) **"Last updated" label on every public-data number**: built (dashboard competitors, tracked channels, Compare, Topic gap, explorer; stale after 3 days is marked "out of date"); check the wording on staging. (c) The quota ceiling: the real limit on how many channels and searches we can serve. | Run with `RESEARCH_AUTO=true` on staging for 3 days: every tracked channel has one new snapshot a day, `GET /media/staff/research/health` shows quota used under budget, a competitor's growth figure appears after the second snapshot. | 3 days of staging + quota approval (item 1). |
| 3 | **Live payments** | Orders verified live in test mode. Subscriptions, webhook handling, plan changes, failures and grace days are tested against a stand-in Razorpay (`e2e/research-billing.js`). | Razorpay **test-mode** run of the real subscription flow to confirm the payload assumptions listed in SUBSCRIPTIONS_AND_BILLING.md; then live keys, then one real small payment and a refund. Razorpay Offers for discount coupons are created by hand. **Prepared 2026-12-02, not yet run against real Razorpay:** `scripts/razorpay-test-mode-check.cjs` (refuses live keys; creates test plans and an unpaid test subscription through the app's own code; sends a signed copy of all ten events to a local instance; PASS/FAIL/MANUAL per assumption; run against a stand-in it gave 24 PASS, 0 FAIL, 2 MANUAL, and a wrong webhook secret gave FAIL, which proves only that the script works) and the step-by-step [RAZORPAY_TEST_MODE_RUNBOOK.md](RAZORPAY_TEST_MODE_RUNBOOK.md) (dashboard set-up, 8 scenarios with expected results, live-switch checklist, sign-off table). Owner inputs: [OWNER_ACTIONS.md](OWNER_ACTIONS.md) I2, I3, I7. | Test-mode: subscribe, renew, fail a payment, cancel, change plan, all via the real webhook with a valid signature; plan changes only after the webhook. Live: one real payment and refund. | 1–2 days test mode; live activation depends on Razorpay account approval. |
| 4 | **Security, speed, monitoring** | **Reviewed locally** ([SECURITY_REVIEW.md](SECURITY_REVIEW.md)): every route probed for auth (118 account, 5 extension, 48 staff), 50+ cross-user attempts all refused (`e2e/research-idor.js`, `e2e/research-security.js`), injection/SSRF/CORS/headers/token storage read, one real finding fixed (open redirect in login `next`). Load: 476 req/s, p95 under 180 ms, 0 errors on a seeded 800k-row copy (local numbers). Migrations 001 to 030 applied in order, 019 to 030 down and up again with an identical schema; backup and restore drill matched all 104 tables ([MONITORING_AND_RUNBOOK.md](MONITORING_AND_RUNBOOK.md)). Staff health page now covers quota, job health, payment outcomes and request errors. | Open findings in SECURITY_REVIEW.md: erase keeps payment/grant/referral rows (needs a policy decision), OAuth state not browser-bound, express body-parser and zod advisories, `@baalvion/telemetry` advisories (platform owner). **Not done:** independent penetration test; auth service and gateway not reviewed; load test and migration rehearsal on **staging with production-shaped data**; alerts are proposals only, none configured; restore at production size and point-in-time recovery unproven. | The open findings fixed or accepted in writing; both security scripts and `scripts/research-load-signed-in.cjs` re-run on staging with production config; a restore from the real backup tool; migrations applied to a copy of production without error; alerts firing in a test. **Prepared 2026-12-02, not running anywhere:** [STAGING_PLAN.md](STAGING_PLAN.md) (options, what gets deployed, order of work, 3-day soak with pass criteria and a daily record table), `.env.staging.example` (every variable the product needs: purpose, required or not, source), `scripts/research-health-probe.cjs` with 15 unit tests (site, service and staff-health checks, exit codes 0/1/2/3; exercised locally only), and alert rules as data in [alerts/research-alert-rules.yml](alerts/research-alert-rules.yml) (14 alerts; owners and delivery channel are OWNER_INPUT). Owner inputs: OWNER_ACTIONS.md I1, I4, I5, I6. | 1–2 weeks (mostly staging work and the findings). |
| 5 | **Trust and support** | Pages exist: privacy, terms, FAQ, methodology, about. Account data export and erase are built. **Help center built locally** (/help: 8 guides written from the code, honest limits page, contact page that says plainly when no support mailbox is set; see I18N.md). | **Help center content reviewed** by someone who knows the product; set `SITE_SUPPORT_EMAIL` to a **monitored mailbox**; decide the Account page erase-button label (it removes far more than keywords); the privacy policy and terms reviewed by a lawyer against what the product now does (payments, AI, YouTube data, extension); **legal review of the risk-check wording and invoice layout/tax labels**; retention policy for payment records and enquiry emails; YouTube API Terms required notices (Google privacy policy link, how users revoke access). | Lawyer sign-off recorded; every footer link resolves; a test message to the support address gets a reply; the policy text matches the real data we store. | 1–3 weeks (legal review is the long pole). |
| 6 | **Languages and regional pricing** | Prices are per currency from the catalog (INR, USD); money formatting is per currency. UI is English plus a **machine-made Hindi draft for core paths** (nav, dashboard heading, sign-in, onboarding, pricing, errors); language switch, cookie, Intl formats and currency picker with fallback built locally (I18N.md). | **Native-speaker review of Hindi (not done, not reviewed)**; decision on further launch languages; real regional price points in the catalog (today only INR and USD, and some plans have only INR); locale date/number formats, localized help content. | Each launch language reviewed by a native speaker; prices visible in the buyer's currency; no untranslated strings on core paths. | Phase 10 work, then review. |

**Order of work.** Start item 1 (external approvals) and item 5 (legal) immediately because they wait on other people. Build the missing parts of item 2 and Phase 10 in parallel. Run items 3 and 4 on staging last, then the go-live checklist in section 3.

**Rule for sign-off.** An item is only "verified" when the "Verify by" column has been done and the result written down here with the date. Until then it stays open.

## 3c. Signed-in dashboard (built, tested locally)

| Feature | Where | Test |
|---|---|---|
| Dashboard read: keyword scores and trends, channel views/subscribers/watch hours with previous-period change, deals per currency, content stages, insights, activity; filters by region and by connected channel | `controller/mediaResearchDashboardController.js` | `e2e/research-dashboard.js`, `e2e/research-share.js` |
| After-sign-up questions (role, experience, focus, channel profile; skippable) and plan suggestion by plain rules | migration 025, `mediaResearchProfileController.js`, page `/welcome` | `e2e/research-profile.js` |
| Read-only share links: random token (hash stored), 7/30/90 days, max 5 active, revocable, reduced view with no email, money, deals, usage or plan | migration 026, `mediaResearchShareController.js`, page `/shared/[token]` | `e2e/research-share.js` |
| Send feedback (10 a day per person); staff read it in the console, Feedback tab | migration 026, media-admin `ResearchControl.tsx` | `e2e/research-share.js` (API); console tab type-checked only |
| "Preparing your dashboard" state with real steps (profile, channel connected, first sync, keywords scored); refreshes every 15 s | `Dashboard.tsx` | browser check |
| Competitors panel (you plus tracked channels, public numbers) and Improvements set-up cards | `Dashboard.tsx` | browser check |
| **Rank tracking**: position (1-50, or not in the first 50) of a video or channel in YouTube search for a keyword, one point per day; shared search per keyword (100 units, counted against the daily allowance), daily job before niche scans, "Check now" at most every 6 h per keyword, plan limit (Free 3, Creator 20, Agency 100; not yet staff-editable in the catalog), erase and export | migration 027, `service/researchRank.js`, `mediaResearchRankController.js`, page `/rank` | `e2e/research-rank.js` (against a pretend YouTube), `test/researchRank.test.js`; browser check on desktop and 390 px; real YouTube not tried |
| **Competitor daily change**: views and subscribers added per day between our own daily checks of a tracked channel (public counters, not traffic analytics) | `components/Tools2.tsx` (Compare, Open a channel) | browser check with sample snapshots |
| Keyword tracking (opportunity score per day, 30-365 days) and Topic gap (tags tracked competitors use that you have not saved); no YouTube quota used | migration-free; controller mediaResearchToolsController.js, pages /tracking and /gap | e2e/research-tools.js |
| Projects: one own channel (connected or tracked) + saved keywords + tracked competitors + workspace, with KPIs from stored numbers; plan limit (Free 2, Creator 10, Agency 50) | migration 028, `mediaResearchProjectController.js`, page `/projects` | `e2e/research-projects.js`; browser check (desktop, 390 px) |
| Channel audit of your own connected channel: rules over stored YouTube Analytics days (views, subscribers, watch time per view, churn) plus upload cadence and Shorts mix only when a public snapshot exists | `mediaResearchAuditController.js`, page `/audit` | `e2e/research-projects.js`, `test/researchAudit.test.js`; browser check |
| Level-up structure: icon rail with flyout menus (YouTube SEO, Create, Grow, Reports, Apps, Account), "Go to tool" search (/ or Ctrl+K), My reports (templates, builder from real-data widgets, saved in DB, CSV and print), App Center (real modules only), Strategy builder (rule-based topic clusters), Top videos, honest "What YouTube data cannot show" page | migration 030, `mediaResearchReportController.js`, `lib/tools.ts` (the one list of pages), pages /reports /apps /strategy /top-videos /not-available | `e2e/research-reports.js`; browser-checked desktop and 390 px with seeded data. No scheduled report email (not built). |

Not done, by design: search volume and competitor traffic (YouTube does not publish them); single-consent "Sign in with YouTube + analytics" (design note and decision needed: `YOUTUBE_SINGLE_CONSENT.md`; auth was not changed). Share links are read-only snapshots, not live collaboration. Migrations 019–028 must be applied in order, with a backup, before any deploy. Mobile layout was checked at 390 px for the dashboard only.

## 3d. Paid data and APIs (owner decision)

Decision recorded 2026-12-02: the owner will purchase any API or data source the product needs. Cost is not a reason to drop a feature. Nothing is purchased or wired yet.

| Need | Source options | Status |
|---|---|---|
| Keyword search volume | Paid provider (for example DataForSEO or similar) or Google Ads Keyword Planner (needs Ads account and developer token; Google web search, not YouTube) | Not chosen; owner to pick and supply a key |
| Higher YouTube quota | YouTube API Services compliance audit (free but slow) | Not started |
| Own-channel search terms | YouTube Analytics API traffic-source search terms (real, own channel only) | To check in the connection sync |
| AI features | Anthropic key | Waiting for key |

Rules that stay: every purchased figure is labelled with its source and as an estimate where it is one, never shown as YouTube own data; keys live in the admin vault, never in the repo; we record the monthly cost per provider here before launch.

## 3e. Browser verification (2026-12-02, local, Chrome and Edge)

Run on a private copy of the stack (own database, backend, sites and stand-in sign-in and payments) with seeded sample data. Nothing touched production.

| Area | Result | How it is kept checked |
|---|---|---|
| 24 signed-in pages, English and Hindi, desktop and 390 px | No sideways scroll, no console errors, no stuck loading states; Hindi sets `lang="hi"` and untranslated parts fall back to English | `ui-tests/a11y-and-keyboard.spec.cjs` |
| Accessibility (axe-core, WCAG 2.0/2.1/2.2 A and AA plus best practice) on 13 pages | 0 violations after fixes (footer heading order, link underline, empty table headers, pricing heading, Upgrade button contrast 3.2:1 to above 4.5:1) | same spec |
| Keyboard only | Skip link first, every Tab stop shows a focus ring, "Go to tool" opens with `/` and Ctrl+K, rail flyout takes focus and Esc returns it, Share and Feedback dialogs trap Tab and return focus to the opener | same spec |
| Rank widget in My reports, rank page | Seeded positions render (including "Not in top 50") | manual browser run |
| Topic gap, Compare (growth chart, audit, freshness labels), Top videos, Strategy | Render with data | `dashboard.spec.cjs` and manual run |
| CSV downloads (report, keywords, tracked channels, strategy) | Real files with the expected header and rows | manual run |
| Print and PDF | Found and fixed: every page except an invoice printed **blank** (an old invoice rule hid the whole page). Now only pages that contain an invoice use it | spec "printing a page prints its content" |
| Share link and feedback | Signed-out view shows data, no email/plan/money, `noindex` and no-referrer, bad token shows not found; feedback is accepted | manual run |
| Plan picker and public pricing in INR, USD and a currency with no price | Prices come from the catalog; nothing is converted; plans without a price in the chosen currency are named in a note | spec "plan picker explains..." |
| Staff console (media-admin) | All 9 Research platform tabs load; 38 API calls all 2xx; **no response contains a creator's connected-channel daily numbers or tokens** (People shows only counts) | manual run |
| Phone (390 px) | Flyout fits the screen, Go-to-tool dialog fits, tap targets raised to at least 24 px except checkboxes inside labels | spec "phone width" |
| Public header | Found and fixed: at 1300 px the Sign up button ran 48 px off the screen; now fits from 1201 px up and uses the menu button below | spec "public header fits..." |
| Browser extension (real Edge window, stand-in YouTube pages, local site) | Chip shows the searched keyword; nothing is sent before the click; only the keyword reaches the API; connect with a code; save to account; keyword appears on the website; disconnect revokes the token; Studio panel fills the keyword from the title | `Frontend/research-extension/scripts/e2e-local-panel.cjs` with `scripts/fake-youtube-api.cjs` |

Still not verified: Safari and Firefox, a real screen reader, the extension on the real YouTube and in branded Chrome, and Hindi on pages that are not translated (they show English by design). The owner steps are in `OWNER_ACTIONS.md`, section J.

## 4. Not tested against the real thing (honest list)

- Real SES email delivery; real Google OAuth round trip (needs the redirect URI above); real YouTube Studio page layout; Anthropic live calls (waiting for a key: `node scripts/ai-live-check.cjs`); Razorpay **subscriptions** and webhooks live (orders were verified live in test mode).
- Load behaviour under real traffic: use the load script on a staging copy.
