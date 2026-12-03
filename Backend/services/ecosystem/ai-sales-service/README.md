# ai-sales-service

Backend for the AI sales and operations platform (`ai-sales` is a working name). A bounded
context in the **ecosystem** domain that owns the `ai_sales` Postgres schema.

## What works today

- Customer workspaces (for example one property developer) with `owner`, `manager` and `sales` members
- Projects
- CSV lead import with preview, duplicate handling and a per-row report
- Consent records per channel (voice, WhatsApp, email, SMS), append-only

Not built yet: lead stages and do-not-contact lists, the sales screen, AI calling.
**Nothing here contacts anybody.**

## Run it locally

```bash
pnpm run infra:up
cp Backend/services/ecosystem/ai-sales-service/.env.example Backend/services/ecosystem/ai-sales-service/.env
# set DB_PASSWORD and JWT_PUBLIC_KEY (auth-service/keys/public.pem)
pnpm --filter ai-sales-service run migrate
pnpm --filter ai-sales-service run seed:demo        # invented data, marked as demo
pnpm --filter ai-sales-service run dev              # :3120
pnpm --filter ai-sales-service test                 # unit
pnpm --filter ai-sales-service run test:integration # needs the compose Postgres
```

## API (`/v1`, bearer token)

| Method | Path | Who |
| --- | --- | --- |
| GET | `/workspaces` | any signed-in user (own workspaces) |
| POST | `/workspaces` | platform staff |
| PUT | `/workspaces/:id/members` | workspace owner, platform staff |
| GET, POST | `/workspaces/:id/projects` | members; owner/manager to add |
| GET, POST | `/workspaces/:id/imports` | owner, manager |
| GET | `/workspaces/:id/imports/:importId` | owner, manager |
| GET | `/workspaces/:id/leads`, `/leads/:leadId` | members |
| POST | `/workspaces/:id/leads/:leadId/consents` | opt-out: any member; grant: owner, manager |

Import body: `{ "filename", "csv", "projectId"?, "mapping"?, "dryRun"? }`.

## Import rules

- Columns: `phone` and/or `email`; optional `name`, `source`, `notes`. `mapping` handles other headings.
- Ten-digit and `0`/`91`-prefixed Indian numbers are understood; other countries need `+<code>`.
- The phone number identifies a person. A shared email with a different phone creates a new lead
  flagged as a possible duplicate.
- An import fills blank fields and never overwrites existing ones.
- Consent columns: `consent_voice|whatsapp|email|sms` (yes/no), `consent_date`, `consent_source`.
  A "yes" counts only with both date and source. A "no" always counts.
- An import cannot opt someone back in after a withdrawal.

## Isolation

Every query filters by workspace, and every customer table also has row-level security. RLS is
**ignored for superuser database roles**, so production must connect this service as a
`NOSUPERUSER NOBYPASSRLS` role.
