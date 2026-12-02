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

1. Database: apply migrations 011–018 (schema `brand`) to the production brand-connector database; take a backup first.
2. admin.baalvion.com vault (CMS Integrations & Keys): Razorpay for site `research` (live keys + webhook secret), Razorpay for site `ai` if used, Anthropic key (category ai / provider anthropic).
3. Razorpay dashboard: create the Creator and Agency plans, put their ids in `RESEARCH_RAZORPAY_PLAN_CREATOR` / `_AGENCY`; add webhook `https://research.baalvion.com/api/research/billing/webhook` (path via the site proxy; confirm the rewrite) with events subscription.activated, charged, cancelled, completed, halted, expired.
4. Service settings: `YOUTUBE_API_KEY` (server key, restricted by IP), `RESEARCH_TOKEN_KEY` (64 hex, keep a copy in the credentials folder), `RESEARCH_SITE_URL`, `RESEARCH_PUBLIC_DAILY_QUOTA`, `RESEARCH_AUTO=true` only when ready for scheduled refreshes.
5. auth-service: `FRONTEND_URL_RESEARCH`, `OAUTH_GATEWAY_APP_ORIGINS` includes research.baalvion.com, SES sender verified, mail links not logged (`MAIL_DEV_LOG_LINKS` off).
6. Site: build with `AUTH_PROXY_TARGET`; DNS and TLS for research.baalvion.com; security headers already in `next.config.ts`.
7. Google console: redirect URIs `https://research.baalvion.com/auth-bff/...` (sign-in) and `https://research.baalvion.com/api/connect/google/callback` (channel connection); submit verification (owner-managed, external wait).
8. Registry: change the `research` site status from `not_live` to live in `Backend/packages/sites/src/registry.ts`.
9. Smoke test on production: sign up with a real mailbox, verification email arrives, search one keyword, save it, Razorpay **test** order first, then one real small payment and refund.
10. Extension: `node scripts/pack.mjs`, zip `dist-store/`, upload to Chrome Web Store (owner's developer account; review is an external wait).

## 4. Not tested against the real thing (honest list)

- Real SES email delivery; real Google OAuth round trip (needs the redirect URI above); real YouTube Studio page layout; Anthropic live calls (waiting for a key: `node scripts/ai-live-check.cjs`); Razorpay **subscriptions** and webhooks live (orders were verified live in test mode).
- Load behaviour under real traffic: use the load script on a staging copy.
