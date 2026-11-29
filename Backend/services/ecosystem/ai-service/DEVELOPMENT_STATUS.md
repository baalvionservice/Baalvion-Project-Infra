# Baalvion AI — development status

Last updated 2026-11-29. Branch `fix/ai-service-phase-a-security` (on top of
`feat/ai-multi-provider-gateway`), local only (not pushed, not deployed). Whole-product view:
[PRODUCT_ROADMAP.md](PRODUCT_ROADMAP.md).

**Owner rule:** nothing goes live, frontend or backend, until the whole platform is complete to
production standard. Design bar: fal.ai-level, a funded AI company, not a template.

## Security review and provider permissions (2026-11-29)

Findings, fixes and what is still open: [SECURITY_REVIEW.md](SECURITY_REVIEW.md). Also added:
a separate internal-testing permission, a permission history with restrictions, licence
enforcement for customers, and a fix for sideways scrolling on dashboard and admin pages on
phones. Migration `010`.

Verified: ai-service 153 tests in 8 suites; lint 0 errors; `architecture:check` 0 violations; web
type-check and lint 0 errors; migration 010 applied over the existing local database; Admin ->
Providers rendered in a headless browser **against a stubbed API**; a real outbound webhook
connection to example.com. No production build of the web app was made for this change.

## Multi-provider gateway (2026-11-29)

Decision: ADR docs/adr/0008. Details: [PROVIDER_INTEGRATION_STATUS.md](PROVIDER_INTEGRATION_STATUS.md),
[MODEL_REGISTRY.md](MODEL_REGISTRY.md), [API_DOCUMENTATION.md](API_DOCUMENTATION.md).

| Phase | State |
|---|---|
| Provider records, encrypted credentials, adapter interface | built |
| fal.ai, Replicate, Runware adapters | built; **no real API call yet** |
| Editable model registry (24 seeded models, 4 offered by more than one provider) | built |
| Unified developer API `/api/v1` | built |
| Routing, failover, circuit breaker | built; fastest/balanced need 20 samples each |
| Async jobs, webhooks, idempotency, refunds | built |
| Model explorer with filters and compare | built |
| Admin: providers, models, usage and cost | built |
| Provider verification with real calls | **waiting on owner keys** |
| Written permission to serve customers | **waiting on owner; blocks launch** |
| Production deployment | not started; needs owner go-ahead |

Verified: ai-service 121 tests in 7 suites (providers answered by stand-ins); both web apps
type-check; ai web lint 0 errors (17 advisory warnings); production build (78 pages); browser sweep
of six roles on the local stack with providers and usage screens. The admin.baalvion.com health
fields were type-checked, not re-checked in a browser. `architecture:check` 0 violations.

The public model explorer lists switched-on models that cannot run yet, labelled "Not yet
available". The brief asked to show only configured and enabled ones; with no provider configured
that would be an empty page. Decide before launch.

Gaps:
- `/api/v1` has no upload endpoint; API users can only feed a model a web upload or an earlier output.
- A provider added in the console has no adapter and cannot serve until one is written.
- OpenAI, Google, Runway, Stability, Black Forest Labs, ElevenLabs: not evaluated, not integrated.
- Runware FLUX schnell/dev prices are estimates from its published example runs.

## Design system (v2, 2026-11-29)

