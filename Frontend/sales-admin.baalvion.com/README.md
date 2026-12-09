# Baalvion Sales owner panel

The Baalvion platform staff's office for `Backend/services/ecosystem/ai-sales-service`:
today's waiting work, businesses and their plans, payments, the sales team, agent calling,
calling approvals and the platform-wide do-not-contact list. It is a separate site from
`Frontend/sales.baalvion.com`, which customers and salespeople use.

## Run it locally

Needs Postgres, Redis, auth-service (3001), auth-gateway (3099) and ai-sales-service (3120).

```bash
cp .env.example .env.local
pnpm --filter "sales-admin.baalvion.com^..." run --if-present build
pnpm --filter sales-admin.baalvion.com dev      # http://localhost:3122
```

On one computer, the two sites share the gateway's session cookies. Use a private window to
be signed in as two different people.

## How it connects

The browser only talks to this site. `/auth-bff/*` is forwarded server-side to the gateway
(`GATEWAY_ORIGIN`). `SALES_SITE_URL` is the customer website, where invitation links lead.
Both are read at run time.

Only `super_admin` and `platform_admin` see anything, and the service checks every request
itself. Every response carries `noindex`.

## Image

```bash
docker build -f Frontend/sales-admin.baalvion.com/Dockerfile -t baalvion-sales-admin:local .   # from the repo root
```
