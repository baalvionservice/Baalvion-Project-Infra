# Baalvion AI API

Base URL: `https://api.ai.baalvion.com/api/v1` (locally `http://localhost:3112/api/v1`).
Authentication: `Authorization: Bearer bv_live_…` (or `X-API-Key`). Keys are created in the
dashboard and shown once. Customers never need provider keys.

Every response is `{ "success": true, "data": … }` or
`{ "success": false, "error": { "code", "message", "details" } }`.
Rate limit: 60 requests a minute per key by default (`429`, with `Retry-After`).

## Endpoints

| Method and path | Purpose |
|---|---|
| `GET /models` | Models available to the API now, with parameters, provider and estimated credits |
| `GET /models/{id}` | One model |
| `GET /providers` | Providers with at least one available model |
| `POST /models/select` | Compare the models for a task and see which would be chosen (no charge) |
| `POST /generations` | Start a generation (`202`) |
| `POST /uploads` | Upload a file for a model to use (`201`) |
| `GET /uploads` | Your files (`kind`, `limit`, `before`) |
| `GET /uploads/{id}`, `DELETE /uploads/{id}` | One file; remove it now |
| `GET /generations` | Your generations (`limit`, `before`) |
| `GET /generations/{id}` | Status and outputs |
| `POST /generations/{id}/cancel` | Cancel one that has not started |
| `GET /credits` | `available`, `held`, `bySource`, `nextExpiry` |
| `GET /usage` | Daily requests and errors, recent requests, credits used (`days`, up to 90) |

## POST /generations

```json
{
  "model": "flux-dev",
  "prompt": "A cinematic photograph of a futuristic city",
  "parameters": { "aspect_ratio": "16:9", "num_images": 1 },
  "provider": "fal",
  "routing": "lowest_cost"
}
```

- `model` (required): a model id or family. `GET /models` lists both.
- `prompt`, `parameters`: the model's settings. `input` is accepted instead of `parameters`.
  Unsupported settings are rejected, never ignored.
- `provider` (optional): pin one provider; the request is then never moved.
- `routing` (optional): `priority` (default), `lowest_cost`, `fastest`, `balanced`. Only providers
  that support all your settings are candidates. `fastest` and `balanced` fall back to priority
  until each candidate has 20 results in the past 7 days. `lowest_cost` compares listed estimates,
  not live quotes. `routing.reason` in the response says what actually decided.
- Header `Idempotency-Key` (at most 200 characters): repeating a request with the same key returns
  the original job.
- File inputs take `{ "type": "output", "id": "<output id>" }` from an earlier generation, or
  `{ "type": "upload", "id": "<upload id>" }` from `POST /uploads` or the web app.

Response:

```json
{
  "id": "6f1c…", "status": "queued",
  "model": { "id": "flux-dev", "name": "FLUX.1 dev" },
  "provider": { "id": "fal", "name": "fal.ai" },
  "routing": { "strategy": "priority", "reason": "configured provider priority", "failedOver": false },
  "estimatedCredits": 10, "chargedCredits": null, "error": null, "outputs": []
}
```

`status`: `queued` → `submitted` → `running` → `succeeded` | `failed` | `canceled`. Output URLs
are signed and last 15 minutes; fetch the job again for new ones.

## Files

The request body is the file itself (no multipart form):

```bash
curl -X POST https://api.ai.baalvion.com/api/v1/uploads \
  -H "Authorization: Bearer $BAALVION_API_KEY" \
  -H "Content-Type: application/octet-stream" \
  -H "X-Filename: product.jpg" \
  -H "X-Expires-In: 3600" \
  --data-binary @product.jpg
```

| Kind | Types | Largest |
|---|---|---|
| image | PNG, JPEG, WebP; 64 to 8192 px a side | 25 MB |
| audio | MP3, WAV, OGG, M4A | 50 MB |
| video | MP4, MOV, WebM | 200 MB |

- The type is read from the bytes, not from your headers.
- Files are private. `url` is signed and lasts 15 minutes; fetch the file again for a new one.
- `X-Expires-In` (seconds, 300 to 2592000) defaults to seven days. Expired files are deleted.
- Camera metadata, including location, is removed from images (`metadataStripped`). It is **not**
  removed from video or audio.
- `scanStatus` is `not_scanned` unless malware scanning is switched on.
- Limits: 30 uploads a minute, 2 GB in any 30 days, 5 GB stored.
- Errors: `TOO_LARGE`, `STORAGE_QUOTA`, `STORAGE_FULL`, `CONTENT_NOT_ALLOWED`, `MALWARE_DETECTED`,
  `SCAN_UNAVAILABLE`.

## Letting Baalvion choose the model

```json
{ "model": "auto", "task": "text_to_image", "mode": "lowest_cost", "max_credits": 20, "prompt": "A lighthouse at dawn" }
```

- `task`: `text_to_image`, `image_to_image`, `text_to_video` and the other values in `GET /models`.
- `mode`: `auto`, `best_quality` or `lowest_cost`; your saved preference if omitted.
- `max_credits`: nothing more expensive is considered. It also caps a request that names a model
  (`400 OVER_BUDGET`).
- Only settings a model declares are sent; a model lacking one you asked for is ruled out.
- If a provider cannot take the work, only the same model on another provider, at no higher price,
  is tried. A different model is never substituted.

