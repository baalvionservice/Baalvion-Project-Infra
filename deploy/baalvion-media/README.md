# Deploying Baalvion Media

Nothing here has been run against a production server yet.

## Before you start

- Lawyer-approved privacy policy and terms (the pages still say "Draft")
- Domain names for the site and the admin panel, pointed at the server
- Admin panel restricted to your team (VPN or IP allow-list at the reverse proxy)
- A backup of the production database

## Steps

1. `cp .env.example .env` and fill it in.
2. Apply the database changes once, in order, as a database owner:
   `for f in ../../Backend/services/ecosystem/brand-connector-service/migrations/*.sql; do psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"; done`
   If the `brand` schema already holds these tables, stop and check before running.
3. Build on a machine with spare memory. Do not build on a small production server.
4. `docker compose --env-file .env up -d --build`
5. Reverse proxy (Caddy example):
   ```
   connect.baalvion.com     { reverse_proxy 127.0.0.1:3035 }
   media-admin.baalvion.com {
       @outside not remote_ip YOUR_OFFICE_OR_VPN_RANGE
       respond @outside 403
       reverse_proxy 127.0.0.1:3040
   }
   ```
6. Check `TRUST_PROXY_HOPS=2` matches your setup (reverse proxy, then web app). If a CDN sits in
   front, add one.
7. Create a super admin in the login service, turn on `mfa_required` for every staff account.
8. Schedule `Backend/services/ecosystem/brand-connector-service/scripts/backup-media.sh` daily and
   copy the files and the upload volume off the server.

## Smoke test after release

Apply as a test creator, register a test brand, approve both in admin, run one campaign to approved
work, open one support request, then remove the test records.

## Rolling back

Keep the previous image tags. Database changes only add tables, columns and indexes.
