# Baalvion customer support desk

One support desk for every Baalvion website. It lives in **admin-service** (the existing
support module, extended) and uses the existing auth, database, email and site registry. There
is no second ticketing system.

| Document | For |
|---|---|
| [SUPPORT_EMPLOYEE_HANDBOOK.md](SUPPORT_EMPLOYEE_HANDBOOK.md) | People who work tickets |
| [FIRST_SUPPORT_EMPLOYEE.md](FIRST_SUPPORT_EMPLOYEE.md) | The administrator creating the first dedicated support account |
| [SETUP_NEW_SITE.md](SETUP_NEW_SITE.md) | Putting the desk on a website (existing or future) |
| [LEGAL_EVIDENCE_PACK.md](LEGAL_EVIDENCE_PACK.md) | Your lawyer: what is stored, who can see it, the technical evidence, and the open legal decisions |
| [TEST_REPORT.md](TEST_REPORT.md) | Permissions, domain isolation and customer-data security test results |
| [MIGRATION_RUNBOOK.md](MIGRATION_RUNBOOK.md) | Operator: backup, apply, verify and roll back the database change |
| [LINK_EXPIRY.md](LINK_EXPIRY.md) | Owner and lawyer: how customer links expire and are revoked, and what needs approval |
| [SECURITY_REVIEW.md](SECURITY_REVIEW.md) | What the security review found and fixed, and what risk remains |
| [DATABASE_LEAST_PRIVILEGE.md](DATABASE_LEAST_PRIVILEGE.md) | The live database role question: how to check it, the restricted role, the migration plan |
| [PILOT_LAUNCH.md](PILOT_LAUNCH.md) | Launching on one website: your decisions, checklists, backup and rollback, monitoring, incidents, acceptance tests |

## What was already there, and what was added

Found by reading the code before writing any:

| Already existed (reused) | Added |
|---|---|
| `admin-service` support module: tickets, messages, macros, console page | Brand (`site_id`) on every ticket; staff see only the brands they are granted |
| `@baalvion/sites` registry: 23 properties, host → site, fails closed | Domain identification from the request's Origin through that registry |
| `@baalvion/auth-node` (RS256) — login, sessions, MFA | Nothing. No second issuer, no change to tokens |
| `@baalvion/email` (SES) with a verified `support` sender | Reply emails to customers, acknowledgements, feedback requests |
| Staff invitation flow (creates the account through auth-service) | A support-role grant on top (`admin.support_agents`) |
| Console page `/support` (list, reply, notes, macros) | Site filter, escalation queue, assign / escalate / close, history, reports, team, sites, privacy tools |
| `auth.audit_logs` | Mirrored for every mutation, plus a new append-only ticket history |
| RLS on `admin.support_tickets` (migration 006) | Followed (same `tenant_bypass` pattern as `paymentRecordsService`) |
| — | Customer intake + tracking + feedback API and a one-line embeddable widget |
| — | Inbound email webhook with threading, loop protection and a hold queue |
| — | Escalation ladder, optional SLA sweep, reports, CSV, customer export / erase |

## How it fits together

```
 customer on any Baalvion site
   │  <script src=".../support/public/widget.js">          (one tag per site)
   ▼
 admin-service  /v1/support/public/*      no login; CORS = registered sites only
   │  brand = Origin → @baalvion/sites → site id          (never from the form)
   │  customer access = expiring, revocable link, ONE ticket
   │  (full conversation only through the link we EMAIL; the web form's own token is limited)
   ▼
 Postgres schema "admin"   support_tickets (site_id) · messages · activity (append-only)
                           feedback · agents · agent_sites · site_settings · inbound_emails
   ▲
   │  /v1/support/*   (login + desk role + brand scope on every query)
 staff in admin.baalvion.com → Support

 customer email ──► mail forwarder (YOUR choice) ──► /v1/support/inbound/email  (shared secret)
 agent reply ────► @baalvion/email (SES, "support" sender) ──► customer
```

