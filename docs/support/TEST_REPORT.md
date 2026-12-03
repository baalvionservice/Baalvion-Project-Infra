# Support desk — test report

**For:** the owner, engineers and the lawyer.
**Date:** 2 December 2026 · **Scope:** the multi-brand support desk in `admin-service` and its
console UI · **Environment:** local development only, on a branch from `main` at `48c6b82bc`. **Nothing was run against, or applied to,
any production system.**

## 1. Summary

| Suite | Tests | Result |
|---|--:|---|
| Permission matrix and access logic — `supportAccess.test.js` | 10 | ✅ pass |
| The desk against real PostgreSQL 16 — `supportDesk.integration.test.js` | 47 | ✅ pass |
| Migration on an **old-format** database — `supportMigration.test.js` | 10 | ✅ pass |
| Embeddable widget in a simulated browser (jsdom) — `supportWidget.test.js` | 9 | ✅ pass |
| Other `admin-service` tests (not part of this change, re-run) | 67 | ✅ pass |
| **`admin-service`, all together** | **143** | **✅ 143 pass, 0 fail, 0 skipped** |
| Console TypeScript check of the support page, components and API client | — | ✅ 0 errors in those files |
| Architecture rules (`Backend/catalog/enforce.mjs`) | — | ✅ 0 violations |
| Catalog schema validation (`Backend/catalog/validate.mjs`) | — | ⚠️ skipped: `yaml` and `ajv` not installed here |

Totals are the test runner's own. Without the two database variables the 57 database tests skip
(86 pass, 0 fail); without `jsdom` the 9 widget tests skip.

### How to reproduce

```bash
# a throwaway PostgreSQL, a NON-superuser role (a superuser silently bypasses row-level security
# and would hide a broken policy), and two databases (the suites run in parallel)
docker run -d --name bv-support-test-pg -e POSTGRES_PASSWORD=<anything> -p 127.0.0.1:15999:5432 postgres:16-alpine
docker exec bv-support-test-pg psql -h 127.0.0.1 -U postgres \
  -c "CREATE ROLE support_test_app LOGIN PASSWORD 'support_test_pw' NOSUPERUSER" \
  -c "CREATE DATABASE bv_support_test OWNER support_test_app" \
  -c "CREATE DATABASE bv_support_migtest OWNER support_test_app"

cd Backend/services/platform/admin-service
export SUPPORT_TEST_DATABASE_URL=postgres://support_test_app:support_test_pw@127.0.0.1:15999/bv_support_test
export SUPPORT_MIGRATION_TEST_DATABASE_URL=postgres://support_test_app:support_test_pw@127.0.0.1:15999/bv_support_migtest
export DB_PASSWORD=anything      # an older, unrelated test file refuses to load without it
node --test
```

The suites refuse to run unless the database names start with `bv_support_test` /
`bv_support_migtest` (they drop and recreate schemas there). In this run packages were resolved
from the repository's hoisted pnpm store (`NODE_PATH=…/node_modules/.pnpm/node_modules`) because
`admin-service` has no installed `node_modules` in this checkout; a normal `pnpm install` makes that
unnecessary.

The desk tests apply the schema with the same migration code an operator runs, then the company's
real row-level-security policy from migration 006 (extracted from the file, not retyped); the first
test proves the policy is live.

## 2. Migration on an old-format database

Starting point: only `003_support.sql` applied, containing a ticket in the old format
(`Legacy@Example.TEST`, no website) and a message.

| Test | What it proves |
|---|---|
| the service never migrates | Desk calls answer 503 `SUPPORT_SCHEMA_NOT_MIGRATED`; no table, column or sequence is created |
| `--status` | Lists what is missing, exit code 2 |
| `--dry-run` | Succeeds and leaves nothing behind |
| safety interlocks | Apply without, or with the wrong, database name is refused; rollback without the backup flag is refused; unknown or missing arguments refused |
| all-or-nothing | A failure forced after the first columns were added leaves the database exactly as before |
| busy table | With the ticket table locked, the command gives up after about 5 s and changes nothing |
| apply, real command | Succeeds; the old ticket and message survive; website empty, email back-filled, escalation 0 |
| idempotent | Second run succeeds and changes no column |
| history protection | `UPDATE`, `DELETE`, `TRUNCATE` rejected |
| rollback and re-apply | Multi-brand objects removed, old ticket and message intact, migration can be applied again |

Not covered: restoring a `pg_dump` backup (runbook §3 and §5 C are procedure, not tested); a
database of production size; the production database role.

## 3. Permissions and website isolation

