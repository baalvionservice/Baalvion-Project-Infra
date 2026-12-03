# Baalvion Research: system audit, vidIQ gap analysis and master backlog

Written 1 December 2026. Everything below was checked against the code and real runs, not recalled. "Verified" means run against real YouTube data
or a real browser; "tested (stand-in)" means automated tests with a pretend YouTube; "not run" means coded or planned but never exercised.

## 1. What exists today (audit)

| System | Where | Status |
|---|---|---|
| Keyword explorer (ranking, opportunity score, tags, hashtags, posting times, country, language) | `brand-connector-service` `service/researchExplorer.js` | Complete. **Verified** with real YouTube data. Score is our own heuristic: **not validated against outcomes** |
| Trending by country and category | same | Complete. **Verified** |
| Quota guard, saved answers (24 h / 1 h), per-address limits, 30-day deletion | `service/research.js`, `mediaPublicResearchController` | Complete, tested (stand-in) |
| Public website (home, explorer, trending, pricing, FAQ, methodology, terms, privacy) | `Frontend/research.baalvion.com` | Complete and **verified** on real data, desktop and phone. Legal text needs a lawyer; not deployed |
| Waiting list | public API + table | Complete, tested (stand-in) |
| Browser extension (panel on YouTube and Studio, search chip, Studio title prefill) | `Frontend/research-extension` | MVP complete. **Verified** on a real YouTube search page; Studio only on a stand-in page. Not published; no sign-in |
| Tracked channels, snapshots, content map, revenue *estimates*, niche scans, phrase suggestions | admin panel "Channel research" + backend | Complete for **staff only**. Tested (stand-in) and one real run. Not offered to customers |
| Own-channel analytics (views, watch time, revenue) | `06_Tools/youtube/analytics.mjs` (local dashboard) | Coded, tested (stand-in), **never run live**: needs Google sign-in verification. Local tool only |
| Script / idea agents (research, fact check, write, package, suggest ideas, story pipeline) | `06_Tools/youtube/agents` | Coded, tested with **simulated answers only**. No live AI call has ever run. Local tool only |
| Sign-in and accounts | `identity/auth-service` (shared; also used by ai.baalvion.com) | Exists: register, login, refresh, email verification, MFA, Google sign-in (stand-in). Research site did not use it yet |
| Credits wallet, ledger, teams, projects, history | `ecosystem/ai-service` (live at ai.baalvion.com since 1 Dec) | Exists. **Reuse it; do not build another.** Not connected to research features |
| Payments | `ai-service/billing` (Razorpay, PayPal); `brand-connector` `billingController` (plans, subscribe, invoices, **no payment gateway**) | Coded, **never called, not even in test mode** |
| AI gateway | `ai-service` (fal, Replicate, Runware: image and video) | No text model connected. **No AI provider has ever been called with real credentials** |
| Staff administration, roles, audit log, backups, restore test | admin panel | Complete for the media business; research roles added |
| Production calendar and board | admin panel production module | Complete for the company's own videos; not a customer planner |

### Technical debt and scale risks
- **YouTube allowance** (10,000 units/day free): about 98 brand-new keywords a day for everyone. The biggest launch risk. Needs a Google quota extension or a data provider.
- **Single-process in-memory limiter** for fresh searches: fine for one instance, approximate with several. Needs Redis when scaled.
- **Background jobs** are one hourly timer with a database lock. Fine now; needs a real queue before AI jobs and many users.
- **Studio selectors** will break when YouTube changes Studio: needs monitoring and a quick-release path.
- **Score never validated.** Until tested on real outcomes it is a rule of thumb.
- **History retention vs YouTube terms:** tracked-channel snapshots keep history beyond 30 days; review before showing it to customers.
- **No metrics, alerts or uptime monitoring** for the research service yet.

## 2. Gap against vidIQ

