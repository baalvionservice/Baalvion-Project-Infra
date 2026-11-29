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
Without `FAL_KEY` every model reports `provider_not_configured`; without Razorpay keys, payments
report `PAYMENTS_NOT_CONFIGURED`. Nothing pretends otherwise.

## Layout

| Path | Holds |
|---|---|
| `registry/models.js` | Every model: provider endpoint, accepted params, price, licence note. The only file that knows fal ids. |
| `registry/catalog.js` | Registry + admin overrides -> public catalogue, param validation, credit quotes. |
| `providers/` | Adapter per provider (`submit`, `status`, `result`, `cancel`, webhook verify). fal is the first. |
| `service/wallet.js` | Credit buckets, reservations, settlement, expiry. The money-correctness core. |
| `service/jobs.js` | Validate -> quote -> reserve -> enqueue, all in one transaction. |
| `service/processor.js` | Worker logic: submit, poll, store outputs, settle, refund on failure. |
| `billing/` | Razorpay adapter and billing service (packs, subscriptions, webhooks, refunds). |
| `routes/v1.js` | Session API behind the gateway (user + staff). |
| `routes/publicApi.js` | Developer API, `/public/v1`, authenticated by Baalvion API keys. |
| `routes/webhooks.js` | fal and Razorpay callbacks (raw bodies, signature-checked). |

## How a generation is paid for

1. `POST /v1/generations` validates params against the registry and prices them.
2. In one transaction: lock the user's wallet row, check the active-job limit, **reserve** the
   quoted credits from the soonest-expiring buckets, insert the job. Concurrent requests serialise
   on the wallet row, so a balance cannot go negative (tested with 20 parallel reservations).
3. The worker submits to the provider, polls (or is nudged by a signed webhook), copies outputs
   into our storage, then **settles**: charge `min(quote, actual)` and return the rest to the
   buckets it came from. Failure, timeout, safety block or cancel releases everything.
4. Settling is idempotent, so a webhook and the poller finishing the same job cannot refund twice.

`credit_ledger` and `audit_logs` are append-only (a trigger rejects UPDATE and DELETE).

## Pricing

Each registry model carries fal's published USD price. Credits = `ceil(usd / credit_cost_basis)`,
where the basis is an admin setting (default $0.005 per credit). Models fal publishes no usable price
for (BiRefNet, Whisper, Stable Audio show "$0 per compute second") stay off until an admin sets a
credit override. Kling has two conflicting published prices; the higher is used.

## Production topology

- `ai.baalvion.com` -> web container (Next standalone).
- Browser API traffic goes through the auth-gateway as for every other site (`SVC_AI` upstream).
- A narrow public route, e.g. `api.ai.baalvion.com`, must forward **only** `/public/v1/*` (developer
  API) and `/v1/webhooks/*` (fal, Razorpay) to the service. Nothing else on the service is public.
- Run `node worker.js` as a second container from the same image.
- `STORAGE_DRIVER=s3` is required in production; outputs are served by presigned URL. Put the bucket
  origin in the web app's `MEDIA_ORIGINS` for its CSP.
- auth-service needs `FRONTEND_URL_AI=https://ai.baalvion.com` so verification and reset emails link
  back here (the brand mapping is in `auth-service/utils/brandFromOrigin.js`).

## Go-live checklist

- [ ] `FAL_KEY` set; one live call per enabled model to confirm the status/result URL behaviour
      (fal's docs and its OpenAPI schemas disagree on the path form; we use the URLs fal returns).
- [ ] `FAL_WEBHOOK_BASE` set to the public host, so completion webhooks replace polling.
- [ ] Razorpay keys + webhook secret; webhook subscribed to `payment.captured`, `payment.failed`,
      `order.paid`, `subscription.*`, `refund.processed`.
- [ ] One Razorpay plan per paid tier created in the dashboard and its `plan_…` id saved in
      Admin -> Plans. A plan without one cannot be bought.
- [ ] Sandbox purchase of a pack and a subscription end to end, then a refund.
- [ ] `SECRETS_KEY` (64 hex), `BOOTSTRAP_ADMIN_SUBJECT`, S3 bucket + credentials.
