'use strict';
const crypto = require('node:crypto');
const config = require('../config/appConfig');
const { ProviderError, request, classify } = require('./base');

const NAME = 'fal';

async function call(method, url, { key, body, headers = {}, timeoutMs = config.fal.requestTimeoutMs, origin = config.fal.queueBase } = {}) {
    if (!key) throw new ProviderError('fal key is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const res = await request(NAME, method, url, { headers: { Authorization: `Key ${key}`, ...headers }, body, timeoutMs, origin });
    if (!res.ok) {
        const j = res.json;
        const detail = j?.detail ? (typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail).slice(0, 500)) : res.text.slice(0, 300);
        const type = j?.type || j?.error_type || res.headers.get('x-fal-error-type') || '';
        throw new ProviderError(`fal ${res.status}${type ? ` ${type}` : ''}: ${detail}`, {
            status: res.status,
            retryable: res.status === 429 || res.status >= 500,
            code: classify(res.status, `${type} ${detail}`),
            // fal never charges for server errors, so a 5xx is safe to resend.
            accepted: false,
        });
    }
    return res.json;
}

async function submit({ model, input, webhookUrl, creds, timeoutMs }) {
    const url = new URL(`${config.fal.queueBase}/${model.providerModelId}`);
    if (webhookUrl) url.searchParams.set('fal_webhook', webhookUrl);
    const r = await call('POST', url.toString(), {
        key: creds.api_key, body: input, timeoutMs,
        headers: { 'X-Fal-Object-Lifecycle-Preference': JSON.stringify({ expiration_duration_seconds: config.fal.outputTtlSec }) },
    });
    if (!r?.request_id) throw new ProviderError('fal submit returned no request_id', { accepted: 'unknown' });
    return { requestId: r.request_id, statusUrl: r.status_url, responseUrl: r.response_url, cancelUrl: r.cancel_url };
}

// fal states: IN_QUEUE, IN_PROGRESS, COMPLETED. A failed request is COMPLETED with an error.
async function status(job, creds, timeoutMs) {
    const r = await call('GET', job.provider_status_url, { key: creds.api_key, timeoutMs });
    if (r.status === 'COMPLETED') {
        return r.error ? { state: 'failed', error: String(r.error).slice(0, 500), errorType: r.error_type || null } : { state: 'completed' };
    }
    return { state: r.status === 'IN_PROGRESS' ? 'running' : 'queued' };
}

const result = (job, creds, timeoutMs) => call('GET', job.provider_response_url, { key: creds.api_key, timeoutMs });

async function cancel(job, creds) {
    if (!job.provider_cancel_url) return;
    try {
        await call('PUT', job.provider_cancel_url, { key: creds.api_key });
    } catch (err) {
        if (err.status !== 400 && err.status !== 404) throw err;
    }
}

// ---- platform API (api.fal.ai), read-only ------------------------------------------------

const platform = (path, key) => call('GET', `${config.fal.apiBase}${path}`, { key, origin: config.fal.apiBase });

async function balance(creds) {
    if (!creds.billing_key) return null;
    const r = await platform('/v1/account/billing?expand=credits', creds.billing_key);
    return { amount: r?.credits?.current_balance ?? null, currency: r?.credits?.currency ?? 'USD' };
}

// Real charges for up to 50 requests, all pages. fal's default window is the last 24 hours, so
// `start` is always sent. Costs come as whole nano-USD; one USD micro is 1,000 nano.
async function billingEvents(creds, requestIds, start) {
    const events = [];
    let cursor = null;
    for (let page = 0; page < 20; page += 1) {
        const q = new URLSearchParams({ start: new Date(start).toISOString(), request_id: requestIds.slice(0, 50).join(','), limit: '1000' });
        if (cursor) q.set('cursor', cursor);
        const r = await platform(`/v1/models/billing-events?${q}`, creds.billing_key);
        events.push(...(r?.billing_events || []));
        if (!r?.has_more || !r?.next_cursor) break;
        cursor = r.next_cursor;
    }
    return events.map((e) => ({ requestId: e.request_id, usdMicros: Math.round(Number(e.cost_estimate_nano_usd || 0) / 1000) }));
}

async function pricing(creds, endpointIds) {
    const q = new URLSearchParams();
    for (const id of endpointIds) q.append('endpoint_id', id);
    const r = await platform(`/v1/models/pricing?${q}`, creds.billing_key || creds.api_key);
    return r?.prices || [];
}

// The pricing endpoint needs no special permission, so it proves a key without spending.
async function test(creds) {
    const prices = await pricing({ api_key: creds.api_key }, ['fal-ai/flux/schnell']);
    return { ok: true, detail: `Key accepted; pricing returned ${prices.length} entry.` };
}

// --- webhook signature (ED25519 over request_id, user_id, timestamp, sha256(body)) -------

let jwks = null;
let jwksAt = 0;
const JWKS_TTL_MS = 12 * 60 * 60 * 1000;
// Anyone can post a badly signed webhook, so a forced refetch is allowed only this often.
const JWKS_REFRESH_GAP_MS = 60_000;
let forcedAt = 0;

async function publicKeys({ refresh = false } = {}) {
    if (!refresh && jwks && Date.now() - jwksAt < JWKS_TTL_MS) return jwks;
    const res = await fetch(config.fal.jwksUrl, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`fal JWKS ${res.status}`);
    const body = await res.json();
    jwks = (body.keys || []).filter((k) => k.x).map((k) => crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: k.x }, format: 'jwk' }));
    jwksAt = Date.now();
    return jwks;
}

async function verifyWebhook(headers, rawBody, { keys, now = Date.now() } = {}) {
    const requestId = headers['x-fal-webhook-request-id'];
    const userId = headers['x-fal-webhook-user-id'];
    const timestamp = headers['x-fal-webhook-timestamp'];
    const hex = headers['x-fal-webhook-signature'];
    if (!requestId || !userId || !timestamp || !hex || !/^[0-9a-f]+$/i.test(hex) || !Number.isFinite(Number(timestamp))) return { ok: false, reason: 'missing_headers' };
    if (Math.abs(now / 1000 - Number(timestamp)) > 300) return { ok: false, reason: 'stale' };
    const message = Buffer.from([requestId, userId, timestamp, crypto.createHash('sha256').update(rawBody).digest('hex')].join('\n'), 'utf8');
    const signature = Buffer.from(hex, 'hex');
    const tryKeys = (ks) => ks.some((k) => {
        try { return crypto.verify(null, message, k, signature); } catch { return false; }
    });
    if (tryKeys(keys || await publicKeys())) return { ok: true, requestId };
    // A rotated key would fail against a cached set; refetch once before rejecting.
    if (!keys && now - forcedAt > JWKS_REFRESH_GAP_MS) {
        forcedAt = now;
        if (tryKeys(await publicKeys({ refresh: true }))) return { ok: true, requestId };
    }
    return { ok: false, reason: 'bad_signature' };
}

module.exports = {
    id: NAME,
    credentialSpec: [
        { name: 'api_key', env: 'FAL_KEY', required: true, label: 'API key' },
        { name: 'billing_key', env: 'FAL_BILLING_KEY', required: false, label: 'Billing key (read-only, real costs and balance)' },
    ],
    outputHost: (host) => host === 'fal.media' || host.endsWith('.fal.media'),
    outputHeaders: () => ({}),
    supportsCancel: true,
    webhookUrl: (base, job) => `${base}/v1/webhooks/fal?job=${job.id}`,
    billedUsdMicros: () => null,
    submit, status, result, cancel, test, balance, billingEvents, pricing, verifyWebhook,
};