`POST /models/select` takes `task`, `mode`, `max_credits`, `prompt` and `parameters` and returns the
ranked candidates, why each was ruled out, and `notes` saying what the ranking rests on. Until
benchmarks are recorded, "quality" means the catalogue tier. Errors: `NO_MODEL_MATCHES`,
`NO_MODEL_AVAILABLE`.

## Credits

Reserved when the job is created, settled when it finishes. You are never charged more than
`estimatedCredits`. Failed, blocked, timed-out and cancelled jobs are refunded in full.

## Errors

| HTTP | Code | Meaning |
|---|---|---|
| 400 | `BAD_REQUEST` | `details` names each invalid field |
| 401 | `INVALID_API_KEY` | Missing, malformed or revoked key |
| 403 | `ACCOUNT_INACTIVE` | The account that owns the key is not active |
| 402 | `INSUFFICIENT_CREDITS` | `details.needed`, `details.available` |
| 404 | `NOT_FOUND` | Unknown model, or not your generation |
| 409 | `JOB_STARTING`, `CONFLICT` | Cancel: the job is being sent to the provider (try again), already running or finished |
| 429 | `RATE_LIMITED`, `TOO_MANY_ACTIVE_JOBS` | Slow down |
| 503 | `MODEL_*`, `GENERATION_PAUSED` | Not available |

A failed job has `error.code`: `CONTENT_BLOCKED`, `PROVIDER_REJECTED_INPUT`, `PROVIDER_BUSY`,
`PROVIDER_FAILED`, `PROVIDER_ERROR`, `PROVIDER_UNREACHABLE`, `PROVIDER_UNAVAILABLE`,
`PROVIDER_ACCOUNT_BLOCKED`, `PROVIDER_NOT_CONFIGURED`, `MODEL_UNAVAILABLE`, `MODEL_REMOVED`,
`INPUT_MISSING`, `TIMEOUT`, `EMPTY_RESULT`, `FINALISE_FAILED` or `INTERNAL_ERROR`. Treat unknown
codes as a failure. Provider error text is never passed through.

## Webhooks

Register an HTTPS endpoint in the dashboard to receive `generation.succeeded` and
`generation.failed` for jobs created with an API key. Header `Baalvion-Signature: t=<unix>,v1=<hex>` is HMAC-SHA256 of `{t}.{rawBody}` with the
endpoint secret. Reject anything older than five minutes. Up to eight attempts with backoff.

## Key permissions and monthly limits

A key carries permissions: `generate`, `content`, `publish`, `workflows`. New keys and every key
made before this have `generate` only. `PATCH /v1/developer/keys/:id` (web) changes them and sets
`monthlyCreditLimit` (null for none). Over the limit: `402 KEY_LIMIT_REACHED`. Missing permission:
`403 KEY_SCOPE`.

## Teams, posts, writing and workflows

All under `/api/v1/workspaces`. The key acts as its owner, so membership and roles apply.

| Route | Permission |
|---|---|
| `GET /` , `GET /:ws` | content or workflows (list also publish) |
| `GET /:ws/members`, `/dashboard`, `/activity` | content |
| `GET /:ws/files`, `/brands`, `/social-accounts`, `/analytics` | content or workflows |
| `POST /:ws/files` (body is the file) | content |
| `GET/POST/PATCH/DELETE /:ws/posts[/:id]` | content (reading: or workflows) |
| `POST /:ws/posts/:id/schedule`, `/unschedule` | publish |
| `POST /:ws/copy`, `GET /:ws/copy/:id` | generate |
| `GET /:ws/workflows[/:id]`, `POST …/:id/runs`, `/:ws/runs[/:id]`, `approve`, `cancel` | workflows (plus publish if the workflow schedules posts) |

Not offered by API: inviting, removing or re-roling members, connecting social accounts, billing.

## Client libraries

[baalvion.mjs](../../../../Frontend/ai.baalvion.com/public/sdk/baalvion.mjs) (Node 18+) and
[baalvion.py](../../../../Frontend/ai.baalvion.com/public/sdk/baalvion.py) (Python 3.8+), served at
`/sdk/` on the website. Tested in `__tests__/developer.test.js` against the running service. Not
published to npm or PyPI.

## Web app API

The web app uses the session API under the platform gateway (`/api/ai/v1/*`). It is internal and
may change; build integrations on `/api/v1`. Its groups:

| Prefix | Covers | Who |
|---|---|---|
| `/catalog`, `/billing/catalogue` | Public model and price lists | anyone |
| `/me`, `/credits`, `/billing`, `/generations`, `/uploads`, `/projects`, `/developer`, `/preferences`, `/models/select`, `/reports` | The signed-in person | owner of the data |
| `/workspaces` | Teams, members, invitations, dashboard, activity | by role |
| `/workspaces/profile` | Read (GET) or set (PUT) the name teammates see | signed in |
| `/workspaces/{id|personal}/…` | `brands`, `snippets`, `files`, `folders`, `platforms`, `posts`, `queues`, `social-accounts`, `hashtag-sets`, `workflow-templates`, `workflows`, `runs` | members; viewers read only; a stranger gets 404 |
| `/admin` | Staff | central `ai` business grant |
| `/admin/payments/setup`, `/admin/plans/{code}/connect` | Payment readiness; create the matching Razorpay plan | finance |

None of the workspace features is in `/api/v1` yet.