## Roles

Authorization for the desk is stored in `admin.support_agents` (+ `support_agent_sites`), not in
the token, so granting or removing support access never touches auth-service.
Only the explicit global platform role **`platform_admin`** (`auth.users.platform_role`) has every
permission on every site without a support record. `super_admin` (also a legacy, possibly
tenant-scoped membership value), `platform_support_admin`, the legacy `support` role, and
organisation `owner` / `admin` do **not** open the desk by themselves. Every self-registered user
is an owner of their own organisation. Details: [SECURITY_REVIEW.md](SECURITY_REVIEW.md) §2.

| Permission | readonly | agent | lead | manager | platform_admin |
|---|:-:|:-:|:-:|:-:|:-:|
| View tickets and conversations (`ticket.read`) | ✔ | ✔ | ✔ | ✔ | ✔ |
| View ticket history (`activity.read`) | ✔ | ✔ | ✔ | ✔ | ✔ |
| Use canned replies (`macro.read`) | ✔ | ✔ | ✔ | ✔ | ✔ |
| View reports for own sites (`report.read`) | ✔ | ✔ | ✔ | ✔ | ✔ |
| Download the ticket CSV (`report.export`) |  |  | ✔ | ✔ | ✔ |
| Reply to customers (`ticket.reply`) |  | ✔ | ✔ | ✔ | ✔ |
| Add internal notes (`ticket.note`) |  | ✔ | ✔ | ✔ | ✔ |
| Change status / priority, take a ticket (`ticket.update`) |  | ✔ | ✔ | ✔ | ✔ |
| Escalate (`ticket.escalate`) |  | ✔ | ✔ | ✔ | ✔ |
| Close / reopen (`ticket.close`, `ticket.reopen`) |  | ✔ | ✔ | ✔ | ✔ |
| Revoke a ticket's customer links (`ticket.revoke_access`) |  | ✔ | ✔ | ✔ | ✔ |
| Assign tickets to others (`ticket.assign`) |  |  | ✔ | ✔ | ✔ |
| Create / edit canned replies (`macro.manage`) |  |  | ✔ | ✔ | ✔ |
| Customer timeline (`customer.timeline`) |  |  | ✔ | ✔ | ✔ |
| See team and per-agent reports (`agent.read`) |  |  | ✔ | ✔ | ✔ |
| Grant / suspend staff — below own role, own sites (`agent.manage`) |  |  |  | ✔ | ✔ |
| Export / erase customer data (`customer.privacy`) |  |  |  | ✔ | ✔ |
| See site settings (`site.read`) |  |  |  | ✔ | ✔ |
| Enable a site, set its support address and SLA (`site.manage`) |  |  |  |  | ✔ |
| Grant the manager role or all-sites access (`agent.manage.all`) |  |  |  |  | ✔ |

Each person also has a **brand scope**: all sites, or an explicit list. Someone with no sites
sees nothing. Tickets from before this feature (no brand) are visible to all-sites staff only.

Escalation ladder: level 1 → team lead, level 2 → manager, level 3 → platform administrator.
Each step needs a written reason; a lead's escalation inbox shows only tickets addressed to
their rung or below.

## API surface

Staff (`/v1/support/*`, bearer token + desk role): `me`, `stats`, `sites`, `tickets`
(list/get/patch/assign/escalate/revoke-access/close/messages/activity), `macros`, `customers/:id/timeline`,
`reports/summary`, `reports/agents`, `reports/tickets.csv`, `agents`, `privacy/export|erase`,
`inbound/held`, `my/tickets` (any signed-in customer: their own).

Public (`/v1/support/public/*`, no login): `widget.js`, `config`, `POST tickets`,
`GET tickets/:number`, `POST tickets/:number/messages`, `POST tickets/:number/feedback`.

Server-to-server: `POST /v1/support/inbound/email`.

## Configuration

All in `Backend/services/platform/admin-service/.env.example` (names only; no secrets).

