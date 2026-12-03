'use strict';
// Runway developer API: tasks that are polled. Read from docs.dev.runwayml.com on 2026-11-30.
const config = require('../config/appConfig');
const { request, classify, refusal, ProviderError } = require('./base');

const NAME = 'runway';
const base = () => config.runway.base;
const VERSION = '2024-11-06';
const PATH = { text_to_video: '/v1/text_to_video', image_to_video: '/v1/image_to_video', text_to_image: '/v1/text_to_image' };
// Data URIs are limited to 5 MB encoded.
const MAX_DATA_URI = 5 * 1024 * 1024;
const CREDIT_USD_MICROS = 10_000;

async function call(method, url, { key, body, timeoutMs = 20_000 } = {}) {
    if (!key) throw new ProviderError('Runway key is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const res = await request(NAME, method, url, { headers: { Authorization: `Bearer ${key}`, 'X-Runway-Version': VERSION }, body, timeoutMs, origin: base() });
    if (res.ok) return res.json;
    // The error body is not documented, so whatever it holds is only logged.
    const detail = res.json?.error || res.json?.message || res.text.slice(0, 300);
    throw refusal(NAME, res.status, typeof detail === 'string' ? detail : JSON.stringify(detail), classify(res.status, String(detail)));
}

async function submit({ model, input, creds, timeoutMs }) {
    if (input.promptImage?.startsWith('data:') && input.promptImage.length > MAX_DATA_URI) {
        throw new ProviderError('Runway takes an inline image of at most about 3.3 MB', { code: 'PROVIDER_REJECTED_INPUT' });
    }
    const r = await call('POST', `${base()}${PATH[model.task]}`, { key: creds.api_key, body: { model: model.providerModelId, ...input }, timeoutMs });
    if (!r?.id) throw new ProviderError('Runway returned no task id', { accepted: 'unknown' });
    const task = `${base()}/v1/tasks/${encodeURIComponent(r.id)}`;
    return { requestId: r.id, statusUrl: task, responseUrl: task, cancelUrl: task };
}

async function status(job, creds, timeoutMs) {
    const r = await call('GET', job.provider_status_url, { key: creds.api_key, timeoutMs });
    if (r.status === 'SUCCEEDED') return { state: 'completed', result: r };
    if (r.status === 'FAILED' || r.status === 'CANCELLED') {
        const code = String(r.failureCode || r.status);
        return { state: 'failed', error: String(r.failure || code).slice(0, 500), errorType: /^(INPUT_PREPROCESSING\.)?SAFETY/.test(code) ? 'content_policy_violation' : code };
    }
    return { state: r.status === 'RUNNING' ? 'running' : 'queued' };
}

const result = (job, creds, timeoutMs) => call('GET', job.provider_response_url, { key: creds.api_key, timeoutMs });

async function cancel(job, creds) {
    if (!job.provider_cancel_url) return;
    try {
        await call('DELETE', job.provider_cancel_url, { key: creds.api_key });
    } catch (err) {
        if (err.status !== 404 && err.status !== 409) throw err;
    }
}

const organisation = (creds) => call('GET', `${base()}/v1/organization`, { key: creds.api_key });

async function test(creds) {
    const r = await organisation(creds);
    return { ok: true, detail: typeof r?.creditBalance === 'number' ? `Key accepted; ${r.creditBalance} credits left.` : 'Key accepted.' };
}

async function balance(creds) {
    if (!creds.api_key) return null;
    const r = await organisation(creds);
    return typeof r?.creditBalance === 'number' ? { amount: (r.creditBalance * CREDIT_USD_MICROS) / 1e6, currency: 'USD' } : null;
}

module.exports = {
    id: NAME,
    credentialSpec: [{ name: 'api_key', env: 'RUNWAY_API_KEY', required: true, label: 'API key' }],
    // Only hosts shown in Runway's documentation. Add others with RUNWAY_OUTPUT_HOSTS if a test run is refused.
    outputHost: (host) => config.runway.outputHosts.includes(host),
    outputHeaders: () => ({}),
    supportsCancel: true,
    webhookUrl: () => undefined,
    billedUsdMicros: (raw) => (typeof raw?.cost?.credits === 'number' ? raw.cost.credits * CREDIT_USD_MICROS : null),
    submit, status, result, cancel, test, balance,
};