| # | Capability | Status now | Remaining | Depends on |
|---|---|---|---|---|
| 1 | Keyword research and intelligence | **Partial.** Ranking, tags, hashtags, times, trending done | Related keywords; demand over time from our own saved history. **YouTube gives no search volume: we will never show a made-up one** | Accounts (history) |
| 2 | Opportunity score | **Built, not validated** | Backtest against real outcomes; publish the result | Own channels data, OAuth |
| 3 | Competitor tracking | **Staff-only** | Customer-facing tracked channels, limits per plan | Accounts |
| 4 | Outlier / viral discovery | **Partial.** "Views vs channel size" exists | A feed of outliers per niche and country | Accounts, scans |
| 5 | Channel analytics | **Local tool only, never live** | Google OAuth, verified app, per-user storage, dashboards | Google verification |
| 6 | AI Creator Coach | **Missing** | Coach over real channel data, with credit accounting | #5, a text model, credits |
| 7 | Channel audit | **Missing** | Audit rules over real channel data | #5 |
| 8 | Video SEO optimisation | **Partial.** Tags/hashtags for a keyword | Per-video SEO check inside Studio | #5, extension sign-in |
| 9 | Title and description generation | **Missing** (agents exist locally, simulated only) | Production text generation | A text model, credits |
| 10 | Thumbnail analysis and generation | **Missing** | Analysis; generation via the existing image gateway | Provider keys, credits |
| 11 | Daily video ideas | **Partial.** Idea agent exists locally, simulated | Personalised ideas from saved keywords and channel data | Accounts, #5, a text model |
| 12 | Content planning and calendar | **Staff-only** | Customer planner | Accounts |
| 13 | Browser extension | **MVP** | Sign-in, saved keywords, store publishing, more panels | Accounts, store account |
| 14 | Studio integration | **Panel only; real Studio untested** | Real-Studio testing, per-video panels | Real Studio access |
| 15 | AI scripts and production | **Local tool, simulated** | Productise through the AI gateway | A text model, credits |
| 16 | Multi-channel management | **Staff-only** | Customer channel list | Accounts, OAuth |
| 17 | Agency and teams | **Staff roles; AI platform teams exist** | Teams in research | Accounts, ai-service teams |
| 18 | Subscriptions and billing | **Coded, never called** | Wire plans to research; live payment test | Payment credentials |
| 19 | AI credits and usage | **Wallet exists (ai-service), unconnected** | Charge research AI features to it; show usage | #18 |
| 20 | Scalability and security | **Partial** | Queue, Redis, monitoring, backups for research data, load tests | Hosting |

## 3. Master backlog

Priority: **L** = launch-critical, **E** = expansion. Status: Done, Partial, Open. "Ext" = external dependency.

| ID | Module | Status | Pri | Needs (backend / frontend / DB / external) | Acceptance |
|---|---|---|---|---|---|
| RS-001 | Accounts for the research site | **Done (milestone 1)**, see caveats below | L | Backend: use existing auth-service; site: sign-up, login, refresh, logout / DB: none (uses auth) / Ext: SMTP for verification emails | A visitor signs up, logs in, stays logged in after reload, logs out; protected routes refuse anonymous calls |
| RS-002 | Saved keywords with history | **Done (milestone 1)** | L | Backend: saved + checks endpoints, per-user limits / site: save, list, re-check, delete / DB: migration 014 | Save from a result, see it in the account, re-check adds a history point, other users cannot see it, erase removes everything |
| RS-003 | Keyword intelligence v2: change over time, related keywords from our own data | Open | L | Backend: trend from saved history, related terms from tags/titles / site: trend badges / DB: uses RS-002 | A saved keyword shows score change; related list is built only from real result data |
| RS-004 | Competitor tracking for customers | Open | L | Backend: per-user tracked channels, plan limits / site: tracker page / DB: per-user tables / reuse snapshot code | A user tracks N channels per plan; data refreshed by jobs within quota |
| RS-005 | Outlier discovery feed | Open | L | Backend: scheduled niche scans, outlier ranking / site: feed / DB: outliers table | Feed per niche and country; every item links to the real video and shows views vs channel size |
| RS-006 | Google OAuth and YouTube Analytics (own channels) | Partial (local tool, never live) | L | Backend: token vault (encrypted), refresh, scopes / site: connect channel / DB: channel connections / **Ext: Google app verification** | A user connects a channel and sees real analytics; revoking deletes tokens |
| RS-007 | Channel analytics dashboards | Open | L | Backend: analytics storage and jobs / site: dashboards / DB: daily metrics / Ext: RS-006 | Real numbers only; unmonetised channels show no revenue, never an estimate |
| RS-008 | Channel audit | Open | E→L | Backend: rules engine over RS-007 data / site: audit report | Each finding cites the data behind it |
| RS-009 | AI gateway text model + credit metering | Open | L (for AI) | Backend: text provider in ai-service, per-call cost accounting against the wallet / DB: ai-service ledger / **Ext: an AI provider key** | Every AI call writes a ledger row with real token cost; calls refused when credits are out |
| RS-010 | AI Creator Coach | Open | E | Backend: coach prompts over real channel data / site: chat / Ext: RS-006, RS-009 | Answers cite the user's own metrics; no invented numbers |
| RS-011 | Video SEO optimiser (titles, descriptions, tags) | Open | L | Backend: generation + checks / site + extension panel / Ext: RS-009 | Suggestions tied to real keyword results |
| RS-012 | Thumbnail intelligence | Open | E | Backend: analysis; generation via image gateway / Ext: provider keys | Analysis labelled as guidance, generation metered |
| RS-013 | Personalised ideas and content calendar | Open | E | Backend: idea jobs from saved keywords and channel data / site: planner / DB: plans | Each idea cites its source data |
| RS-014 | Extension v2: sign-in, saved keywords, per-video SEO, store release | Partial | L | Extension auth flow, panels / Ext: Chrome Web Store account | Published; works logged in; real-Studio tested |
| RS-015 | Billing, subscriptions, plans (Free / Creator / Agency) | Open | L | Backend: plan enforcement using ai-service wallet and billing / site: checkout / Ext: **payment credentials; live test** | A real test payment upgrades a plan and a cancel downgrades it |
| RS-016 | Administration (users, plans, usage, abuse) | Partial (staff panel exists) | L | Admin screens for research users, limits, bans | Staff can see usage and suspend an account; actions audited |
| RS-017 | Multi-channel and agency/team features | Open | E | Teams reuse ai-service teams / site: team pages | Invite, roles, shared lists |
| RS-018 | Validation of the opportunity score | Open | L (for trust) | Experiment on own channels, published method | A written result, whatever it shows |
| RS-019 | Capacity within the free YouTube allowance (**no quota extension for now**, owner decision) | Partial: saved answers, public/team split, per-user limits, **older saved answers served and labelled when new lookups are paused** | L | Backend: pre-warm popular keywords after the daily reset, priority for verified paying users, visible daily capacity / Never use several Google projects to multiply the allowance: it breaks YouTube's terms | Daily capacity never exceeded; busy days degrade to labelled saved answers, not errors |
| RS-020 | Scale and operations: queue, Redis, monitoring, alerts, backups, load test | Partial | L | Hosting | Alerts fire in a drill; restore from backup tested; load test passes target |
| RS-021 | Privacy and compliance: deletion, export, retention, legal review | Partial | L | Erase endpoints, export, lawyer | Deletion verified end to end; legal pages signed off |
| RS-022 | Legal pages and company details | Partial | L | Registered address and governing law, lawyer | Pages final |

