'use strict';
// Reconciles our estimated provider cost with what fal actually billed, and watches the fal
// balance so nobody learns about an empty account from failing generations.
const db = require('../db/pool');
const config = require('../config/appConfig');
const fal = require('../providers/fal');

// Billing data can lag; look at requests finished at least 10 minutes ago and give up after 3
// days (fal's billing-events window is 90 days, but a charge that has not appeared by then is
// not coming).
async function reconcile({ limit = 50 } = {}) {
    if (!fal.billingConfigured()) return { reconciled: 0, skipped: 'no billing key' };
    const { rows } = await db.query(
        `SELECT id, provider_request_id, created_at FROM generation_jobs
         WHERE provider = 'fal' AND provider_request_id IS NOT NULL AND provider_billed_at IS NULL
           AND completed_at < now() - interval '10 minutes' AND completed_at > now() - interval '3 days'
         ORDER BY completed_at LIMIT $1`,
        [limit],
    );
    if (!rows.length) return { reconciled: 0 };
    const start = new Date(Math.min(...rows.map((r) => new Date(r.created_at).getTime())) - 3600_000);
    const events = await fal.billingEvents(rows.map((r) => r.provider_request_id), start);
    const byRequest = new Map();
    for (const e of events) byRequest.set(e.requestId, (byRequest.get(e.requestId) || 0) + e.usdMicros);
    let reconciled = 0;
    for (const r of rows) {
        if (!byRequest.has(r.provider_request_id)) continue;
        await db.query('UPDATE generation_jobs SET provider_billed_usd_micros = $2, provider_billed_at = now() WHERE id = $1', [r.id, byRequest.get(r.provider_request_id)]);
        reconciled += 1;
    }
    return { reconciled };
}

let cached = null;
let cachedAt = 0;
async function balance() {
    if (!fal.billingConfigured()) return { configured: false };
    if (cached && Date.now() - cachedAt < 5 * 60_000) return cached;
    try {
        const b = await fal.balance();
        cached = { configured: true, amount: b.amount, currency: b.currency, low: b.amount !== null && b.amount < config.fal.lowBalanceUsd, threshold: config.fal.lowBalanceUsd };
    } catch (err) {
        cached = { configured: true, error: String(err.message).slice(0, 200) };
    }
    cachedAt = Date.now();
    return cached;
}

async function blockedRecently() {
    const { rows: [r] } = await db.query(
        "SELECT COUNT(*)::int AS n, MAX(completed_at) AS last FROM generation_jobs WHERE error_code = 'PROVIDER_ACCOUNT_BLOCKED' AND completed_at > now() - interval '1 hour'",
    );
    return { count: r.n, last: r.last };
}

module.exports = { reconcile, balance, blockedRecently };