| Variable | Purpose | If unset |
|---|---|---|
| `SUPPORT_TOKEN_SECRET` | Signs customer ticket links (≥ 32 chars) | Public intake refuses (503) |
| `SUPPORT_INBOUND_SECRET` | Authenticates the mail forwarder (≥ 32 chars) | Inbound refuses (503) |
| `SUPPORT_LINK_TTL_HOURS` | Customer link lifetime, 1–2160 h | **168 h (provisional, needs approval)**; links are never permanent |
| `TRUST_PROXY_HOPS` | Number of proxies in front of the service, so per-IP limits see the customer | Proxy headers not trusted |
| `SUPPORT_SLA_HOURS_JSON` | Global first-response targets | **No SLA applied** |
| `SUPPORT_SLA_SWEEP_MS`, `SUPPORT_SLA_AUTO_ESCALATE` | Mark overdue tickets, optionally escalate | Sweep off |
| `SUPPORT_INTAKE_PER_EMAIL_HOURLY` | New tickets per address per hour, all sites together | 5 |

## Database

`migrations/010_support_multibrand.sql` is additive and idempotent. **The service never applies
it.** Until an operator runs the explicit command, every desk call answers 503
`SUPPORT_SCHEMA_NOT_MIGRATED`:

```bash
cd Backend/services/platform/admin-service
node scripts/migrateSupport.js --status | --dry-run | --apply --confirm-database <name>
```

Backup, verification and rollback: [MIGRATION_RUNBOOK.md](MIGRATION_RUNBOOK.md). The older
`pnpm migrate` chain no longer includes 010, so there is one path. **Nothing has been applied to
any shared or production database.**

## External dependencies (cannot be done in code)

| # | Dependency | Why | Owner |
|---|---|---|---|
| 1 | `TRUST_PROXY_HOPS=1` on the server. **No new gateway route is needed**: the existing Caddy route `admin.baalvion.com/api-bff/platform/admin/*` already reaches admin-service, so the public base after release is `…/api-bff/platform/admin/v1/support/public` | Per-IP limits must see the customer. A dedicated public hostname is optional | You / infra |
| 2 | **Inbound email**: MX for each support address and a forwarder that POSTs to the webhook **including the DMARC result** (e.g. SES receiving → function). **This adapter does not exist yet** | Customers writing by email. Without a DMARC pass, replies by email open new tickets instead of joining threads and get no auto-reply. Outbound works without any of this | You / infra |
| 3 | **Support email address per brand** | Replies carry it as Reply-To; inbound routes by it. Not invented here | You |
| 4 | **SES**: production access, verified `support` sender, region | Real delivery. Without it, dev falls back to SMTP/Mailpit | You |
| 5 | **Production database role**: **not yet inspected**. The repository suggests a superuser (SECURITY_REVIEW R-1); a non-superuser `baalvion_app` cannot use the desk (503) | Read-only check and plan in [DATABASE_LEAST_PRIVILEGE.md](DATABASE_LEAST_PRIVILEGE.md) | You / DBA |
| 6 | **Legal decisions**, including the link lifetime — LEGAL_EVIDENCE_PACK.md Part F and LINK_EXPIRY.md §5 | Retention, notice text, lawful basis, processors | Your lawyer |
| 7 | **SLA targets** and **support hours** | Business promise; not defaulted | You |
| 8 | Each site's **Content-Security-Policy** must allow the widget script and API host; load the widget before analytics scripts | Otherwise the browser blocks the widget, or link tokens are captured | Each site's owner |
| 9 | At least one account with **platform role `platform_admin`** | Only that role can switch sites on and create managers. `super_admin` alone is no longer enough | You / DBA |
| 10 | The two **secrets** generated, kept in the Credentials folder, and set on the server | Not generated or stored by this change | You |

## Before go-live

Nothing has been released. Follow [PILOT_LAUNCH.md](PILOT_LAUNCH.md): one website first.
Test evidence and what is still untested: [TEST_REPORT.md](TEST_REPORT.md).
