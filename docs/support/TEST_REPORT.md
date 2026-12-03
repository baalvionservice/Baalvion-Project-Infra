# Support desk — test report

**For:** the owner, engineers and the lawyer.
**Date:** 2 December 2026 · **Scope:** the multi-brand support desk in `admin-service` and its
console UI · **Environment:** one development PC. **Nothing was applied to, or deployed on, any
production system.**

## 1. Summary

| Suite | Tests | Result |
|---|--:|---|
| Permission matrix and access logic — `supportAccess.test.js` | 10 | ✅ pass |
| The desk against real PostgreSQL 16 — `supportDesk.integration.test.js` | 54 | ✅ pass |
| Migration on an old-format database — `supportMigration.test.js` | 10 | ✅ pass |
| Widget in a simulated browser (jsdom) — `supportWidget.test.js` | 11 | ✅ pass |
| Database login settings — `dbConfig.test.js` | 2 | ✅ pass |
| Other `admin-service` tests (not part of this change, re-run) | 67 | ✅ pass |
| **`admin-service`, all together** (`node --test`) | **154** | **✅ 154 pass, 0 fail, 0 skipped** |
| `@baalvion/email` package tests | 39 | ✅ pass |
| **Local staging verification** of the production backend image (§3) | **80 checks** | **✅ 80 pass, 0 fail** (6 of them show that open risks are real) |
| **Restricted database role** against auth-service's real migrations (§3.1) | **36 checks** | **✅ 36 pass, 0 fail** |
| Production backend image build (`deploy/consolidated/Dockerfile.node`) | — | ✅ builds |
| Console TypeScript check of the support page, components and API client (console unchanged since) | — | ✅ 0 errors |
| Architecture rules (`Backend/catalog/enforce.mjs`) | — | ✅ 0 violations |

### Reproduce the test suites

