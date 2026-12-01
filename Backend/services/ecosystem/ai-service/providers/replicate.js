'use strict';
const crypto = require('node:crypto');
const config = require('../config/appConfig');
const { ProviderError, request, classify } = require('./base');

const NAME = 'replicate';
const base = () => config.replicate.base;

async function call(method, url, { key, body, headers = {}, timeoutMs = 20_000 } = {}) {
    if (!key) throw new ProviderError('Replicate token is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const res = await request(NAME, method, url, { headers: { Authorization: `Bearer ${key}`, ...headers }, body, timeoutMs, origin: base() });
    if (!res.ok) {
        const detail = res.json?.detail || res.json?.title || res.text.slice(0, 300);
        throw new ProviderError(`replicate ${res.status}: ${detail}`, {
            status: res.status,
            retryable: res.status === 429 || res.status === 503,
            code: classify(res.status, String(detail)),
            // 429, 4xx and 503 are refusals. Other server errors may have created the prediction.
            accepted: res.status < 500 || res.status === 503 ? false : 'unknown',
        });
    }
    return res.json;
}

async function submit({ model, input, webhookUrl, creds, timeoutMs, jobTimeoutSec }) {
    const [owner, name] = model.providerModelId.split('/');
    if (!owner || !name) throw new ProviderError('model id must be owner/name', { code: 'PROVIDER_REJECTED_INPUT' });
    const r = await call('POST', `${base()}/v1/models/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/predictions`, {
        key: creds.api_key,
        timeoutMs,
        // wait=1 returns almost at once instead of holding the request open for the result.
        headers: { Prefer: 'wait=1', ...(jobTimeoutSec ? { 'Cancel-After': `${jobTimeoutSec}s` } : {}) },
        body: { input, ...(webhookUrl ? { webhook: webhookUrl, webhook_events_filter: ['completed'] } : {}) },
    });
    if (!r?.id || !r.urls?.get) throw new ProviderError('Replicate returned no prediction id', { accepted: 'unknown' });
    return { requestId: r.id, statusUrl: r.urls.get, responseUrl: r.urls.get, cancelUrl: r.urls.cancel };
}

const STATES = { starting: 'queued', processing: 'running', succeeded: 'completed', failed: 'failed', canceled: 'failed', aborted: 'failed' };

async function status(job, creds, timeoutMs) {
    const r = await call('GET', job.provider_status_url, { key: creds.api_key, timeoutMs });
    const state = STATES[r.status] || 'running';
    if (state === 'completed') return { state, result: r };
    if (state === 'failed') {
        const error = String(r.error || r.status).slice(0, 500);
        return { state, error, errorType: classify(0, error) === 'CONTENT_BLOCKED' ? 'content_policy_violation' : r.status };
    }
    return { state };
}

const result = (job, creds, timeoutMs) => call('GET', job.provider_response_url, { key: creds.api_key, timeoutMs });

async function cancel(job, creds) {
    if (!job.provider_cancel_url) return;
    try {
        await call('POST', job.provider_cancel_url, { key: creds.api_key });
    } catch (err) {
        if (err.status !== 400 && err.status !== 404 && err.status !== 409) throw err;
    }
}

async function test(creds) {
    const r = await call('GET', `${base()}/v1/account`, { key: creds.api_key });
    return { ok: true, detail: `Token accepted${r?.username ? ` for account ${r.username}` : ''}.` };
}

// Signed content is "id.timestamp.body", HMAC-SHA256 with the base64-decoded part of the
// whsec_ secret, base64 encoded; the header may list several "v1,<sig>" values.
function verifyWebhook(headers, rawBody, secret, { now = Date.now() } = {}) {
    const id = headers['webhook-id'];
    const timestamp = headers['webhook-timestamp'];
    const given = headers['webhook-signature'];
    if (!secret || !id || !timestamp || !given) return { ok: false, reason: 'missing_headers' };
    if (!Number.isFinite(Number(timestamp)) || Math.abs(now / 1000 - Number(timestamp)) > 300) return { ok: false, reason: 'stale' };
    const key = Buffer.from(String(secret).split('_').pop(), 'base64');
    const expected = crypto.createHmac('sha256', key).update(`${id}.${timestamp}.`).update(rawBody).digest();
    const ok = String(given).split(' ').some((part) => {
        const sig = Buffer.from(part.split(',')[1] || '', 'base64');
        return sig.length === expected.length && crypto.timingSafeEqual(sig, expected);
    });
    return ok ? { ok: true } : { ok: false, reason: 'bad_signature' };
}

let cachedSecret = null;
async function webhookSecret(creds) {
    if (creds.webhook_secret) return creds.webhook_secret;
    if (cachedSecret) return cachedSecret;
    const r = await call('GET', `${base()}/v1/webhooks/default/secret`, { key: creds.api_key });
    cachedSecret = r?.key || null;
    return cachedSecret;
}

module.exports = {
    id: NAME,
    credentialSpec: [
        { name: 'api_key', env: 'REPLICATE_API_TOKEN', required: true, label: 'API token' },
        { name: 'webhook_secret', env: 'REPLICATE_WEBHOOK_SECRET', required: false, label: 'Webhook signing secret (fetched automatically if empty)' },
    ],
    outputHost: (host) => host === 'replicate.delivery' || host.endsWith('.replicate.delivery'),
    // Replicate requires the token to download output files; it only ever goes to its hosts.
    outputHeaders: (creds) => ({ Authorization: `Bearer ${creds.api_key}` }),
    supportsCancel: true,
    webhookUrl: (b, job) => `${b}/v1/webhooks/replicate?job=${job.id}`,
    // The prediction object carries run time but no price.
    billedUsdMicros: () => null,
    submit, status, result, cancel, test, verifyWebhook, webhookSecret,
};
