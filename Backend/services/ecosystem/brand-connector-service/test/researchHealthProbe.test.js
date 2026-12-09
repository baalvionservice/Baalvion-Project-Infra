const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateHealth, run, thresholdsFrom } = require('../scripts/research-health-probe.cjs');

const NOW = Date.UTC(2026, 11, 2, 12, 0, 0);
const hoursAgo = (h) => new Date(NOW - h * 3_600_000).toISOString();
const healthy = () => ({
  quota: { used: 1000, budget: 8000, left: 7000, public_used: 100, public_budget: 3000 },
  jobs: { auto_refresh_on: true, channels: 10, channels_overdue: 0, newest_snapshot_at: hoursAgo(3), connections_overdue: 0 },
  payments_24h: { by_status: { captured: 4 }, past_due_subscriptions: 0 },
  errors: { last_15_min: { requests: 200, server_errors: 0, server_error_rate: 0, webhook_server_errors: 0 } },
  people: { connected_channels: 20 },
  last_24h: { ai_calls: 10, ai_failures: 0 },
  services: { youtube: true, payments: true, ai: true, google_connect: true },
});
const codes = (h, t) => evaluateHealth(h, t, NOW).map((f) => f.code);

test('a healthy page raises nothing', () => assert.deepEqual(codes(healthy()), []));

test('quota: warns at 80% and when exhausted, silent below', () => {
  const h = healthy(); h.quota = { used: 6400, budget: 8000, left: 1600, public_used: 0, public_budget: 3000 };
  assert.deepEqual(codes(h), ['quota_high']);
  h.quota = { used: 6399, budget: 8000, left: 1601, public_used: 0, public_budget: 3000 };
  assert.deepEqual(codes(h), []);
  h.quota = { used: 8000, budget: 8000, left: 0, public_used: 0, public_budget: 3000 };
  assert.deepEqual(codes(h), ['quota_exhausted']);
  h.quota = { used: 10, budget: 8000, left: 7990, public_used: 3000, public_budget: 3000 };
  assert.deepEqual(codes(h), ['quota_public_exhausted']);
});

test('searches: their own warnings', () => {
  const at = (searches, pub = 0) => { const h = healthy(); h.quota = { used: 0, budget: 8000, left: 8000, public_used: 0, public_budget: 3000, searches, search_budget: 100, searches_left: 100 - searches, public_searches: pub, public_search_budget: 60 }; return codes(h); };
  assert.deepEqual(at(79), []);
  assert.deepEqual(at(80), ['searches_high']);
  assert.deepEqual(at(100), ['searches_exhausted']);
  assert.deepEqual(at(60, 60), ['searches_public_exhausted']);
});

test('jobs: overdue channels and a stale newest snapshot', () => {
  const h = healthy(); h.jobs.channels_overdue = 2;
  assert.deepEqual(codes(h), ['channels_overdue']);
  const s = healthy(); s.jobs.newest_snapshot_at = hoursAgo(30);
  assert.deepEqual(codes(s), ['snapshot_stale']);
  const none = healthy(); none.jobs.newest_snapshot_at = null;
  assert.deepEqual(codes(none), ['snapshot_stale']);
  const off = healthy(); off.jobs.auto_refresh_on = false; off.jobs.channels_overdue = 9; off.jobs.newest_snapshot_at = hoursAgo(90);
  assert.deepEqual(codes(off), [], 'with the job off, overdue is expected and not an alert');
  assert.deepEqual(codes(off, thresholdsFrom({ PROBE_EXPECT_AUTO: 'true' })), ['auto_off']);
});

test('connected channels not syncing: only above the percentage', () => {
  const h = healthy(); h.jobs.connections_overdue = 2; // 10% of 20: not above
  assert.deepEqual(codes(h), []);
  h.jobs.connections_overdue = 3;
  assert.deepEqual(codes(h), ['connections_overdue']);
});

test('payments: failures and past due', () => {
  const h = healthy(); h.payments_24h = { by_status: { failed: 5, captured: 1 }, past_due_subscriptions: 6 };
  assert.deepEqual(codes(h).sort(), ['past_due', 'payments_failed']);
  h.payments_24h = { by_status: { failed: 4 }, past_due_subscriptions: 5 };
  assert.deepEqual(codes(h), []);
});

test('errors: webhook failures are critical, error rate needs enough traffic', () => {
  const h = healthy(); h.errors.last_15_min.webhook_server_errors = 1;
  const f = evaluateHealth(h, thresholdsFrom({}), NOW);
  assert.equal(f[0].code, 'webhook_errors'); assert.equal(f[0].severity, 'critical');
  const r = healthy(); r.errors.last_15_min = { requests: 100, server_errors: 3, server_error_rate: 0.03, webhook_server_errors: 0 };
  assert.deepEqual(codes(r), ['error_rate']);
  const few = healthy(); few.errors.last_15_min = { requests: 10, server_errors: 5, server_error_rate: 0.5, webhook_server_errors: 0 };
  assert.deepEqual(codes(few), [], 'too few requests to judge');
});