## 4. Launch-critical vs later
**Before a public launch:** RS-001, 002, 003, 004, 005, 006/007 (analytics for own channels), 011, 014, 015, 016, 018, 019, 020, 021, 022 and the AI pieces (RS-009) if any AI feature is sold.
**Later:** RS-008 audit depth, RS-010 coach, RS-012 thumbnails, RS-013 planner, RS-017 agency.

## 5. External dependencies (cannot be done locally)
Google OAuth app verification and a quota extension; a Chrome Web Store developer account; an AI provider key; payment credentials (Razorpay/PayPal live and test); an email provider for verification mail; a lawyer; the server release decision.

## 6. Rules followed
No duplicate features; the shared auth-service and the ai-service wallet are reused; nothing estimated is shown as verified YouTube data; nothing is deployed or pushed without authorization.

## 7. Milestone 1 result (accounts and saved keywords)
Done and verified in a real browser against the real shared sign-in service: sign-up (with password and terms checks), log-in, session surviving a reload, log-out, a closed account page for visitors, saving from a result, the account list with score and change, re-check, remove, delete-all, wrong-password refusal. Backend tests prove users cannot see each other's keywords and that a limit and deletion work.
**Caveats / still open:** (1) email verification and the sign-up policy of the *live* sign-in service must be checked; locally sign-up logs in at once. (2) Accounts with two-step sign-in are refused on this site for now. (3) Google sign-in is not wired on this site. (4) The only plan limit so far is 50 saved keywords; real plan limits come with RS-015. (5) Not deployed; needs migrations 011 to 014 and the sign-in forwarding address (`AUTH_PROXY_TARGET`) at build time.

