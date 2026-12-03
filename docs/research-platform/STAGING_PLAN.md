# Staging plan for research.baalvion.com (preparation only)

Status 2026-12-02: **nothing is deployed and no server was touched.** This is the plan and the checklist so staging can be set up in one sitting once the owner decides where it runs and supplies the inputs listed at the end. Production deploy rules stay in `docs/operations/vps-health-and-safe-deploy-runbook.md`; this plan follows them.

## 1. Why staging, and what it must prove

Staging exists to run, with real third-party services and test money, the things local stand-ins cannot prove: Google connect, YouTube quota use, Razorpay test mode, scheduled jobs for three days, migrations on production-shaped data, and restore. It must not hold real customer data, real payment keys, or share a database with production.

## 2. Where it runs (owner decision)

| Option | Good | Bad |
|---|---|---|
| A. A separate small server or VM for staging | Isolation. A bad build or load test cannot hurt the ~19 live sites. | Costs a little; needs DNS and a TLS certificate. **Recommended.** |
| B. Same VPS as production, separate compose project | No new server. | The production runbook records a 2026-09 incident where memory exhaustion took down every site on that box (7.8 GB RAM, 36+ containers). The research service, the Next site, Postgres and a three-day soak add load. Only if free memory is proven first, and never build on that box. |
| C. Laptop plus a tunnel | Free, fast, enough for the Razorpay webhook test. | Not a soak (laptop sleeps), URLs change, not reachable by Google's reviewers. Fine for step 1 of section 6 only. |

Whatever is chosen, use its own hostname such as `staging-research.<domain>`; Google OAuth redirect URIs and Razorpay's webhook need a public HTTPS URL.

## 3. What gets deployed

| Piece | Source | Notes |
|---|---|---|
| Postgres 16, own database `brand_staging`, schema `brand` | new | Apply `migrations/001` to `030` in numeric order with `psql -v ON_ERROR_STOP=1`, number 029 is unused. They are not re-runnable. Back up first (nothing to back up on an empty database; do it from the second release on). |
| brand-connector-service | `Backend/services/ecosystem/brand-connector-service/Dockerfile` | Build context is the **repo root**: `docker build -f Backend/services/ecosystem/brand-connector-service/Dockerfile -t brand-connector-service:staging .` Build in CI or on a build machine, never on a live host. Environment from `.env.staging.example` (same folder). |
| research site | `Frontend/research.baalvion.com/Dockerfile` | Build context is the repo root. Build arguments `BRAND_API_URL`, `SITE_URL`, `AUTH_PROXY_TARGET` are baked in at build time, so each environment needs its own image. Also set `SITE_CONTACT_EMAIL`, `SITE_SUPPORT_EMAIL`, `SITE_GRIEVANCE_EMAIL` at build time. |
| Auth service | existing | Staging needs a sign-in service the site can reach (`AUTH_PROXY_TARGET`, `AUTH_API_URL`). Either a staging copy of the auth service with its own users, or access to the shared one with the staging origin added to its allowed list. **Do not** point staging at production user data without the auth owner's agreement. |
| Reverse proxy | Caddy or nginx | Two proxies in front of the service means `TRUST_PROXY_HOPS=2`. Count them; wrong values break rate limiting (runbook section 6). |
| Rewrites the site relies on | `next.config.ts` | `/api/research/*` to the public research routes, `/api/account/*` to `/media/me/research/*`, `/api/ext/*` to `/media/ext/research/*`, `/auth-bff/*` to the auth service. They are baked into the site image, so they are part of what staging proves. |

Do not copy secrets into the repository. Each value in `.env.staging.example` says where it comes from.

## 4. Order of work (about half a day once inputs are in)

1. Create the host, DNS name and TLS certificate; create the empty database.
2. Build the two images (CI or build box); push to the registry the staging host can pull from.
3. Apply migrations 001 to 030. Check `media_research_reports` exists (the 030 marker).
4. Start the service with the staging environment, `RESEARCH_AUTO` **off**, `RESEARCH_RETENTION_DRY_RUN=true`. Check `GET /health` and the staff health page.
5. Start the site. Run `scripts/research-health-probe.cjs` (section 7) to confirm the site, the proxy path and the staff page respond.
6. Smoke test by hand: sign up with a real mailbox, verify, search one keyword, save it, open every dashboard page, Connect YouTube with a test channel (needs the Google client), Razorpay test payment (`RAZORPAY_TEST_MODE_RUNBOOK.md`).
7. Staff console: set plan limits and one monthly INR price for Creator; confirm it syncs to Razorpay (test).
8. Switch `RESEARCH_AUTO=true`. The three-day soak starts.

## 5. Three-day soak test

Goal: prove the scheduled jobs keep data fresh, stay inside the YouTube allowance, and stay healthy without anyone touching them.

