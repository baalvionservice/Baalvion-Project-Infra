# ADR-0007: Baalvion AI administration — group console for money and access, product console for operations

- **Status:** Accepted
- **Date:** 2026-11-29
- **Deciders:** Platform owner
- **Tags:** ai-service, admin-service, payments, access

## Context

Baalvion AI (`ai.baalvion.com`, `ai-service`) needs an admin surface for models, providers,
pricing, credits, coupons, refunds, moderation and generation monitoring. The group already runs
`admin.baalvion.com` as the one place for cross-company concerns: every site's payments through
the payment spine, staff access through business grants, and per-site sign-in attribution. The
platform has already decided that panels stay with their products and access is granted centrally
(GTI keeps 173 admin pages next to trade-service). The owner asked for a structure that holds for
five to ten years without rework.

## Decision

We will split administration by kind of data, not by product:

- **Group console (`admin.baalvion.com`)** owns what spans the company:
  - Baalvion AI payments, reported through the payment spine as site `ai` (`@baalvion/sites`).
  - Staff access to Baalvion AI, granted as a business grant (`biz:ai`, roles admin, finance,
    support, moderator), replacing `ai-service`'s local bootstrap.
  - Sign-in attribution (auth-service already brands `ai.baalvion.com` as `ai`).
  - A Baalvion AI summary linking into the product console.
- **Product console (`ai.baalvion.com/admin`)** owns Baalvion AI operations: models and providers,
  plans and packs, credits, coupons, refunds, generations, moderation, settings, audit log.

Payments reach the spine from the worker, not inline: each captured payment is marked unreported
and retried with backoff until the spine accepts it. `recordCapture` is idempotent, so a crash or a
spine outage delays a report and never loses or duplicates one. Spine payment ids are namespaced
`ai:<uuid>` because `pcl.payment_state` is keyed by id across every site.

## Alternatives Considered

- **Everything in admin.baalvion.com** — one URL for staff, but roughly ten new pages and a second
  reader of the `ai` schema, which contract rule C2 forbids, or a large API surface built only for
  the console. Every Baalvion AI change would become a release of the group console.
- **Everything in ai.baalvion.com** — fastest to build, but Baalvion AI revenue would be invisible
  in the group view and staff access would be managed in two places, both of which fail at audit.

## Consequences

### Positive
- Group revenue and staff access stay in one place as more properties are added.
- Baalvion AI can change its operational screens without touching the group console.
- No cross-service database access; integration is through the spine contract and the token.

- Staff roles have one source: the `ai` business grant in the token (`req.auth.businesses.ai`,
  exposed by `@baalvion/auth-node`). A company `super_admin` is always an admin of Baalvion AI.
  `ai.user_roles` is kept as history and no longer read.
- The People screen gained a "Grant business" dialog and per-business revoke, which every
  business (trade, jobs, IR, …) had been missing: grants were API-only before.

### Negative / Trade-offs
- A grant or revocation applies when the person's access token is next issued, so revocation
  takes up to the access-token lifetime (15 minutes). Same as every business on the platform; an
  immediate cut-off needs the cross-service session revocation path that does not exist yet.
- Staff use two URLs. Mitigated by the summary card and links between them.
- The spine has no refund state (`INITIATED → AUTHORIZED → CAPTURED → SETTLED | FAILED`), so the
  group console shows Baalvion AI gross receipts; refunds remain authoritative in `ai.payments` and
  the credit ledger until the spine gains one.

### Follow-ups
- Refund/chargeback state in `@baalvion/payment-consistency` — a platform-wide change affecting
  every paying site; needs its own ADR.
- Set the `ai` site's `legalEntity` once the collecting entity is decided (same open question as
  every other site).
- Flip the `ai` site's `status` to `live` at launch so Mission Control starts probing it.
- Deploy (console summary): add `"baalvionAi": "<gateway route to ai-service>/v1/admin"` to the
  console's `NEXT_PUBLIC_SERVICE_URLS`, add `https://admin.baalvion.com` to ai-service
  `CORS_ORIGINS`, and expose only `/v1/admin/overview` and `/v1/admin/health` on that route.
- Deploy: `PAYMENT_SPINE=true` and `REDIS_URL` on the ai worker; rebuild `@baalvion/sites` dist in
  admin-service's image so the console labels the new site.
