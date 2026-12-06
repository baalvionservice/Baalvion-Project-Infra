#!/usr/bin/env node
'use strict';
// External health probe for the research product. Run it from cron, a CI schedule or an uptime tool that accepts a command; it prints one line per
// problem and sets the exit code. Read-only: it only issues GET requests. It never prints the token.
//
//   PROBE_SITE_URL=https://research.baalvion.com            site checks (home page, pricing, public plans API through the site's proxy)
//   PROBE_API_BASE=https://<service>/api/v1                 optional: service /health and the staff health page
//   PROBE_STAFF_TOKEN=<access token of a staff account with research.read>   needed for the staff health checks
//   PROBE_EXPECT_AUTO=true                                  optional: treat RESEARCH_AUTO being off as a problem (use on staging and production)
//   PROBE_EXPECT_SERVICES=youtube,payments,ai,google_connect   optional: which integrations must report as configured
//   PROBE_QUOTA_PCT=80  PROBE_ERROR_RATE=0.02  PROBE_MIN_REQUESTS=50  PROBE_FAILED_PAYMENTS=5  PROBE_PAST_DUE=5
//   PROBE_SNAPSHOT_HOURS=26  PROBE_CONN_OVERDUE_PCT=10  PROBE_AI_FAIL_PCT=20  PROBE_SLOW_MS=3000
//
// Exit codes: 0 all fine, 1 warnings only, 2 at least one critical problem (site down, monitoring blind, webhook errors, high error rate),
// 3 nothing to probe (no PROBE_SITE_URL and no PROBE_API_BASE). `--json` prints one JSON object instead of lines.
// The numbers it reads come from GET /media/staff/research/health (see docs/research-platform/MONITORING_AND_RUNBOOK.md). Its error counts are per
// process and reset on restart, so a probe that runs every minute is the right way to read them.

const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
const thresholdsFrom = (env = process.env) => ({
  quotaPct: num(env.PROBE_QUOTA_PCT, 80), errorRate: num(env.PROBE_ERROR_RATE, 0.02), minRequests: num(env.PROBE_MIN_REQUESTS, 50),
  failedPayments: num(env.PROBE_FAILED_PAYMENTS, 5), pastDue: num(env.PROBE_PAST_DUE, 5), snapshotHours: num(env.PROBE_SNAPSHOT_HOURS, 26),
  connOverduePct: num(env.PROBE_CONN_OVERDUE_PCT, 10), aiFailPct: num(env.PROBE_AI_FAIL_PCT, 20), slowMs: num(env.PROBE_SLOW_MS, 3000),
  expectAuto: String(env.PROBE_EXPECT_AUTO || '').toLowerCase() === 'true',
  expectServices: String(env.PROBE_EXPECT_SERVICES || '').split(',').map((s) => s.trim()).filter(Boolean),
});

const C = 'critical'; const W = 'warn';
const find = (severity, code, message) => ({ severity, code, message });