Setup on day 0 (after step 8): track at least 10 real public channels (use test accounts, 2 to 3 channels each), connect at least one real test YouTube channel, add 5 rank-tracking follows if rank tracking is on, and leave everything else alone. Keep `RESEARCH_RETENTION_DRY_RUN=true` for day 1 so the log shows what would be deleted, then set it to `false` for days 2 and 3.

Run the probe every 5 minutes from cron or an uptime tool (section 7) with `PROBE_EXPECT_AUTO=true` and `PROBE_EXPECT_SERVICES=youtube,payments,ai,google_connect`, and write each day's row below from the staff health page at the same time each day.

| Check | Pass criterion | Where to read it |
|---|---|---|
| Daily snapshots | Every tracked channel has a new snapshot each day: `jobs.channels_overdue` is 0 at every probe, and `newest_snapshot_at` is never older than 26 hours | staff health `jobs` |
| Connected channel sync | `jobs.connections_overdue` is 0; the test channel shows a new day of numbers each day | staff health `jobs`, My channels page |
| YouTube quota | `quota.used` stays below 80% of `quota.budget` every day, and the daily cost per tracked channel is recorded (expectation about 3 units per channel plus 100 per rank check; **write down the measured number**, it becomes the figure for Google's quota request) | staff health `quota` |
| Errors | `errors.last_15_min.server_errors` is 0 at every probe, webhook errors 0; the error counters reset on restart, so also grep the service log for `[BaalvionMedia]` errors once a day | staff health `errors`, service log |
| Retention job | Day 1 (dry run): a log line with counts, nothing deleted. Days 2 and 3: no row younger than the retention window is deleted (compare row counts of `media_research_snapshots` before and after). Deleting old data itself cannot be proven in three days; run `e2e/research-retention.js` on staging's database copy or backdate rows in a scratch database | service log, database counts |
| Restart safety | Restart the service once on day 2: it comes back, no duplicate snapshots for the day, jobs resume | staff health, database |
| Probe itself | The probe returned exit code 0 at least 95% of the time; every non-zero run is explained in writing | probe log |

Daily record (copy the table; one row per day):

| Day | Date | Quota used / budget | Snapshots taken / channels | Overdue channels | Overdue connections | 5xx in 15 min (max seen) | Probe non-zero runs | Notes |
|---|---|---|---|---|---|---|---|---|
| 1 |  |  |  |  |  |  |  |  |
| 2 |  |  |  |  |  |  |  |  |
| 3 |  |  |  |  |  |  |  |  |

**Soak passes** when every criterion above is met on all three days. A single failure restarts the clock after the fix.

## 6. Rehearsals that need production-shaped data (owner approval first)

- **Migration rehearsal:** restore a dump of the production `brand` schema into a **separate** staging database, apply the missing migrations in order, run the e2e suites that do not need a clean database, and compare. Needs read access to a production backup; this plan never touches the production database.
- **Restore drill:** `pg_dump -Fc -n brand` and `pg_restore` as in `MONITORING_AND_RUNBOOK.md` section 4, at production size; record time and row counts, and the date.
- **Razorpay test mode:** `RAZORPAY_TEST_MODE_RUNBOOK.md` (needs the staging webhook URL).
- **Google connect:** record the demo-video flow here first (`GOOGLE_SUBMISSION_PACK.md`).

## 7. Probe and alerts

`Backend/services/ecosystem/brand-connector-service/scripts/research-health-probe.cjs` is read-only and prints one line per problem. Example cron line (every 5 minutes; the token is a short-lived staff access token with `research.read` kept in the secret store, never in the crontab):

```
*/5 * * * * PROBE_SITE_URL=https://staging-research.<domain> PROBE_API_BASE=https://<service host>/api/v1 PROBE_STAFF_TOKEN="$(cat /run/secrets/probe_token)" PROBE_EXPECT_AUTO=true node scripts/research-health-probe.cjs >> /var/log/research-probe.log 2>&1
```

Exit code 0 = fine, 1 = warnings, 2 = critical, 3 = nothing to probe. A staff access token expires; when it does the probe reports `monitoring_blind` (critical) instead of silently passing. Alert rules and thresholds are in `docs/research-platform/alerts/research-alert-rules.yml`; **owners are blank on purpose** (owner input).

## 8. Teardown and rollback

- Staging is disposable: drop the database, remove containers and the DNS record. Revoke the staging Razorpay webhook and the test Google client's staging redirect URIs when staging is retired.
- A bad staging deploy is rolled back by redeploying the previous image tag. Down migrations (019 to 030) exist but drop tables with data; on staging that is acceptable, on production roll forward instead.

## 9. What this plan does not do

It does not create a server, DNS record, certificate, key, client or webhook, and it has not been run. Every item under "Awaiting owner" in `OWNER_ACTIONS.md` must be supplied first.
