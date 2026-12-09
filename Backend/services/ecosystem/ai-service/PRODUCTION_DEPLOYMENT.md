# Baalvion AI — production deployment

**Not deployed. Do not run any of this without the owner's go-ahead.** These steps have not been
run on a server; both images were built and started locally (on this machine's architecture), and the
database role was checked against a local database. Server layout can change: check the server before trusting a path or network name here.

## What runs

| Container | Image | Port (loopback) |
|---|---|---|
| ai-service | this service | 3112 |
| ai-worker | the same image, `node worker.js` | none |
| ai-web | `Frontend/ai.baalvion.com` | 3113 |
| clamav (optional) | `clamav/clamav` | none |

It also needs Postgres, Redis, the auth-service and the auth-gateway already running, and an
S3-compatible bucket.

Without a bucket, one server can keep files on its own disk: set `STORAGE_DRIVER=local`,
`STORAGE_LOCAL_DIR=/data/storage` and `STORAGE_LOCAL_IN_PRODUCTION=true`, and use
`deploy/docker-compose.single-domain.yml`, which keeps `/data` on a volume. That volume must be in the
backups, and files cannot be shared with a second server.

## Before the first deploy

1. **DNS:** `ai.baalvion.com` and `api.ai.baalvion.com` to the server.
2. **Bucket:** private, with a CORS rule allowing `GET` from `https://ai.baalvion.com` (browsers
   load media from signed links, and the 3D viewer reads the file by script). Note its origin for `MEDIA_ORIGINS`.
3. **Secrets:** copy `deploy/ai.env.example` to `ai.env`, mode 600. `JWT_PUBLIC_KEY` goes on **one
   line**, with `\n` where the key breaks; Docker rejects the file otherwise. Generate `SECRETS_KEY` with
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and store a copy
   somewhere safe.
4. **auth-service:** set `FRONTEND_URL_AI=https://ai.baalvion.com`.
5. **auth-gateway:** set `SVC_AI=http://ai-service:3112`.
6. **admin console:** add `ai` to `NEXT_PUBLIC_SERVICE_URLS` (ADR 0007) and rebuild it.
7. Check the server's memory. Builds on the server have overloaded it before: build elsewhere and
   transfer images (`docker save` / `docker load`).

## Build

From the repository root. Build for the server's architecture (`--platform linux/amd64`).

```bash
docker build -f Backend/services/ecosystem/ai-service/Dockerfile -t baalvion-ai-service:$TAG .
docker build -f Frontend/ai.baalvion.com/Dockerfile -t baalvion-ai-web:$TAG \
  --build-arg SITE_URL=https://ai.baalvion.com \
  --build-arg MEDIA_ORIGINS=https://<bucket-origin> .
```

`SITE_URL` and `MEDIA_ORIGINS` are fixed at build time. The developer API address shown in the docs
defaults to `https://api.ai.baalvion.com/api/v1`.

## Database

Migrations run as the schema owner, the running service as the limited account.

```bash
# once: apply migrations (owner credentials)
docker run --rm --network $PLATFORM_NETWORK --env-file ai-owner.env baalvion-ai-service:$TAG node migrate.js
# once: create the limited account
psql -v role=ai_app -v schema=ai -v password="$AI_DB_PASSWORD" -f db/roles.sql
```

Later releases: back up first (`DATABASE_URL=… scripts/backup.sh <dir>`), then run only the migrate
step. Migrations 001 to 026 add tables and columns and widen two status checks; none drops or
rewrites customer data. `scripts/restore.sh` restores into an empty database only.

## Start

```bash
PLATFORM_NETWORK=<network> AI_SERVICE_IMAGE=baalvion-ai-service:$TAG AI_WEB_IMAGE=baalvion-ai-web:$TAG \
  docker compose -f deploy/docker-compose.yml up -d
```

Add `deploy/Caddyfile.example` to the reverse proxy and reload it.

## Check

| Check | Expect |
|---|---|
| `curl localhost:3112/health/ready` | `ready`; providers and payments `false` until connected |
| `https://api.ai.baalvion.com/v1/me` | 404 (private paths are not exposed) |
| `https://api.ai.baalvion.com/api/v1/models` without a key | 401 |
| Register, verify by email, sign in at `ai.baalvion.com` | dashboard with free credits |
| Upload an image in Content library | it displays (bucket and CSP are right) |
| Admin -> Overview as staff | database ok, ledger agrees, `seenClientIp` is **your** address |
| `docker logs ai-worker` | started, no errors |

If `seenClientIp` is an internal address, raise `TRUST_PROXY_HOPS` and restart, or the rate limit
will throttle everyone together.

Load check, read-only: `BASE_URL=… TOKEN=… node scripts/load-test.js 20 30` (raise
`RATE_LIMIT_IP_PER_MIN` for the test, then restore it).

## Order for this release

1. auth-service and auth-gateway (new sign-in routes), then the AI service and worker, then the
   website. A newer website against an older gateway only hides the Google button.
2. The service image now installs `ffmpeg`; rebuild it. Video work needs spare CPU and disk in
   `/tmp` (a source video plus its clips).
3. New settings are all optional and listed in `deploy/ai.env.example`: provider keys, PayPal,
   social apps, `LINKEDIN_VERSION`, `MESHY_OUTPUT_HOSTS`.

## Roll back

1. Keep the previous image tags. Start compose again with them.
2. Schema changes are additive, so the previous release runs against the newer schema. The one
   exception to remember: after migration 013, team and workspace data is simply ignored by older
   code.
3. Restore the database backup only for data corruption, never just to undo a release: it would
   lose payments and generations made since.

## Monitoring still to set up

Run `node scripts/check.js` from cron or a monitor and alert when it exits 1: it checks the service,
the worker's heartbeat, stuck generations, overdue publishing and failing payment notifications.
Also alert on log events `provider.account_blocked`, `generation.internal_error`,
`upload.scan_failed`, `upload.malware_refused`, `publish.internal_error`,
`moderation.classifier_unavailable`; daily check that Admin shows the ledger agreeing; schedule
`scripts/backup.sh` and copy its output off the server; error tracking.
