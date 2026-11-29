# Baalvion AI — development status

Last updated 2026-11-29. Branch `feat/ai-baalvion-platform`, local only (not pushed, not deployed).

**Owner rule:** nothing goes live, frontend or backend, until the whole platform is complete to
production standard. Design bar: fal.ai-level, a funded AI company, not a template.

## Design system (v2, 2026-11-29)

Rebuilt after owner review. Paper/ink ground, ember (#FF5A1F) action colour, ultramarine (#3A2BFF)
block colour; square geometry, dotted rules, mono labels; Inter Tight display at very tight tracking.
Fonts are self-hosted from npm (no build-time dependency on Google Fonts). All imagery is drawn in
code (`components/art`): an animated pixel field and one illustration family per medium, seeded per
model. None of it is presented as AI output. New: per-model pages (`/models/[id]`) with inputs table
and cURL/JS/Python examples; filterable model gallery; Products mega-menu; split-screen auth.

## Verified working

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

- **fal.ai**: no `FAL_KEY` on this machine, so no real generation has run. Endpoint ids, inputs and
  prices come from fal's docs, OpenAPI schemas and llms.txt (read 2026-11-29). First live call per
  model is on the go-live checklist in README.md.
- **fal webhooks**: ED25519 verification is unit-tested with generated keys, not a real delivery.
- **Razorpay**: Orders, payment verify/capture, Subscriptions, cancel, refunds and webhooks are coded
  to Razorpay's documented API but never called with real (or sandbox) keys.

## Roadmap to production-complete

Ordered. **[owner]** marks items blocked on a decision, an account or a key.

1. **Real imagery.** A showcase: admin features real outputs, the homepage and model pages show
   them. Needs real generations, so it follows the fal key **[owner]**.
2. **Studio v2.** Side-by-side compare, prompt history, in-browser 3D viewer, mask painter for
   inpainting, drag-and-drop between media, keyboard shortcuts.
3. **Email.** Generation-finished and receipt emails via notification-service; welcome sequence.
4. **Payments complete.** Razorpay sandbox end to end **[owner]**, GST tax invoices (PDF),
   international payments provider **[owner]**, payment-spine (`recordPayment`) integration.
5. **Accounts.** Google sign-in (gateway route), teams/organisations with shared credits and roles.
6. **Growth.** Referral programme (table exists), affiliate tracking, blog and changelog (CMS-backed),
   localised pricing pages.
7. **Trust and operations.** Sentry, PostHog with a consent banner, malware scanning of uploads,
   Redis rate limits, status page, backups, load test of the worker, Lighthouse 90+ on every page.
8. **Content and legal.** Counsel-reviewed Terms/Privacy **[owner]**, refund policy, acceptable-use
   policy, DMCA/takedown process, cookie policy.
9. **Deploy.** Containers, Caddy routes, S3 bucket, secrets, DNS, then go-live **[owner approval]**.

## Not built yet

- Payments into the group payment spine: register `ai` in `@baalvion/sites` (rails: razorpay) and
  call `recordPayment()` so payments show in the admin console's "All properties" view. Blocked on
  the same `legalEntity` question as the other sites.
- International payments (PayPal adapter exists elsewhere in the repo but does not support INR).
- GST-compliant invoices (payment history exists; tax invoices do not).
- Google sign-in (the gateway has no Google route; no button is shown).
- In-browser 3D viewer (GLB is downloadable), a mask painter for inpainting (a mask image must be
  uploaded today), and music generation (no licensed provider chosen).
- Homepage example gallery and testimonials (left out: there are no real generations or customers yet).
- Sentry, PostHog, malware scanning of uploads, blog, affiliate/referral flows (a `referrals` table
  exists, nothing uses it), organisation/team UI (tables exist).
- Redis-backed API-key rate limiting (current limiter is per process; fine for one instance).

## Decisions needed from the owner

1. **Credit allotments and pack prices.** Plan prices are from the brief (₹0/499/1,499/4,999). Credits
   per plan (30/600/2,000/7,000) and packs (500 for ₹299, 2,000 for ₹999, 6,000 for ₹2,699) are
   proposals at $0.005 of provider cost per credit. All are editable in Admin -> Plans.
2. **fal account and key**, and whether Kling (conflicting published price) should launch.
3. **Razorpay**: account, keys, and one plan per paid tier.
4. **Legal pages**: drafted and marked "Draft for review"; they need counsel before launch.
5. **Support inbox**: the contact form uses the platform intake, which delivers to
   `support.integration@baalvion.com` (support) and `onboarding@baalvion.com` (everything else).
   Confirm these are monitored, or name a Baalvion AI inbox.
6. **Stable Audio**: its licence has a revenue threshold; it stays off until reviewed.
