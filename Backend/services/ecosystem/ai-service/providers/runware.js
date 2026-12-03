'use strict';
const crypto = require('node:crypto');
const config = require('../config/appConfig');
const { ProviderError, request, classify } = require('./base');

const NAME = 'runware';

// One endpoint; the body is an array of tasks and errors come back in `errors`.
async function call(tasks, { key, timeoutMs = 20_000 } = {}) {
    if (!key) throw new ProviderError('Runware key is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const res = await request(NAME, 'POST', `${config.runware.base}/v1`, { headers: { Authorization: `Bearer ${key}` }, body: tasks, timeoutMs, origin: config.runware.base });
    const error = res.json?.errors?.[0];
    if (!res.ok || (error && !res.json?.data)) {
        const detail = error ? `${error.code || ''} ${error.message || ''}`.trim() : res.text.slice(0, 300);
        const status = res.ok ? 400 : res.status;
        throw new ProviderError(`runware ${status}: ${detail}`, {
            status,
            retryable: status === 429 || status === 503,
            code: classify(status, detail),
            accepted: status < 500 || status === 503 ? false : 'unknown',
        });
    }
    return res.json || {};
}

async function submit({ model, input, webhookUrl, creds, timeoutMs }) {
    // A fresh id per attempt: Runware starts (and bills) a task for every one it receives.
    const taskUUID = crypto.randomUUID();
    await call([{
        ...input, model: model.providerModelId, taskUUID, deliveryMethod: 'async', includeCost: true, outputType: 'URL',
        ...(webhookUrl ? { webhookURL: webhookUrl } : {}),
    }], { key: creds.api_key, timeoutMs });
    return { requestId: taskUUID, statusUrl: null, responseUrl: null, cancelUrl: null };
}

async function poll(job, creds, timeoutMs) {
    const r = await call([{ taskType: 'getResponse', taskUUID: job.provider_request_id }], { key: creds.api_key, timeoutMs })
        .catch((err) => {
            // A task that failed is reported as an error on getResponse itself.
            if (err.status === 400) return { data: [], errors: [{ message: err.message }] };
            throw err;
        });
    const data = r.data || [];
    const done = data.filter((d) => d.status === 'success' || d.imageURL || d.videoURL || d.audioURL);
    return { done, processing: data.some((d) => d.status === 'processing'), errors: r.errors || [] };
}

async function status(job, creds, timeoutMs) {
    const { done, processing, errors } = await poll(job, creds, timeoutMs);
    const expected = Number(job.input?.params?.num_images || 1);
    if (done.length >= expected || (errors.length && done.length && !processing)) return { state: 'completed', result: { data: done } };
    if (errors.length && !done.length && !processing) {
        const error = String(errors[0].message || errors[0].code || 'failed').slice(0, 500);
        return { state: 'failed', error, errorType: classify(0, error) === 'CONTENT_BLOCKED' ? 'content_policy_violation' : errors[0].code || null };
    }
    return { state: 'running' };
}

const result = async (job, creds, timeoutMs) => ({ data: (await poll(job, creds, timeoutMs)).done });

async function accountDetails(creds) {
    const r = await call([{ taskType: 'accountManagement', taskUUID: crypto.randomUUID(), operation: 'getDetails' }], { key: creds.api_key });
    return r.data?.[0] || {};
}

async function test(creds) {
    const d = await accountDetails(creds);
    return { ok: true, detail: d.balance !== undefined ? `Key accepted; balance USD ${d.balance}.` : 'Key accepted.' };
}

async function balance(creds) {
    if (!creds.api_key) return null;
    const d = await accountDetails(creds);
    return d.balance === undefined ? null : { amount: d.balance, currency: 'USD' };
}

// Runware does not sign webhooks; the URL carries an HMAC only we can compute.
const webhookToken = (jobId) => crypto.createHmac('sha256', `runware:${config.secretsKey || 'dev-only-key'}`).update(jobId).digest('hex');

module.exports = {
    id: NAME,
    credentialSpec: [{ name: 'api_key', env: 'RUNWARE_API_KEY', required: true, label: 'API key' }],
    // Hosts seen in Runware's example responses.
    outputHost: (host) => /^(im|vm|am)\.runware\.ai$/.test(host),
    outputHeaders: () => ({}),
    // No cancel operation is documented.
    supportsCancel: false,
    webhookUrl: (b, job) => `${b}/v1/webhooks/runware?job=${job.id}&token=${webhookToken(job.id)}`,
    webhookToken,
    billedUsdMicros: (raw) => {
        const costs = (raw?.data || []).map((d) => d.cost).filter((c) => typeof c === 'number');
        return costs.length ? Math.round(costs.reduce((s, c) => s + c, 0) * 1e6) : null;
    },
    submit, status, result, cancel: async () => {}, test, balance,
};