test('AI failures and expected integrations', () => {
  const h = healthy(); h.last_24h = { ai_calls: 10, ai_failures: 3 };
  assert.deepEqual(codes(h), ['ai_failing']);
  const s = healthy(); s.services.payments = false; s.services.ai = false;
  assert.deepEqual(codes(s), [], 'not expected unless asked');
  assert.deepEqual(codes(s, thresholdsFrom({ PROBE_EXPECT_SERVICES: 'payments, ai' })).sort(), ['service_ai', 'service_payments']);
});

test('thresholds can be changed from the environment, bad values fall back', () => {
  const t = thresholdsFrom({ PROBE_QUOTA_PCT: '50', PROBE_FAILED_PAYMENTS: 'abc' });
  assert.equal(t.quotaPct, 50); assert.equal(t.failedPayments, 5);
});

// ---- run(): the network side, with a fake fetch ----
const reply = (status, body) => ({ status, json: async () => body });
const fakeFetch = (routes) => async (url, init) => {
  const hit = Object.entries(routes).filter(([k]) => url.endsWith(k)).sort((x, y) => y[0].length - x[0].length)[0];
  if (!hit) return reply(404, {});
  const v = hit[1];
  if (v instanceof Error) throw v;
  return typeof v === 'function' ? v(init) : v;
};
const ok = { '/': reply(200, {}), '/pricing': reply(200, {}), '/api/research/plans': reply(200, { plans: [] }) };

test('run: nothing configured is its own exit code', async () => {
  const r = await run({}, fakeFetch({}), NOW);
  assert.equal(r.exit, 3);
});

test('run: a healthy site exits 0', async () => {
  const r = await run({ PROBE_SITE_URL: 'https://x.test' }, fakeFetch(ok), NOW);
  assert.equal(r.exit, 0); assert.equal(r.checked.length, 3);
});

test('run: site down (connection error, 500, bad plans body) is critical', async () => {
  let r = await run({ PROBE_SITE_URL: 'https://x.test' }, fakeFetch({ ...ok, '/': new Error('ECONNREFUSED') }), NOW);
  assert.equal(r.exit, 2); assert.match(r.findings[0].message, /ECONNREFUSED/);
  r = await run({ PROBE_SITE_URL: 'https://x.test' }, fakeFetch({ ...ok, '/pricing': reply(500, {}) }), NOW);
  assert.equal(r.exit, 2); assert.match(r.findings[0].message, /HTTP 500/);
  r = await run({ PROBE_SITE_URL: 'https://x.test' }, fakeFetch({ ...ok, '/api/research/plans': reply(200, { nope: 1 }) }), NOW);
  assert.equal(r.exit, 2); assert.equal(r.findings[0].code, 'site_api_bad');
});

test('run: staff health is evaluated and the token is sent but never reported', async () => {
  let sentAuth = '';
  const routes = { '/health': reply(200, {}), '/media/staff/research/health': (init) => { sentAuth = init.headers.Authorization; return reply(200, { data: { ...healthy(), payments_24h: { by_status: { failed: 9 }, past_due_subscriptions: 0 } } }); } };
  const r = await run({ PROBE_API_BASE: 'https://svc.test/api/v1', PROBE_STAFF_TOKEN: 'SECRET-TOKEN' }, fakeFetch(routes), NOW);
  assert.equal(sentAuth, 'Bearer SECRET-TOKEN');
  assert.equal(r.exit, 1); assert.equal(r.findings[0].code, 'payments_failed');
  assert.ok(!JSON.stringify(r).includes('SECRET-TOKEN'));
});

test('run: without a token the staff checks are reported as NOT RUN, not as fine', async () => {
  const r = await run({ PROBE_API_BASE: 'https://svc.test/api/v1' }, fakeFetch({ '/health': reply(200, {}) }), NOW);
  assert.equal(r.exit, 1); assert.equal(r.findings[0].code, 'staff_health_not_run');
});

test('run: a refused or broken staff health page is critical (monitoring blind)', async () => {
  let r = await run({ PROBE_API_BASE: 'https://svc.test/api/v1', PROBE_STAFF_TOKEN: 't' }, fakeFetch({ '/health': reply(200, {}), '/media/staff/research/health': reply(401, {}) }), NOW);
  assert.equal(r.exit, 2); assert.equal(r.findings[0].code, 'monitoring_blind');
  r = await run({ PROBE_API_BASE: 'https://svc.test/api/v1', PROBE_STAFF_TOKEN: 't' }, fakeFetch({ '/health': reply(200, {}), '/media/staff/research/health': reply(502, {}) }), NOW);
  assert.equal(r.exit, 2); assert.equal(r.findings[0].code, 'staff_health_down');
});

test('run: service down is critical', async () => {
  const r = await run({ PROBE_API_BASE: 'https://svc.test/api/v1', PROBE_STAFF_TOKEN: 't' }, fakeFetch({ '/health': new Error('ECONNREFUSED'), '/media/staff/research/health': new Error('ECONNREFUSED') }), NOW);
  assert.equal(r.exit, 2);
});