## 8. Milestone 1b (verified email, Google sign-in, capacity design)
**Done and verified in a real browser:** the verification email is sent through the shared sign-in service (Amazon SES in production; in development it prints the link). The research site is now a recognised brand there, so the email says "Verify your Baalvion Research account" and its link returns to the research site. New accounts see a verification notice, can resend the link, and open the link at /verify-email; saving and checking keywords require a verified email (also enforced by the backend). A bad or old link is refused clearly. "Continue with Google" appears only when the sign-in service has Google keys, points at the sign-in start with this site as the return address, and Google failures are explained. A race that bounced new users to the login page was found and fixed.
**Gap found and fixed in the shared sign-in service:** "resend verification" existed in code but had no route, so nobody could request a new link. Added `POST /v1/auth/resend-verification` with a limit of 5 an hour per address, and an answer that never reveals whether an account exists. This changes the shared service, so it reaches every product when it is deployed.
**Capacity (no quota extension):** when new lookups are paused (daily public share used, or a person's hourly limit), an older saved answer (up to 7 days) is served and labelled instead of an error.
**Still needs external credentials:** real SES delivery on the live service (AWS credentials, verified sender, SES out of sandbox: never yet tested with a real recipient), Google sign-in keys and redirect URI, Google verification for YouTube scopes, an AI key, payment keys.

## 9. Milestone 1c (payments: first real check, and central management)
**Razorpay test mode, with the AI platform's own billing code (migrations applied to a local database):** Razorpay accepts the test keys; a real test order for the Rs 299 pack was opened through `startPackCheckout`; the payment was made in Razorpay's real Checkout with a test card through the bank simulator; `confirmPackCheckout` then granted 500 credits exactly once. A forged signature and another user's attempt were refused; confirming twice and a webhook for the same payment credited nothing more; webhook signatures verify and wrong ones fail; a full refund through our admin refund took the credits back. Repeat with `ai-service/scripts/razorpay-test`.
**Central management (admin.baalvion.com, Integrations & Keys):** gateway keys are meant to live in the central vault per website. The order service already read from it; the AI platform's billing read only server settings. Fixed: it now reads Razorpay from the vault (refreshed every minute, so a rotation needs no redeploy) and falls back to server settings if the vault is unavailable (8 tests). The research site is registered in the central site registry as `research` (not live, no payment rail until one is confirmed).
**Not covered:** subscriptions and plans, a webhook delivered by Razorpay itself (needs a public address and the dashboard webhook secret), live mode, the vault against a real running CMS (tested with a stand-in), PayU and Cashfree (supported by the console and order service; not run), the registry's own bundled tests (the build tool is not installed here; its rules were checked directly), and the full AI-platform test suite (its dependencies are not installed here).

## 10. Phase plan (written 2 December 2026)
"Session" = one long working run like the ones so far. Estimates are rough and cover only what is in our control; external waits are listed separately.

| Phase | What | Backlog | Builds in | Needs from the owner | External wait |
|---|---|---|---|---|---|
| 1 (done) | Accounts, saved keywords, verified email, Google sign-in wiring, central payments, first Razorpay test run | RS-001, 002 and parts of 015 | done | | |
| 2 | Keyword intelligence v2: change over time, trend badges, related keywords built only from real result data | RS-003 | 1 session | nothing | none |
| 3 | Competitor tracking for customers (limits per plan) and the outlier feed per niche and country | RS-004, 005 | 2 sessions | nothing | none |
| 4 | Connect a channel with Google, token vault, real analytics storage and dashboards (revenue only when YouTube provides it) | RS-006, 007 | 2 sessions | Search Console, consent screen inputs, demo video | **Google verification review (weeks, theirs)** |
| 5 | AI layer: text model in the AI platform with credit metering, then SEO optimiser, title and description writer, channel audit, Creator Coach | RS-009, 011, 008, 010 | 3 to 4 sessions | **Anthropic API key** | none |
| 6 | Plans and billing: Free, Creator, Agency enforced by limits; Razorpay plans; admin screens for research users, usage and abuse | RS-015, 016 | 2 sessions | Razorpay webhook secret, plan prices, later live keys | Razorpay account approval for live |
| 7 | Extension v2: sign-in, saved keywords, per-video SEO panel, real-Studio testing; store submission | RS-014 | 1 to 2 sessions | Chrome Web Store account (company pays the fee) | Store review (days) |
| 8 | Launch readiness: validate the score on our own channels, monitoring and alerts, backups, load test, privacy export and deletion, legal pages final, media-site trust fixes (MN-2 to MN-8) | RS-018, 020, 021, 022 | 3 sessions | Lawyer review, registered address and governing law, decisions on escrow wording | Lawyer |
| 9 | Deploy: migrations 011 to 014, services, site, extension build, vault entries in admin.baalvion.com | all | 1 session | "go A" or "go B" | none |
| After launch | Thumbnail intelligence, personalised ideas and content calendar, multi-channel and agency teams | RS-012, 013, 017 | 3 sessions | image provider key | none |

**Totals:** about 16 to 19 working sessions of build to reach a launch-ready product (phases 2 to 9), plus about 3 for the after-launch features. The first three build phases (2, 3 and 8's technical parts) are fully in our control.
**The critical external item:** Google's verification can only be submitted for a site that is live on a verified domain. Deploying last would therefore delay phase 4's review. Recommended: deploy the research site early in a limited mode (explorer, trending, privacy and terms; accounts and billing off) just to start the review, and do the full deploy last. This needs the owner's decision.
**Never in scope:** a YouTube quota extension (owner decision), search-volume numbers (YouTube does not provide them), other channels' real revenue.
