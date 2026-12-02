const test = require('node:test');
const assert = require('node:assert/strict');
const m = require('../service/researchMetrics');

test('counts outcomes per window and computes the server error rate', () => {
  m.reset();
  const t = Date.UTC(2026, 0, 1, 12, 0, 30);
  for (let i = 0; i < 90; i += 1) m.record(200, { now: t });
  for (let i = 0; i < 6; i += 1) m.record(500, { now: t });
  for (let i = 0; i < 3; i += 1) m.record(429, { now: t });
  m.record(401, { now: t });
  m.record(502, { webhook: true, now: t });
  const s = m.summary(15, t);
  assert.equal(s.requests, 101);
  assert.equal(s.server_errors, 7);
  assert.equal(s.rate_limited, 3);
  assert.equal(s.unauthorized, 1);
  assert.equal(s.webhook_requests, 1);
  assert.equal(s.webhook_server_errors, 1);
  assert.equal(s.server_error_rate, Math.round((7 / 101) * 10000) / 10000);
});

test('old minutes fall out of the window and out of memory', () => {
  m.reset();
  const t = Date.UTC(2026, 0, 1, 12, 0, 0);
  m.record(500, { now: t });
  assert.equal(m.summary(15, t + 10 * 60_000).server_errors, 1);
  assert.equal(m.summary(15, t + 16 * 60_000).server_errors, 0);
  m.record(200, { now: t + 61 * 60_000 }); // creating a new bucket prunes buckets older than an hour
  assert.equal(m.summary(60, t + 61 * 60_000).requests, 1);
});

test('an empty window has a zero rate, not NaN', () => {
  m.reset();
  assert.equal(m.summary().server_error_rate, 0);
});

test('middleware records the final status code', () => {
  m.reset();
  const handlers = {};
  const res = { statusCode: 503, on: (e, fn) => { handlers[e] = fn; } };
  m.middleware({ path: '/billing/webhook' }, res, () => {});
  handlers.finish();
  const s = m.summary();
  assert.equal(s.server_errors, 1);
  assert.equal(s.webhook_server_errors, 1);
});
