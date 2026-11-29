# ai-service

Backend for **Baalvion AI** (`ai.baalvion.com`): generative images, video, audio and 3D. A bounded
context in the monorepo (`domain: ecosystem`, `division: ai`) that owns the `ai` Postgres schema and
nothing outside it. The web app is `Frontend/ai.baalvion.com`.

## Running it

```bash
cp .env.example .env          # JWT_PUBLIC_KEY from auth-service/keys/public.pem, DB_PASSWORD, SECRETS_KEY
pnpm install --filter ai-service...
pnpm --filter ai-service run migrate
pnpm --filter ai-service run dev          # API on :3112
pnpm --filter ai-service run dev:worker   # job worker (separate process)
pnpm --filter ai-service test             # needs the compose Postgres; uses schema ai_test
```

Locally the browser reaches it as `web :3113 -> /auth-bff -> auth-gateway :3099 -> /api/ai/v1 -> :3112/v1`.
Without a provider's credentials its models report `provider_not_configured`; without Razorpay keys,
payments report `PAYMENTS_NOT_CONFIGURED`. Nothing pretends otherwise. `migrate` also seeds the
model registry (missing rows only, never overwriting an admin's edits).

More: [API](API_DOCUMENTATION.md), [providers and their terms](PROVIDER_INTEGRATION_STATUS.md),
[model registry](MODEL_REGISTRY.md), [status](DEVELOPMENT_STATUS.md),
[launch checklist](LAUNCH_CHECKLIST.md),
[security review](SECURITY_REVIEW.md), [roadmap](PRODUCT_ROADMAP.md),
[gateway decision](../../../../docs/adr/0008-baalvion-ai-provider-gateway.md).

## Layout

| Path | Holds |
|---|---|
| `registry/engine.js` | Declarative input map, output map and price rules shared by every model. |
| `registry/seed.js` | Models a new install starts with. The live registry is the `ai.models` table. |
| `registry/store.js`, `registry/catalog.js` | Cached model rows -> public catalogue, availability, validation, credit quotes. |
| `selection/`, `service/selection.js` | Ranking models by mode and budget, with the basis of each figure. |
| `service/files.js`, `service/moderation.js`, `service/scanner.js` | Uploads, content rules, takedown, malware scanning hook. |
| `service/workspaces.js` | Membership, roles, invitations, team spending limits. Every workspace route passes through it. |
| `service/brands.js`, `service/content.js`, `service/posts.js`, `social/` | Brand workspace, library, post preparation, calendar, queues, platform rules. |
| `workflows/`, `service/workflows.js` | Workflow definitions, ready-made ones and the run engine. |
| `service/reports.js` | Staff finance, operations and support reporting. |
| `db/roles.sql`, `deploy/` | Limited database account; production compose, proxy and settings. |
| `providers/` | One adapter per provider (fal, Replicate, Runware) over a shared interface in `base.js`. |
| `service/providers.js` | Provider records, encrypted credentials, health checks, circuit breaker. |
| `service/routing.js` | Which provider serves a request (priority, lowest cost, fastest, balanced). |
| `service/wallet.js` | Credit buckets, reservations, settlement, expiry. The money-correctness core. |
| `service/jobs.js` | Validate -> route -> quote -> reserve -> enqueue, all in one transaction. |
| `service/processor.js` | Worker logic: submit, fail over, poll, store outputs, settle, refund on failure. |
| `billing/` | Razorpay adapter and billing service (packs, subscriptions, webhooks, refunds). |
| `routes/v1.js` | Session API behind the gateway (user + staff). |
| `routes/publicApi.js` | Developer API, `/api/v1`, authenticated by Baalvion API keys. |
| `routes/webhooks.js` | Provider and Razorpay callbacks (raw bodies, verified). |
| `scripts/provider-check.js` | Connection, balance, fal price comparison, one paid verification run. |

## When a customer can use a model

All of: the model is on, priced and its licence is marked `permitted`; its provider is active, has
credentials and has **recorded written permission** for that channel (web app or developer API);
one real generation has verified it; the provider's circuit is closed. Staff test runs need the
provider's separate internal-testing permission. Every permission starts off. See
[PROVIDER_INTEGRATION_STATUS.md](PROVIDER_INTEGRATION_STATUS.md).

## How a generation is paid for

1. `POST /v1/generations` (or `/api/v1/generations`) validates params against the registry, picks a
   provider and prices them.
2. In one transaction: lock the user's wallet row, check the active-job limit, **reserve** the
   quoted credits from the soonest-expiring buckets, insert the job. Concurrent requests serialise
   on the wallet row, so a balance cannot go negative (tested with 20 parallel reservations).
3. The worker submits to the provider, polls (or is nudged by a signed webhook), copies outputs
   into our storage, then **settles**: charge `min(quote, actual)` and return the rest to the
   buckets it came from. Failure, timeout, safety block or cancel releases everything.
4. Settling is idempotent, so a webhook and the poller finishing the same job cannot refund twice.

`credit_ledger` and `audit_logs` are append-only (a trigger rejects UPDATE and DELETE).

## Pricing

Each model carries the provider's USD price as read from its documentation. Credits =
`ceil(usd / credit_cost_basis)`, where the basis is an admin setting (default $0.005 per credit).
A model with no usable published price stays off until an admin sets a price or credit override.
Where a provider reports the real cost of a request (fal billing API, Runware response) it is stored
beside the estimate.

## Production topology

- `ai.baalvion.com` -> web container (Next standalone).
- Browser API traffic goes through the auth-gateway as for every other site (`SVC_AI` upstream).
- A narrow public route, e.g. `api.ai.baalvion.com`, must forward **only** `/api/v1/*` (developer
  API) and `/v1/webhooks/*` (providers, Razorpay) to the service. Nothing else on the service is public.
- Run `node worker.js` as a second container from the same image.
- `STORAGE_DRIVER=s3` is required in production; outputs are served by presigned URL. Put the bucket
  origin in the web app's `MEDIA_ORIGINS` for its CSP.
- auth-service needs `FRONTEND_URL_AI=https://ai.baalvion.com` so verification and reset emails link
  back here (the brand mapping is in `auth-service/utils/brandFromOrigin.js`).

## Go-live

Follow [LAUNCH_CHECKLIST.md](LAUNCH_CHECKLIST.md). Production also needs `SECRETS_KEY` (64 hex),
S3 bucket and credentials, `WEBHOOK_BASE` set to the public API host, and
`REDIS_URL` when running more than one replica. Staff access is granted in admin.baalvion.com ->
People (business `ai`).