/** Pure: the staff health payload in, problems out. */
function evaluateHealth(h, t = thresholdsFrom({}), now = Date.now()) {
  const out = [];
  const q = h.quota;
  if (q && q.budget > 0) {
    const ratio = (q.used / q.budget) * 100; const pct = Math.round(ratio);
    if (q.left <= 0) out.push(find(W, 'quota_exhausted', `YouTube quota exhausted today (${q.used} of ${q.budget} units). Fresh searches show saved answers only.`));
    else if (ratio >= t.quotaPct) out.push(find(W, 'quota_high', `YouTube quota ${pct}% used today (${q.used} of ${q.budget} units, ${q.left} left; threshold ${t.quotaPct}%).`));
    if (q.public_budget > 0 && q.public_used >= q.public_budget) out.push(find(W, 'quota_public_exhausted', `Public website share of the quota is used up (${q.public_used} of ${q.public_budget}).`));
  }
  if (q && q.search_budget > 0) {
    const ratio = (q.searches / q.search_budget) * 100; const pct = Math.round(ratio);
    if (q.searches_left <= 0) out.push(find(W, 'searches_exhausted', `YouTube searches used up today (${q.searches} of ${q.search_budget}). New keyword checks show saved answers only.`));
    else if (ratio >= t.quotaPct) out.push(find(W, 'searches_high', `YouTube searches ${pct}% used today (${q.searches} of ${q.search_budget}, ${q.searches_left} left; threshold ${t.quotaPct}%).`));
    if (q.public_search_budget > 0 && q.public_searches >= q.public_search_budget) out.push(find(W, 'searches_public_exhausted', `Public website share of the searches is used up (${q.public_searches} of ${q.public_search_budget}).`));
  }
  const j = h.jobs;
  if (j) {
    if (t.expectAuto && !j.auto_refresh_on) out.push(find(W, 'auto_off', 'RESEARCH_AUTO is off, so no daily refresh runs. Expected on in this environment.'));
    if (j.auto_refresh_on) {
      if (j.channels_overdue > 0) out.push(find(W, 'channels_overdue', `${j.channels_overdue} of ${j.channels} tracked channels have no snapshot in 36 hours (daily refresh missed).`));
      if (j.channels > 0) {
        const age = j.newest_snapshot_at ? (now - new Date(j.newest_snapshot_at).getTime()) / 3_600_000 : Infinity;
        if (age > t.snapshotHours) out.push(find(W, 'snapshot_stale', j.newest_snapshot_at ? `Newest snapshot is ${Math.round(age)} hours old (threshold ${t.snapshotHours}).` : 'No snapshot exists although channels are tracked.'));
      }
    }
    const conn = h.people && h.people.connected_channels;
    if (conn > 0 && j.connections_overdue > 0 && (j.connections_overdue / conn) * 100 > t.connOverduePct) out.push(find(W, 'connections_overdue', `${j.connections_overdue} of ${conn} connected channels have not synced in 48 hours (more than ${t.connOverduePct}%). Revoked tokens look like this.`));
  }
  const p = h.payments_24h;
  if (p) {
    const failed = (p.by_status && p.by_status.failed) || 0;
    if (failed >= t.failedPayments) out.push(find(W, 'payments_failed', `${failed} failed payments in the last 24 hours (threshold ${t.failedPayments}).`));
    if (p.past_due_subscriptions > t.pastDue) out.push(find(W, 'past_due', `${p.past_due_subscriptions} subscriptions are past due (threshold ${t.pastDue}).`));
  }
  const e = h.errors && h.errors.last_15_min;
  if (e) {
    if (e.webhook_server_errors > 0) out.push(find(C, 'webhook_errors', `${e.webhook_server_errors} payment webhook requests failed with a server error in 15 minutes. Razorpay retries for about a day; fix fast.`));
    if (e.requests >= t.minRequests && e.server_error_rate > t.errorRate) out.push(find(C, 'error_rate', `Server error rate ${(e.server_error_rate * 100).toFixed(1)}% over ${e.requests} requests in 15 minutes (threshold ${(t.errorRate * 100).toFixed(1)}%).`));
  }
  const a = h.last_24h;
  if (a && a.ai_calls >= 5 && (a.ai_failures / a.ai_calls) * 100 > t.aiFailPct) out.push(find(W, 'ai_failing', `${a.ai_failures} of ${a.ai_calls} AI calls failed in 24 hours (threshold ${t.aiFailPct}%). Check the Anthropic key or an outage.`));
  for (const s of t.expectServices) if (h.services && h.services[s] === false) out.push(find(W, `service_${s}`, `Integration "${s}" reports as not configured.`));
  return out;
}

const timed = async (fetcher, url, init = {}) => {
  const started = Date.now();
  try {
    const res = await fetcher(url, { ...init, signal: AbortSignal.timeout(15_000) });
    return { res, ms: Date.now() - started };
  } catch (err) { return { error: err.name === 'TimeoutError' ? 'timed out after 15 s' : err.message, ms: Date.now() - started }; }
};

