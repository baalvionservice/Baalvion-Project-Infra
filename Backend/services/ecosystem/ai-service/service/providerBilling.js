'use strict';
// Reconciles our estimated provider cost with what was actually billed, and watches provider
// balances so nobody learns about an empty account from failing generations. Runware returns
// each cost with its result; fal reports it later through its billing API; Replicate reports
// neither.
const db = require('../db/pool');
const config = require('../config/appConfig');
const adapters = require('../providers');
const providers = require('./providers');

// Billing data can lag; look at requests finished at least 10 minutes ago and give up after 3
// days.
async function reconcile({ limit = 50 } = {}) {
    const fal = adapters.get('fal');
    const { values } = await providers.credentials('fal');
    if (!values.billing_key) return { reconciled: 0, skipped: 'no billing key' };
    const { rows } = await db.query(
        `SELECT id, provider_request_id, created_at FROM generation_jobs
         WHERE provider = 'fal' AND provider_request_id IS NOT NULL AND provider_billed_at IS NULL
           AND completed_at < now() - interval '10 minutes' AND completed_at > now() - interval '3 days'
         ORDER BY completed_at LIMIT $1`,
        [limit],
    );
    if (!rows.length) return { reconciled: 0 };
    const start = new Date(Math.min(...rows.map((r) => new Date(r.created_at).getTime())) - 3600_000);
    const events = await fal.billingEvents(values, rows.map((r) => r.provider_request_id), start);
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

const balanceCache = new Map();
async function balanceFor(providerId) {
    const provider = await providers.get(providerId);
    const adapter = adapters.get(provider?.adapter);
    if (!adapter?.balance) return null;
    const hit = balanceCache.get(providerId);
    if (hit && Date.now() - hit.at < 5 * 60_000) return hit.value;
    let value;
    try {
        const { values } = await providers.credentials(providerId);
        const b = await adapter.balance(values);
        if (!b) return null;
        value = { provider: providerId, amount: b.amount, currency: b.currency, low: b.amount !== null && b.amount < config.fal.lowBalanceUsd, threshold: config.fal.lowBalanceUsd };
    } catch (err) {
        value = { provider: providerId, error: String(err.message).slice(0, 200) };
    }
    balanceCache.set(providerId, { at: Date.now(), value });
    return value;
}

async function balances() {
    const all = await providers.all();
    const out = [];
    for (const id of all.keys()) {
        if (!(await providers.configured(id))) continue;
        const b = await balanceFor(id);
        if (b) out.push(b);
    }
    return out;
}

async function blockedRecently() {
    const { rows } = await db.query(
        `SELECT provider, COUNT(*)::int AS n, MAX(completed_at) AS last FROM generation_jobs
         WHERE error_code = 'PROVIDER_ACCOUNT_BLOCKED' AND completed_at > now() - interval '1 hour' GROUP BY provider`,
    );
    return rows.map((r) => ({ provider: r.provider, count: r.n, last: r.last }));
}

module.exports = { reconcile, balanceFor, balances, blockedRecently };