| Test | What it proves |
|---|---|
| role matrix is pinned exactly | The full permission list of every role; any change must change the test |
| every staff route is guarded by a defined permission | Only "my own tickets" is open to a signed-in non-staff user |
| legacy and look-alike token roles never widen a scoped agent or open the desk | `super_admin`, `support`, `platform_support_admin`, `platform_security_admin`, `admin`, `owner`, `manager`, `officer`, desk role names used as token roles |
| requireSupport middleware | Platform admin ✔; org owner/admin ✘; unauthenticated 401; **suspension takes effect on the next request** |
| a brand-A agent sees only brand-A tickets everywhere | List, searches, explicit other-site filter, and every by-id operation; the other ticket verified unchanged |
| stats, reports, CSV and macros are brand-scoped | And agents and read-only staff cannot download the CSV |
| per-agent CSAT counts only the viewer's own brands | |
| no-site agent sees nothing; legacy rows are all-sites only | Fail closed |
| a customer timeline never exposes another brand | Sign-in events only for all-sites staff |
| read-only / agent / lead restrictions; staff grant rules | No self-change, no granting at or above own role, no sites not held |

## 4. Customer links

| Test | What it proves |
|---|---|
| every token expires, and no configuration can make one permanent | Default 7 days; `0`, negative, junk, `Infinity` fall back; capped at 90 days; editing expiry or counter breaks the signature; old expiry-less tokens refused |
| expired and revoked links are a plain 404 | Read, reply and rating all refused; read-only and other-website staff cannot revoke; the next email carries a working link; revocation recorded |
| widget forgets a dead link | Removed from browser storage and explained |
| tokens bound to one ticket; wrong brand / token / number are identical 404s | |

## 5. Inbound email, public form, attachments, exports, erasure, history

| Test | What it proves |
|---|---|
| wrong or missing secret | Refused; unset secret → 503 |
| brand from the recipient; unknown recipient held | |
| threading only for same sender and brand | By ticket number and by `In-Reply-To` |
| unverified mail cannot join a thread and gets no automatic reply | No verdict, SPF only, DKIM only, DMARC none |
| duplicates, auto-replies, bounces, empty, DMARC fail, invalid sender | Create nothing |
| hostile HTML | Linear time; stored as text |
| attachments dropped and counted | Neither content nor file names stored; public form ignores them |
| one plain mailbox only; header-breaking characters stripped | Form and inbound |
| honeypot and per-address ceiling (across websites) | |
| CSV formula guard; no customer emails in CSV | |
| erasure limited to the manager's websites; history keeps no address; links revoked | |
| erasure clears tags; audit mirror carries no free text | |
| export omits internal notes | |
| history records every action and cannot be changed | |
| CORS allows only registered sites, no credentials | |

## 6. Defects the tests and review found (all fixed before this report)

The security findings are listed with severity in [SECURITY_REVIEW.md](SECURITY_REVIEW.md) §1.
Earlier defects: email replies could not be matched by `In-Reply-To`; a duplicate support address
gave a generic error instead of a conflict; two queries ran at once on one transaction connection.
Also made visible: a failure to store an outbound message id was silently swallowed and is now
logged.

## 7. NOT tested — please do not read this report as covering these

| Gap | Why it matters |
|---|---|
| **Real email**: nothing sent through SES; nothing received from a forwarder | Delivery, sender verification, spam placement, and whether your forwarder supplies SPF/DKIM/DMARC results are unproven. The mailer was a recording stub |
| **The console UI in a browser**, including the new "Revoke links" button | Only type-checked. The console's own unit-test runner was not run |
| **The widget on a real website** (CSP, real cross-origin requests, mobile, screen reader) | Exercised in jsdom with a fake API |
| **Production database role** | README dependency #5 |
| **Gateway exposure and `TRUST_PROXY_HOPS`** | Public endpoints are not published anywhere |
| **Backup restore** | Runbook only |
| **Load and concurrency** | |
| **Independent security review / penetration test** | Tests were written by the author of the code |
| **SLA sweep timer wiring** in `index.js` | The sweep function is tested |
| **Accessibility and translations** | |

## 8. Findings to act on

1. Approve or change the **7-day link lifetime** ([LINK_EXPIRY.md](LINK_EXPIRY.md)).
2. Existing desk users who rely on `admin` or `super_admin` **lose access at deploy** until given
   a support record or the `platform_admin` platform role.
3. The existing email package **logs recipient addresses** — decide log retention.
4. The web form **does not verify email ownership** (SECURITY_REVIEW P-2) — accept or change.