/** Runs every probe. `fetcher` is injectable for tests. Returns { findings, checked, exit }. */
async function run(env = process.env, fetcher = fetch, now = Date.now()) {
  const t = thresholdsFrom(env);
  const site = (env.PROBE_SITE_URL || '').replace(/\/+$/, '');
  const api = (env.PROBE_API_BASE || '').replace(/\/+$/, '');
  const findings = []; const checked = [];
  if (!site && !api) return { findings: [find(C, 'nothing_to_probe', 'Set PROBE_SITE_URL and/or PROBE_API_BASE.')], checked, exit: 3 };

  const page = async (label, url, needJson) => {
    const r = await timed(fetcher, url);
    checked.push(label);
    if (r.error) return findings.push(find(C, 'site_down', `${label} unreachable: ${r.error} (${url}).`));
    if (r.res.status !== 200) return findings.push(find(C, 'site_down', `${label} returned HTTP ${r.res.status} (${url}).`));
    if (needJson) { const body = await r.res.json().catch(() => null); if (!body || !(Array.isArray(body.plans) || Array.isArray(body.data?.plans))) findings.push(find(C, 'site_api_bad', `${label} did not return a plans list (${url}).`)); }
    if (r.ms > t.slowMs) findings.push(find(W, 'slow', `${label} took ${r.ms} ms (threshold ${t.slowMs} ms).`));
  };
  if (site) {
    await page('site home page', `${site}/`);
    await page('site pricing page', `${site}/pricing`);
    await page('public plans API (through the site proxy)', `${site}/api/research/plans`, true);
  }
  if (api) {
    const base = api.replace(/\/api\/v1$/, '');
    await page('service /health', `${base}/health`);
    if (!env.PROBE_STAFF_TOKEN) {
      checked.push('staff health: NOT RUN (no PROBE_STAFF_TOKEN)');
      findings.push(find(W, 'staff_health_not_run', 'PROBE_STAFF_TOKEN is not set, so quota, jobs, payments and error rates are NOT being checked.'));
    } else {
      const r = await timed(fetcher, `${api}/media/staff/research/health`, { headers: { Authorization: `Bearer ${env.PROBE_STAFF_TOKEN}` } });
      checked.push('staff health');
      if (r.error) findings.push(find(C, 'staff_health_down', `Staff health page unreachable: ${r.error}.`));
      else if (r.res.status === 401 || r.res.status === 403) findings.push(find(C, 'monitoring_blind', `Staff health refused the probe (HTTP ${r.res.status}). The token expired or lacks research.read; alerts below are NOT being evaluated.`));
      else if (r.res.status !== 200) findings.push(find(C, 'staff_health_down', `Staff health returned HTTP ${r.res.status}.`));
      else {
        const body = await r.res.json().catch(() => null);
        const h = body && (body.data || body);
        if (!h || !h.quota) findings.push(find(C, 'staff_health_bad', 'Staff health returned an unexpected body.'));
        else findings.push(...evaluateHealth(h, t, now));
      }
    }
  }
  const exit = findings.some((f) => f.severity === C) ? 2 : findings.length ? 1 : 0;
  return { findings, checked, exit };
}

async function main() {
  const json = process.argv.includes('--json');
  const r = await run();
  if (json) console.log(JSON.stringify({ ok: r.exit === 0, exit: r.exit, checked: r.checked, findings: r.findings, at: new Date().toISOString() }));
  else {
    for (const f of r.findings) console.log(`${f.severity.toUpperCase()} ${f.code}: ${f.message}`);
    console.log(r.exit === 0 ? `OK (${r.checked.length} checks: ${r.checked.join('; ')})` : `PROBLEMS: ${r.findings.length} (${r.findings.filter((f) => f.severity === C).length} critical)`);
  }
  process.exitCode = r.exit;
}

module.exports = { evaluateHealth, run, thresholdsFrom };
if (require.main === module) main().catch((err) => { console.log(`CRITICAL probe_crashed: ${err.message}`); process.exit(2); });
