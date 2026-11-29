'use strict';
const crypto = require('node:crypto');
const config = require('../config/appConfig');

class ProviderError extends Error {
    constructor(message, { retryable = false, status = null, code = 'PROVIDER_ERROR' } = {}) {
        super(message);
        this.retryable = retryable;
        this.status = status;
        this.code = code;
    }
}

const isConfigured = () => Boolean(config.fal.key);

// 403 on submit is fal refusing the account itself: balance below the lock threshold, a
// spending limit, or a key that may not use the model. Every job will fail until a human acts.
function classify(status, type, detail) {
    if (/content_policy_violation/.test(`${type} ${detail}`)) return 'CONTENT_BLOCKED';
    if (status === 403 || status === 401) return 'PROVIDER_ACCOUNT_BLOCKED';
    if (status === 422) return 'PROVIDER_REJECTED_INPUT';
    return 'PROVIDER_ERROR';
}

async function call(method, url, body, { key = config.fal.key, origin = config.fal.queueBase, headers = {} } = {}) {
    if (!key) throw new ProviderError('FAL_KEY is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const target = new URL(url);
    // Status/result URLs come back from fal; never follow one to another host with our key on it.
    if (target.origin !== new URL(origin).origin) throw new ProviderError(`refusing non-fal URL ${target.origin}`);

    let res;
    try {
        res = await fetch(target, {
            method,
            headers: { Authorization: `Key ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}), Accept: 'application/json', ...headers },
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(config.fal.requestTimeoutMs),
        });
    } catch (err) {
        throw new ProviderError(`fal unreachable: ${err.message}`, { retryable: true });
    }
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (!res.ok) {
        const detail = json?.detail ? (typeof json.detail === 'string' ? json.detail : JSON.stringify(json.detail).slice(0, 500)) : text.slice(0, 300);
        const type = json?.type || json?.error_type || res.headers.get('x-fal-error-type') || '';
        throw new ProviderError(`fal ${res.status}${type ? ` ${type}` : ''}: ${detail}`, {
            status: res.status,
            retryable: res.status === 429 || res.status >= 500,
            code: classify(res.status, type, detail),
        });
    }
    return json;
}

async function submit(endpoint, input, { webhookUrl } = {}) {
    const url = new URL(`${config.fal.queueBase}/${endpoint}`);
    if (webhookUrl) url.searchParams.set('fal_webhook', webhookUrl);
    const r = await call('POST', url.toString(), input, {
        headers: { 'X-Fal-Object-Lifecycle-Preference': JSON.stringify({ expiration_duration_seconds: config.fal.outputTtlSec }) },
    });
    if (!r?.request_id) throw new ProviderError('fal submit returned no request_id', { retryable: false });
    return { requestId: r.request_id, statusUrl: r.status_url, responseUrl: r.response_url, cancelUrl: r.cancel_url };
}

// fal states: IN_QUEUE, IN_PROGRESS, COMPLETED. A failed request is COMPLETED with an error.
async function status(job) {
    const r = await call('GET', job.provider_status_url);
    if (r.status === 'COMPLETED') {
        return r.error ? { state: 'failed', error: String(r.error).slice(0, 500), errorType: r.error_type || null } : { state: 'completed' };
    }
    return { state: r.status === 'IN_PROGRESS' ? 'running' : 'queued', queuePosition: r.queue_position ?? null };
}

async function result(job) {
    return call('GET', job.provider_response_url);
}

async function cancel(job) {
    if (!job.provider_cancel_url) return;
    try {
        await call('PUT', job.provider_cancel_url);
    } catch (err) {
        if (err.status !== 400 && err.status !== 404) throw err;
    }
}

// --- webhook signature (ED25519 over request_id, user_id, timestamp, sha256(body)) -------

let jwks = null;
let jwksAt = 0;
const JWKS_TTL_MS = 12 * 60 * 60 * 1000;

async function publicKeys({ refresh = false } = {}) {
    if (!refresh && jwks && Date.now() - jwksAt < JWKS_TTL_MS) return jwks;
    const res = await fetch(config.fal.jwksUrl, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`fal JWKS ${res.status}`);
    const body = await res.json();
    jwks = (body.keys || [])
        .filter((k) => k.x)
        .map((k) => crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: k.x }, format: 'jwk' }));
    jwksAt = Date.now();
    return jwks;
}

function signedMessage(headers, rawBody) {
    const requestId = headers['x-fal-webhook-request-id'];
    const userId = headers['x-fal-webhook-user-id'];
    const timestamp = headers['x-fal-webhook-timestamp'];
    const signature = headers['x-fal-webhook-signature'];
    if (!requestId || !userId || !timestamp || !signature) return null;
    const bodyHash = crypto.createHash('sha256').update(rawBody).digest('hex');
    return {
        message: Buffer.from([requestId, userId, timestamp, bodyHash].join('\n'), 'utf8'),
        signature: /^[0-9a-f]+$/i.test(signature) ? Buffer.from(signature, 'hex') : null,
        timestamp: Number(timestamp),
        requestId,
    };
}

async function verifyWebhook(headers, rawBody, { keys, now = Date.now() } = {}) {
    const m = signedMessage(headers, rawBody);
    if (!m || !m.signature || !Number.isFinite(m.timestamp)) return { ok: false, reason: 'missing_headers' };
    if (Math.abs(now / 1000 - m.timestamp) > 300) return { ok: false, reason: 'stale' };
    const tryKeys = (ks) => ks.some((k) => {
        try { return crypto.verify(null, m.message, k, m.signature); } catch { return false; }
    });
    if (tryKeys(keys || await publicKeys())) return { ok: true, requestId: m.requestId };
    // A rotated key would fail against a cached set; refetch once before rejecting.
    if (!keys && tryKeys(await publicKeys({ refresh: true }))) return { ok: true, requestId: m.requestId };
    return { ok: false, reason: 'bad_signature' };
}

// ---- platform API (api.fal.ai), read-only ------------------------------------------------

const platform = (path, key) => call('GET', `${config.fal.apiBase}${path}`, undefined, { key, origin: config.fal.apiBase });
const billingConfigured = () => Boolean(config.fal.billingKey);

async function balance() {
    const r = await platform('/v1/account/billing?expand=credits', config.fal.billingKey);
    return { amount: r?.credits?.current_balance ?? null, currency: r?.credits?.currency ?? 'USD' };
}

// Real charges for up to 50 requests, all pages. fal's default window is the last 24 hours, so
// `start` is always sent. Costs come as whole nano-USD; one USD micro is 1,000 nano.
async function billingEvents(requestIds, start) {
    const events = [];
    let cursor = null;
    for (let page = 0; page < 20; page += 1) {
        const q = new URLSearchParams({ start: new Date(start).toISOString(), request_id: requestIds.slice(0, 50).join(','), limit: '1000' });
        if (cursor) q.set('cursor', cursor);
        const r = await platform(`/v1/models/billing-events?${q}`, config.fal.billingKey);
        events.push(...(r?.billing_events || []));
        if (!r?.has_more || !r?.next_cursor) break;
        cursor = r.next_cursor;
    }
    return events.map((e) => ({
        requestId: e.request_id,
        endpointId: e.endpoint_id,
        unit: e.unit,
        quantity: e.quantity,
        usdMicros: Math.round(Number(e.cost_estimate_nano_usd || 0) / 1000),
        at: e.timestamp,
    }));
}

async function pricing(endpointIds) {
    const q = new URLSearchParams();
    for (const id of endpointIds) q.append('endpoint_id', id);
    const r = await platform(`/v1/models/pricing?${q}`, config.fal.billingKey || config.fal.key);
    return r?.prices || [];
}

module.exports = { name: 'fal', isConfigured, submit, status, result, cancel, verifyWebhook, ProviderError, billingConfigured, balance, billingEvents, pricing, classify };
