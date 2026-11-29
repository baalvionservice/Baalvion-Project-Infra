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

async function call(method, url, body) {
    if (!isConfigured()) throw new ProviderError('FAL_KEY is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const target = new URL(url);
    // Status/result URLs come back from fal; never follow one to another host with our key on it.
    if (target.origin !== new URL(config.fal.queueBase).origin) throw new ProviderError(`refusing non-fal URL ${target.origin}`);

    let res;
    try {
        res = await fetch(target, {
            method,
            headers: { Authorization: `Key ${config.fal.key}`, ...(body ? { 'Content-Type': 'application/json' } : {}), Accept: 'application/json' },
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
        throw new ProviderError(`fal ${res.status}: ${detail}`, {
            status: res.status,
            retryable: res.status === 429 || res.status >= 500,
            code: res.status === 422 ? 'PROVIDER_REJECTED_INPUT' : 'PROVIDER_ERROR',
        });
    }
    return json;
}

async function submit(endpoint, input, { webhookUrl } = {}) {
    const url = new URL(`${config.fal.queueBase}/${endpoint}`);
    if (webhookUrl) url.searchParams.set('fal_webhook', webhookUrl);
    const r = await call('POST', url.toString(), input);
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

module.exports = { name: 'fal', isConfigured, submit, status, result, cancel, verifyWebhook, ProviderError };
