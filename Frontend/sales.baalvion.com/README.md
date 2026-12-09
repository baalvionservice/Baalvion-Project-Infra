# Baalvion Sales web app

The team screen for `Backend/services/ecosystem/ai-sales-service`: import leads, see their
consent and history, take the next lead to call, record the outcome, and manage the
do-not-contact list. "Baalvion Sales" is a working name (`src/lib/text.ts`).

The sales team's own screens are under `/sales`: today's visits and follow-ups, their list of
businesses by stage, demos and results. Staff screens are laid out to work on a phone.

## Run it locally

Needs Postgres, Redis, auth-service (3001), auth-gateway (3099) and ai-sales-service (3120).

```bash
cp .env.example .env.local
pnpm --filter "sales.baalvion.com^..." run --if-present build
pnpm --filter sales.baalvion.com dev      # http://localhost:3121
```

## How it connects

The browser only talks to this site. `/auth-bff/*` is forwarded server-side to the gateway
(`GATEWAY_ORIGIN`, read at run time), which keeps the session in HttpOnly cookies and passes
`/api/ai-sales/*` on to the service. The gateway needs `SVC_AI_SALES` outside local development.

Permissions are enforced by the service. Hiding a button here is only a convenience.

Baalvion's own owner screens are not here: they are in `Frontend/sales-admin.baalvion.com`.

The whole site is private: every response carries `noindex` and `robots.txt` disallows all.

## Image

```bash
docker build -f Frontend/sales.baalvion.com/Dockerfile -t baalvion-sales-web:local .   # from the repo root
```
