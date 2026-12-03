# Research platform: monitoring, backup and migration runbook (Phase 12)

Everything here was rehearsed locally on a throwaway Postgres. Thresholds and owners are **proposals** for the team to confirm; nothing is configured in any monitoring tool yet, and no alert has ever fired.

## 1. What the health page reports today

`GET /api/v1/media/staff/research/health` (staff, permission `research.read`). Counts only, no personal details (tested).

| Block | Fields | Answers |
|---|---|---|
| `quota` | YouTube units used / left today, public share | Are we about to run out of YouTube allowance? |
| `jobs` | `auto_refresh_on`, `channels`, `channels_overdue` (no snapshot in 36 h), `newest_snapshot_at`, `connections_overdue` (no sync in 48 h or never) | Is the daily refresh actually landing? |
| `payments_24h` | payments by status in the last 24 h, `past_due_subscriptions` | Are renewals failing? |
| `errors` | requests, server errors (5xx), rate limited (429), unauthorized (401), webhook requests and webhook 5xx, `server_error_rate`; for the last 15 and 60 minutes | Are we returning errors right now? |
| `last_24h`, `ai_this_month` | fresh searches, AI calls and failures, AI credits and USD cost | Is AI working and what does it cost? |
| `people`, `paid_plans`, `services` | totals; which of YouTube, payments, AI, Google connect are configured | Is everything switched on? |

**Honest limits.** `errors` is counted in memory **per process**: it resets on restart and each copy of the service counts only its own traffic. It is a live signal, not a log. Latency is not recorded here. There is no external uptime check, no log shipping and no alert delivery in this repository; those need the platform's monitoring stack (the shared `@baalvion/telemetry` package exists but was not wired or tested in this work).

Tests: `test/researchMetrics.test.js` (4), `e2e/research-plans.js` (health assertions).

## 2. Proposed alerts (to configure; none exist)

Poll the health endpoint every minute with a staff-scoped service token, or scrape the same numbers into the metrics stack.

| Alert | Condition | Severity | Proposed owner | First action |
|---|---|---|---|---|
| Service down | `/health` fails 3 times in a row | page | platform on-call | Check the container, the database, recent deploy |
| Server errors | `errors.last_15_min.server_error_rate` > 2% with at least 50 requests | page | backend on-call | Read the service log for the first stack trace; roll back the last deploy if it started with it |
| Payment webhook failing | `errors.last_15_min.webhook_server_errors` > 0 | page | billing owner | Razorpay retries for a day, so fix fast: check the vault keys and the webhook secret |
| Payments failing | `payments_24h.by_status.failed` ≥ 5 or `past_due_subscriptions` up by 5 in a day | warn | billing owner | Look for a Razorpay incident or an expired card batch |
| Refresh job stalled | `jobs.auto_refresh_on` true and `channels_overdue` > 0 for 2 hours, or `newest_snapshot_at` older than 26 h | warn | backend on-call | Check the job lock (a stuck transaction holding advisory lock 918273), the YouTube key, the quota |
| Analytics sync stalled | `connections_overdue` > 10% of `connected_channels` | warn | backend on-call | Revoked tokens look like this too; check `last_sync_note` before assuming a bug |
| Quota running out | units left < 15% before 18:00 Pacific | warn | product owner | Pause staff niche scans; consider the quota increase request |
| Quota exhausted | units left = 0 | warn | product owner | Fresh searches show saved answers only; expected, tell support |
| AI failing | `last_24h.ai_failures` / `ai_calls` > 20% | warn | backend on-call | Anthropic key or outage |
| AI cost | `ai_this_month.cost_usd` above the budget the team sets | warn | product owner | Lower credits per plan |
| Rate limiting spike | `rate_limited` > 20% of `requests` for 15 minutes | info | backend on-call | Bot traffic, or `TRUST_PROXY_HOPS` too low so all visitors share one address |
| Disk and database | Postgres disk > 80%, connections > 80% of max | warn | platform on-call | Snapshots with video JSON are the largest table: `media_research_snapshots` |

## 3. Release checklist (in order)

1. **Backup first** (section 4). Keep the dump until the release is a week old.
2. **Apply only the migrations the target database does not have.** There is no migration tracking table: the SQL files are not re-runnable (they `CREATE TABLE` without `IF NOT EXISTS`; re-running 001 to 030 on a built database fails on the first file). Find the highest applied migration by checking which tables exist (`media_research_settings` means 019 is in, `media_research_projects` means 028, `media_research_reports` means 030), then run the later `NNN_*.sql` files in numeric order with `psql -v ON_ERROR_STOP=1`. Number 029 is unused.
3. Deploy the service with `TRUST_PROXY_HOPS` set to the real number of proxies, `CORS_ORIGINS` set to the research site, `RESEARCH_AUTO` only once quota is approved, and the vault keys from the launch checklist.
4. Deploy the site with `BRAND_API_URL` and `AUTH_PROXY_TARGET` pointing at the right services (the defaults are local on purpose).
5. Smoke test: sign up, verify, search, save, open each dashboard page, one Razorpay test payment, check `/health` and the staff health page, confirm `errors.last_15_min.server_errors` is 0.
6. Watch the health page for an hour.

