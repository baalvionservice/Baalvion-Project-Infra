# Baalvion Jets (jets.baalvion.com)

Private-jet charter broker site. Standalone Next.js app: it has its own lockfile and is excluded from the
root pnpm workspace. Run it with `pnpm install` then `pnpm dev` (port 3090).

## What it does
- Public site: 3D home page, worldwide route globe, quote form, trust and legal pages, empty legs, operator enquiries.
- Member area `/dashboard` and admin `/admin`. Sign-in is the central Baalvion login (auth.baalvion.com); the
  identity service confirms every token. New members start as `pending`; an admin approves them.
- Payments go through the central payment-service gateway. Provider keys live in the admin console
  ("Integrations & Keys", site slug `baalvion-jets`); this app never holds them.
- Data: embedded SQLite (`data/jets.db`, a mounted volume in production).

## Settings (names only; values live on the server, never in the repo)
| Name | Purpose |
|---|---|
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GA_ID` | build arguments: public URL and Google Analytics ID (analytics loads only after consent) |
| `AUTH_PROXY_TARGET` | build argument: identity auth URL for the same-origin `/auth-bff` proxy |
| `AUTH_ME_URL` | identity `/me` URL used to confirm tokens |
| `JETS_ADMIN_EMAILS` | extra admin emails (platform `super_admin` role is always admin) |
| `SMTP_HOST` `SMTP_PORT` `SMTP_SECURE` `SMTP_USER` `SMTP_PASS` `SMTP_FROM` `QUOTE_TO` | email alerts and client emails |
| `PAYMENT_SERVICE_URL` `PAYMENT_SITE_SLUG` `INTERNAL_SERVICE_SECRET` | payment gateway |
| `JETS_PAYMENTS_LIVE=1` | switch payment links on. Leave unset until live provider keys are confirmed. |
| `JETS_DB` | database file (default `data/jets.db`) |

## Production
Compose file `docker-compose.jets-web.yml` in `/opt/baalvion/stack`, container `baalvion-app-jets-web-1`, port 3090, Caddy block
`jets.baalvion.com`. Build the image on the server with the capped builder (never uncapped), tag the running image
`rollback-pre-<name>` first, switch, and keep the old tag for rollback.
`ops/backup.sh` (nightly) and `ops/restore-test.sh` handle backups and the restore proof.
