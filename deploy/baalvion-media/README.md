# Deploying Baalvion Media

## Releasing a change (how it is done now)

The site is live. Build on a developer machine from `main`, never on the production server.

1. Note what is running: `docker ps` on the server.
2. If there is a database migration, back up the `brand` schema first.
3. Build the changed images for `linux/amd64`, tagged `release-<commit>`. The website and admin
   fix their service addresses at build time, so pass the same `BRAND_API_URL`, `AUTH_PROXY_TARGET`,
   `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_SHARED_AUTH_URL` that `docker-compose.yml` uses.
4. Copy them: `docker save <image> | gzip | ssh <server> 'gunzip | docker load'`.
5. On the server, tag the running `:latest` as `:rollback-<name>`, tag the release as `:latest`,
   then `docker compose --env-file <env file> up -d --no-build --no-deps <service>`.
6. Check health, the sitemap pages and a form on the live site.

To roll back, tag the `rollback-` image as `:latest` and run the same `up` command.

The rest of this file is the first-time setup of a server.

## Before you start

- Lawyer-approved privacy policy and terms (the pages still say "Draft")
- Domain names for the site and the admin panel, pointed at the server
- Admin panel restricted to your team (VPN or IP allow-list at the reverse proxy)
- A backup of the production database

## Steps

1. `cp .env.example .env` and fill it in.
2. Apply the database changes once, in order, as a database owner. Skip the `.down.sql` files:
   they undo a migration and are only for rolling one back.
   `for f in $(ls ../../Backend/services/ecosystem/brand-connector-service/migrations/*.sql | grep -v '\.down\.sql$' | sort); do psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"; done`
   If the `brand` schema already holds these tables, stop and check before running.
   Migration 033 needs the `pg_trgm` extension; it is created by the migration, which needs a
   database owner (or a managed database that allows `CREATE EXTENSION pg_trgm`).
3. Build on a machine with spare memory. Do not build on a small production server.
4. `docker compose --env-file .env up -d --build`
5. Reverse proxy (Caddy example). **The `/auth-bff` rule is required.** The login service limits
   sign-ups (5 an hour) and password resets per visitor address and trusts exactly one proxy. If its
   traffic goes through the web app or a gateway, everyone shares one limit and almost nobody can
   sign up. `AUTH_HOST` is the login service, reachable from the proxy.
   ```
   media.baalvion.com {
       handle_path /auth-bff/* {
           rewrite * /v1/auth{uri}
           reverse_proxy AUTH_HOST:3001
       }
       handle { reverse_proxy 127.0.0.1:3035 }
   }
   admin.media.baalvion.com {
       # Keep "route": without it Caddy runs the handle blocks before respond and blocks nobody.
       route {
           @outside not remote_ip YOUR_OFFICE_OR_VPN_RANGE
           respond @outside 403
           handle_path /auth-bff/* {
               rewrite * /v1/auth{uri}
               reverse_proxy AUTH_HOST:3001
           }
           handle { reverse_proxy 127.0.0.1:3040 }
       }
   }
   ```
   `research.baalvion.com` needs one rule more. Google sign-in starts and returns under `/auth-bff/auth/`,
   and without it the proxy asks the login service for `/v1/auth/auth/…`, which is refused:
   ```
   research.baalvion.com {
       handle_path /auth-bff/auth/* {
           rewrite * /v1/auth{uri}
           reverse_proxy AUTH_HOST:3001
       }
       handle_path /auth-bff/* {
           rewrite * /v1/auth{uri}
           reverse_proxy AUTH_HOST:3001
       }
       handle { reverse_proxy 127.0.0.1:3045 }
   }
   ```
   After release, sign up six test accounts from two different networks and confirm both can.
   Also set the login service's `FRONTEND_URL` as you intend for reset emails: it is shared by the
   whole platform.
6. Check `TRUST_PROXY_HOPS=2` matches your setup (reverse proxy, then web app). If a CDN sits in
   front, add one.
7. Create a super admin in the login service, turn on `mfa_required` for every staff account.
8. Cron:
   ```
   */5 * * * *  cd /path/deploy/baalvion-media && NTFY_URL=… ./monitor.sh
   30 2 * * *   cd /path/deploy/baalvion-media && DATABASE_URL=… BACKUP_DIR=… NTFY_URL=… ./backup.sh
   ```
9. ClamAV needs about 1.5 GB of memory and a few minutes on first start to fetch signatures.
   Until it is ready, uploads are refused rather than stored unchecked.

## Smoke test after release

Apply as a test creator, register a test brand, approve both in admin, run one campaign to approved
work, open one support request, then remove the test records.

## Rolling back

Keep the previous image tags. Database changes only add tables, columns and indexes.

## Server scripts (`server/`)

Copy changes to `/opt/baalvion/media-ops/` and `/etc/cron.d/baalvion-media`; they do not update themselves.

- `backup.sh` nightly; copies off the server only when `BACKUP_REMOTE` and `BACKUP_PASS_FILE` are set.
- `restore-test.sh` weekly; restores the newest backup into a throwaway container. Set `RESTORE_IMAGE` to
  the same PostgreSQL major version as production.
- `monitor.sh` every five minutes; also reports errors logged by the media service.
- `alert.sh` emails `ALERT_TO`.