## 4. Backup and restore (rehearsed)

Command (adjust host and credentials; run from a machine that can reach the database):

```
pg_dump -U <user> -Fc -n brand <database> > research-brand-$(date +%F).dump
pg_restore -U <user> -d <empty database> --exit-on-error research-brand-<date>.dump
```

Drill result (local, docker Postgres 16): dump of the `brand` schema with **804,500 keyword checks, 40,000 snapshots, 182,865 analytics days and 104 tables** was **13.7 MB**; restore into an empty database took **6 seconds**; row counts matched on **all 104 tables (0 mismatches)**; the service started against the restored copy and served the signed-in endpoints (200). `scripts/backup-media.sh` also exists for the media service; this drill used plain `pg_dump`.

Not proven: restore time at production size, point-in-time recovery (needs WAL archiving on the managed database), restoring from the host provider's own snapshot, and recovering the uploaded files directory (`MEDIA_UPLOAD_DIR`), which is not in the database. Run the drill again on the production backup tool once it is chosen, and note the date here.

Secrets are not in the dump except sealed Google refresh tokens (AES-256-GCM). **Back up `RESEARCH_TOKEN_KEY` separately**: without it every connected channel must be reconnected.

## 5. Migration rehearsal (done)

- All **29 up migrations (001 to 030, number 029 unused)** applied in order to an empty database without error.
- All **11 down migrations (019 to 030)** applied in reverse order without error, leaving only the 001 to 018 tables.
- Re-applying 019 to 030 gave a schema **identical** to the first build (`pg_dump -s` diff empty apart from pg_dump's random session tokens).
- Not done: a rehearsal on a copy of **production** data. Do that on staging before the release, in the order of section 3.

Down migrations drop tables with data. They are for development and for rolling back a release that has not taken customer data. After launch, roll forward instead.

## 6. Common failures

| Symptom | Likely cause | Fix |
|---|---|---|
| Everyone gets 429 | `TRUST_PROXY_HOPS` too low, all visitors share the proxy's address | Set it to the number of proxies |
| Anyone can dodge rate limits by sending their own `X-Forwarded-For` | `TRUST_PROXY_HOPS` too high | Lower it |
| Fresh searches say "busy" | Daily YouTube allowance used up | Wait for the Pacific-time reset; request more quota |
| Connected channels show "reconnect" | Refresh token revoked, or `RESEARCH_TOKEN_KEY` changed | Reconnect; restore the key from the secure copy |
| Plan did not change after payment | Webhook not delivered or signature mismatch | Check `errors.webhook_server_errors`, the webhook secret, and Razorpay's delivery log; plans change only on a signed webhook |
| Dashboard empty after a restore | Sealed tokens unreadable or analytics never synced | Run a manual sync from My channels |

## 7. External probe and alert rules (prepared 2026-12-02, not running anywhere)

- **Probe:** `Backend/services/ecosystem/brand-connector-service/scripts/research-health-probe.cjs`. Read-only. Checks the site home and pricing pages, the public plans API through the site proxy, the service `/health`, and (with a staff token) the staff health page. Prints one line per problem; exit code 0 ok, 1 warnings, 2 critical, 3 nothing to probe; `--json` for tools. Alerts on: site down, monitoring blind (token refused), webhook errors, server error rate, failed payments and past due, stalled refresh, stalled channel syncs, quota at 80% or exhausted, AI failures, integrations not configured, slow pages. Settings are `PROBE_*` variables (see the top of the script).
- **Tests:** `test/researchHealthProbe.test.js` (15 unit tests). Also run on 2026-12-02 against a local instance and a local web server: healthy, missing token, bad token and service down gave the expected exit codes. It has **not** run against staging or production.
- **Alert rules as data:** `docs/research-platform/alerts/research-alert-rules.yml`. Thresholds match this document and the probe defaults. **Owners and the delivery channel are OWNER_INPUT**; nothing pages anyone yet.
- **Honest limits:** the error counts come from the health page and are per process, so they reset on restart; run the probe every one to five minutes. A staff access token expires, and when it does the probe says so (`monitoring_blind`) instead of passing. Disk, memory, certificates and backups are not covered by the probe (listed in the rules file).
