'use strict';
// Request outcomes for the research routes, kept in memory per minute for the last hour. It answers "are we returning errors right now?" on the
// staff health page. It is per process (it resets on restart and each copy of the service counts its own traffic), so it is a signal, not a ledger.
const MINUTES = 60;
const buckets = new Map(); // minute number -> { total, e5xx, e429, e401, webhook_total, webhook_5xx }

const minuteOf = (now) => Math.floor(now / 60_000);
const bucket = (now) => {
    const m = minuteOf(now);
    let b = buckets.get(m);
    if (!b) {
        b = { total: 0, e5xx: 0, e429: 0, e401: 0, webhook_total: 0, webhook_5xx: 0 };
        buckets.set(m, b);
        for (const k of buckets.keys()) if (k <= m - MINUTES) buckets.delete(k);
    }
    return b;
};

const record = (status, { webhook = false, now = Date.now() } = {}) => {
    const b = bucket(now);
    b.total += 1;
    if (status >= 500) b.e5xx += 1; else if (status === 429) b.e429 += 1; else if (status === 401) b.e401 += 1;
    if (webhook) { b.webhook_total += 1; if (status >= 500) b.webhook_5xx += 1; }
};

/** Totals over the last `minutes` minutes (the current minute included). */
const summary = (minutes = 15, now = Date.now()) => {
    const from = minuteOf(now) - minutes + 1;
    const out = { minutes, requests: 0, server_errors: 0, rate_limited: 0, unauthorized: 0, webhook_requests: 0, webhook_server_errors: 0 };
    for (const [m, b] of buckets) {
        if (m < from) continue;
        out.requests += b.total; out.server_errors += b.e5xx; out.rate_limited += b.e429; out.unauthorized += b.e401;
        out.webhook_requests += b.webhook_total; out.webhook_server_errors += b.webhook_5xx;
    }
    out.server_error_rate = out.requests ? Math.round((out.server_errors / out.requests) * 10000) / 10000 : 0;
    return out;
};

/** Express middleware: counts the outcome of every request that passes through it. */
const middleware = (req, res, next) => {
    res.on('finish', () => record(res.statusCode, { webhook: req.path === '/billing/webhook' }));
    next();
};

const reset = () => buckets.clear();

module.exports = { record, summary, middleware, reset };