```bash
# a throwaway PostgreSQL, a NON-superuser role (a superuser silently bypasses row-level security),
# and two databases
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

Without the database variables the database tests skip; without `jsdom` the widget tests skip. The
shared packages must be built first (`pnpm run build`, or at least those `admin-service` depends on).
Here packages were resolved from the hoisted pnpm store (`NODE_PATH=…/node_modules/.pnpm/node_modules`).

### Reproduce the staging verification

```bash
docker build -f deploy/consolidated/Dockerfile.node -t bv-support-verify:local .      # repo root
node Backend/services/platform/admin-service/scripts/staging/verify.js
```

## 2. What the staging rig is — and is not

| Real | Stand-in / not covered |
|---|---|
| The production backend image, started with `NODE_ENV=production` | The server itself; `pm2`; the shared stack `.env` |
| PostgreSQL 16, Redis 7, separate owner and runtime roles | The production data, role and size. The `auth` tables are minimal copies with integer ids; the real migrations are used only in §3.1 |
| Caddy 2 with the platform-admin route **copied from the repository Caddyfile** | The live Caddy configuration; TLS certificates (self-issued) |
| RS256 tokens signed with a run-only key | Tokens issued by the real auth-service; its MFA |
| `@baalvion/email` and the AWS SDK | **Amazon SES**: a local imitation accepted the requests. No signature, sender, quota or delivery was tested |
| OpenTelemetry as production switches it on | A real collector |
| Chromium on fixture pages served on registered domain names, resolved to the PC | The real websites; Firefox, Safari, real phones; screen readers |

## 3. Staging results (80 / 80)

| Area | Checks | What was shown |
|---|--:|---|
| Fresh database | 3 | status → apply → status; the old 001–009 chain applies on top |
| Existing database with row-level security and an old ticket | 4 | dry run changes nothing; wrong database name refused; back-fill works; re-apply harmless |
| Database roles | 10 | runtime role granted by the command; cannot edit, delete or truncate history, disable triggers or RLS, or drop tables; `baalvion_app` non-superuser reported, and refused for apply |
| API authentication | 13 | valid token; nine kinds of bad token; cookie-only request; CORS; revoked session |
| Onboarding and staff restrictions | 5 | two brands, three staff via the API; four kinds of non-staff refused |
| Customer journey | 14 | intake, SES request shape, brand isolation on every ticket route, read-only limits, limited vs. mailbox view, email reply threading by SES message id, forged and SPF/DKIM-only mail, resolve/rate/close, expiry and revocation, billing request has no refund action, concurrency |
| Rate limits and abuse | 6 | 10 a minute per client even with forged `X-Forwarded-For`; separate clients separate; control run without the setting; per-address ceiling; bad bodies; unknown origin |
| Suspension | 1 | immediate |
| **Open risks, shown to exist** | 5 | no MFA proof needed; session-revocation marker ignored; revocation list skipped when Redis is down; scripted ticket with a set `Origin`; webhook secret holder can assert DMARC pass (SECURITY_REVIEW §3.1) |
| Browser (Chromium) | 8 | cross-origin load and submit; limited view; emailed link; token absent from request URLs and `Referer`; phone size; strict CSP; unregistered site; no page errors; **open risk:** page script can read the stored ticket token |
| SLA sweep timer | 1 | the real timer marked an overdue ticket |
| Logs and telemetry | 4 | no tokens, message text, secrets or customer addresses in application log, proxy log, or exported telemetry |
| Backup, restore, rollback | 6 | dump and restore identical in all nine tables; grants, RLS and history protection survive; app serves the restored copy; rollback keeps tickets and messages; app then answers 503; unusable role answers 503 |

### 3.1 Restricted database role (36 / 36)

```bash
NODE_PATH=<repo>/node_modules/.pnpm/node_modules node Backend/services/platform/admin-service/scripts/staging/least-privilege.js
```

`admin-service` run from source against PostgreSQL 16 built from auth-service's migrations: 139 API
requests served as the superuser and as the restricted role give the same status and list size; 23
forbidden actions are refused. Details, limits and the defects seen in other modules:
[DATABASE_LEAST_PRIVILEGE.md](DATABASE_LEAST_PRIVILEGE.md) §6.

## 4. Defects these tests found (support-desk ones all fixed)

Listed with severity in [SECURITY_REVIEW.md](SECURITY_REVIEW.md) §1. Found only by the staging
rigs, not by the earlier tests: **account ids stored as UUID although auth-service issues integers**
(a release blocker the stand-in tables had hidden); the back-fill that silently did nothing under row-level security;
the migration "succeeding" as a blocked role; the customer token in proxy access logs; customer
addresses in logs and telemetry; the widget overflowing a phone screen.

## 5. NOT tested

| Gap | Why it matters |
|---|---|
| **Real email through SES** | credentials, verified sender, configuration set, delivery, spam placement |
| **Real inbound email** | no forwarder exists |
| **The console UI in a browser**, including "Revoke links" and "Unverified sender" | type-check only |
| **The live server** | only `/health` and one unauthenticated request were sent to the public route, and public DNS was read. **The live database role has not been inspected** |
| **Real auth-service tokens end to end** | the account-id defect shows why stand-ins are not enough; do pilot tests P-2 and P-3 with real accounts |
| **Production data, size and role** | rehearse on a restored copy |
| **Load, soak, failover** | no capacity statement can be made |
| **Independent security review / penetration test** | same author wrote code and tests |
| **Other browsers, real devices, accessibility, translations** | |
| **Catalog schema validation, console unit tests** | dependencies not installed locally |

## 6. Remaining technical blockers

| Blocker | Blocks |
|---|---|
| No component turns real mailbox messages into webhook calls with a DMARC result | **Replies and new tickets by email.** `baalvion.com` mail is hosted at Zoho; the adapter depends on which provider you choose |
| SES never exercised for real | Any customer email |
| Console never run in a browser with these changes | Confidence that staff can work |
| No monitoring alerts for the desk | Unattended operation |
| Live database role unknown | The decision on the restricted role; whether the desk can run at all as the current role |
| No shared staging server | Rehearsal on production-like data (the rig is local) |

## 7. Production readiness

**Not established.** The code and its database change are verified locally against the production
image. A controlled pilot becomes possible after the external items in
[PILOT_LAUNCH.md](PILOT_LAUNCH.md) §0, and counts as ready only when its acceptance tests
(§9) pass on the live site.