Rebuilt after owner review. Paper/ink ground, ember (#FF5A1F) action colour, ultramarine (#3A2BFF)
block colour; square geometry, dotted rules, mono labels; Inter Tight display at very tight tracking.
Fonts are self-hosted from npm (no build-time dependency on Google Fonts). All imagery is drawn in
code (`components/art`): an animated pixel field and one illustration family per medium, seeded per
model. None of it is presented as AI output. New: per-model pages (`/models/[id]`) with inputs table
and cURL/JS/Python examples; filterable model gallery; Products mega-menu; split-screen auth.

## Verified working

The platform as first built, before the gateway (counts below are from that time).

Proven by tests or by running the real local stack (Postgres, Redis, auth-service, auth-gateway,
ai-service, worker, web).

- **Accounts**: register -> sign in -> `/me` through browser, BFF, gateway and service, against the
  real auth-service. Unverified accounts get no credits and cannot generate.
- **Free plan**: 30 credits once per calendar month for verified accounts, expiring at month end.
- **Credit wallet**: reserve / settle / release / expire / revoke; 20 concurrent reservations
  never overdraw; settling twice refunds once; ledger and audit log reject UPDATE/DELETE.
- **Generation pipeline** (fal answered by a stub in tests): queue -> submit -> poll -> copy output
  to storage -> charge actual cost capped at the quote. Provider failure returns credits.
  Idempotency keys return the original job. Users cannot read each other's jobs or files.
- **Pricing**: every enabled model's credit price matches fal's published price at the default basis.
- **Uploads**: type decided from file bytes, not the declared type; dimensions read for pricing.
- **Developer API**: key create / use / revoke, usage log, webhook URLs to private addresses refused.
- **Billing logic** (Razorpay answered by a stub): pack checkout grants credits once across the
  callback and repeated webhooks; bad signatures and amount mismatches grant nothing.
- **Admin**: staff-only access, idempotent audited credit adjustments, pricing an unpriced model.
- **Gateway**: `ai` upstream and three public catalogue paths, checked by the allow-list invariant test.
- **Web**: type-check clean, production build passes (56 routes), zero console errors across 22
  pages signed out and signed in (headless Chromium).

Test totals: ai-service 50, auth-gateway 19, auth-service brand test 10. `architecture:check` 0 violations.

## Built, not yet verified against the real provider

- **fal.ai, Replicate, Runware**: no keys on this machine, so no real generation has run. See
  [PROVIDER_INTEGRATION_STATUS.md](PROVIDER_INTEGRATION_STATUS.md).
- **Provider webhooks**: signature checks are tested with generated keys, not real deliveries.
- **Razorpay**: Orders, payment verify/capture, Subscriptions, cancel, refunds and webhooks are coded
  to Razorpay's documented API but never called with real (or sandbox) keys.

## Admin integration and step 4 (2026-11-29)

Done, tested and committed locally (ADR docs/adr/0007):
- Payments reported to the group payment spine as site `ai`; staff roles granted centrally in
  admin.baalvion.com People (business `ai`: viewer, support, moderator, finance, admin); the People
  screen gained the grant dialog every business was missing; Baalvion AI section and home card in
  the group console.
- Data rights: JSON export (rate limited) and erasure (keeps accounting records, unlinked).
- PDF receipts, gapless per financial year; tax invoices switch on with `SELLER_GSTIN`. Billing
  profile with GSTIN.
- Staff: generation detail page, CSV exports (formula-safe, capped, audited), daily charts.

Verified in a real browser on a production build: 14 user pages, every staff role's pages and
menu, receipt / data-export / CSV downloads, 29 public pages at phone width, and the console's
Baalvion AI section and People grant dialog. Tests: ai-service 71, auth-node 73, admin-service 67,
gateway 19, sites 32, payment spine 85.

Still needs the owner: `SELLER_GSTIN` (and confirmation that prices include 18% GST), fal and
Razorpay keys, counsel review of legal pages, a support inbox. Not built, by decision: email
notifications (needs the user's email exposed to services; Razorpay already emails receipts),
deleting the shared Baalvion login (platform decision), refund state in the payment spine (ADR).
Found elsewhere, not fixed: auth-service mailer tests read the local .env; admin.baalvion.com
cannot run lint (@baalvion/eslint-config undeclared).

## Roadmap to production-complete

Ordered. **[owner]** marks items blocked on a decision, an account or a key.

1. **Real imagery.** A showcase: admin features real outputs, the homepage and model pages show
   them. Needs real generations, so it follows the fal key **[owner]**.
2. **Studio v2.** Side-by-side compare, prompt history, in-browser 3D viewer, mask painter for
   inpainting, drag-and-drop between media, keyboard shortcuts.
3. **Email.** Generation-finished and receipt emails via notification-service; welcome sequence.
4. **Payments complete.** Razorpay sandbox end to end **[owner]**, GSTIN for tax invoices
   **[owner]**, international payments provider **[owner]**.
5. **Accounts.** Google sign-in (gateway route), teams/organisations with shared credits and roles.
6. **Growth.** Referral programme (table exists), affiliate tracking, blog and changelog (CMS-backed),
   localised pricing pages.
7. **Trust and operations.** Sentry, PostHog with a consent banner, malware scanning of uploads,
   status page, backups, load test of the worker, Lighthouse 90+ on every page.
8. **Content and legal.** Counsel-reviewed Terms/Privacy **[owner]**, refund policy, acceptable-use
   policy, DMCA/takedown process, cookie policy.
9. **Deploy.** Containers, Caddy routes, S3 bucket, secrets, DNS, then go-live **[owner approval]**.

## Not built yet

- International payments (PayPal adapter exists elsewhere in the repo but does not support INR).
- GST tax invoices stay off until `SELLER_GSTIN` is set (receipts are issued).
- Google sign-in (the gateway has no Google route; no button is shown).
- In-browser 3D viewer (GLB is downloadable), a mask painter for inpainting (a mask image must be
  uploaded today), and music generation (no licensed provider chosen).
- Homepage example gallery and testimonials (left out: there are no real generations or customers yet).
- Sentry, PostHog, malware scanning of uploads, blog, affiliate/referral flows (a `referrals` table
  exists, nothing uses it), organisation/team UI (tables exist).
- API upload endpoint (see the gateway section). API-key rate limits use Redis when `REDIS_URL` is set.

## Decisions needed from the owner

1. **Credit allotments and pack prices.** Plan prices are from the brief (₹0/499/1,499/4,999). Credits
   per plan (30/600/2,000/7,000) and packs (500 for ₹299, 2,000 for ₹999, 6,000 for ₹2,699) are
   proposals at $0.005 of provider cost per credit. All are editable in Admin -> Plans.
2. **Provider accounts, keys and written permission** (fal first, then Replicate and Runware), and
   whether Kling (conflicting published price) should launch.
3. **Razorpay**: account, keys, and one plan per paid tier.
4. **Legal pages**: drafted and marked "Draft for review"; they need counsel before launch.
5. **Support inbox**: the contact form uses the platform intake, which delivers to
   `support.integration@baalvion.com` (support) and `onboarding@baalvion.com` (everything else).
   Confirm these are monitored, or name a Baalvion AI inbox.
6. **Stable Audio**: its licence has a revenue threshold; it stays off until reviewed.
