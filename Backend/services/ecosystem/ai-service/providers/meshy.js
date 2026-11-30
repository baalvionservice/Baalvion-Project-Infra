'use strict';
// Meshy image to 3D: tasks that are polled. Read from docs.meshy.ai on 2026-11-30. The download
// host is not named on those pages; set MESHY_OUTPUT_HOSTS if a test run is refused.
const config = require('../config/appConfig');
const { request, classify, refusal, ProviderError } = require('./base');

const NAME = 'meshy';
const base = () => config.meshy.base;
const PATH = '/openapi/v1/image-to-3d';

async function call(method, url, { key, body, timeoutMs = 20_000 } = {}) {
    if (!key) throw new ProviderError('Meshy key is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const res = await request(NAME, method, url, { headers: { Authorization: `Bearer ${key}` }, body, timeoutMs, origin: base() });
    if (res.ok) return res.json;
    const detail = res.json?.message || res.text.slice(0, 300);
    throw refusal(NAME, res.status, detail, classify(res.status, String(detail)));
}

async function submit({ model, input, creds, timeoutMs }) {
    const r = await call('POST', `${base()}${PATH}`, { key: creds.api_key, body: { ai_model: model.providerModelId, ...input }, timeoutMs });
    if (!r?.result) throw new ProviderError('Meshy returned no task id', { accepted: 'unknown' });
    const task = `${base()}${PATH}/${encodeURIComponent(r.result)}`;
    return { requestId: r.result, statusUrl: task, responseUrl: task, cancelUrl: task };
}

async function status(job, creds, timeoutMs) {
    const r = await call('GET', job.provider_status_url, { key: creds.api_key, timeoutMs });
    if (r.status === 'SUCCEEDED') return { state: 'completed', result: r };
    if (r.status === 'FAILED' || r.status === 'CANCELED') return { state: 'failed', error: String(r.task_error?.message || r.status).slice(0, 500), errorType: r.status };
    return { state: r.status === 'IN_PROGRESS' ? 'running' : 'queued' };
}

const result = (job, creds, timeoutMs) => call('GET', job.provider_response_url, { key: creds.api_key, timeoutMs });

// There is no cancel; deleting a pending task returns its credits.
async function cancel(job, creds) {
    if (!job.provider_cancel_url) return;
    try {
        await call('DELETE', job.provider_cancel_url, { key: creds.api_key });
    } catch (err) {
        if (err.status !== 404 && err.status !== 409) throw err;
    }
}

async function test(creds) {
    await call('GET', `${base()}${PATH}?page_size=1`, { key: creds.api_key });
    return { ok: true, detail: 'Key accepted.' };
}

module.exports = {
    id: NAME,
    credentialSpec: [{ name: 'api_key', env: 'MESHY_API_KEY', required: true, label: 'API key' }],
    outputHost: (host) => config.meshy.outputHosts.includes(host),
    outputHeaders: () => ({}),
    supportsCancel: false,
    webhookUrl: () => undefined,
    billedUsdMicros: () => null,
    submit, status, result, cancel, test,
};
