'use strict';
// Black Forest Labs (FLUX): submit, then poll the address the reply gives. Read from docs.bfl.ai on
// 2026-11-30. Result links last ten minutes; the worker copies the file as soon as it is ready.
const config = require('../config/appConfig');
const { request, classify, refusal, ProviderError } = require('./base');

const NAME = 'bfl';
const base = () => config.bfl.base;
const CREDIT_USD_MICROS = 10_000;

const own = (host) => host === 'bfl.ai' || host.endsWith('.bfl.ai');
// The key is only ever sent to the configured API or another of the company's own hosts.
function trusted(url) {
    const u = new URL(url);
    if (u.origin !== new URL(base()).origin && !(u.protocol === 'https:' && own(u.hostname))) throw new ProviderError(`refusing non-${NAME} URL ${u.origin}`);
    return u.toString();
}

async function call(method, url, { key, body, timeoutMs = 20_000 } = {}) {
    if (!key) throw new ProviderError('BFL key is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const res = await request(NAME, method, trusted(url), { headers: { 'x-key': key }, body, timeoutMs });
    if (res.ok) return res.json;
    const d = res.json?.detail;
    const detail = typeof d === 'string' ? d : d ? JSON.stringify(d) : res.text.slice(0, 300);
    throw refusal(NAME, res.status, detail, classify(res.status, detail));
}

// BFL takes a link or bare base64, not a data URI.
const asImage = (url) => url.replace(/^data:[^;,]+;base64,/, '');

async function submit({ model, input, creds, timeoutMs }) {
    const { input_image: inputImage, images, ...fields } = input;
    const body = { ...fields, ...(inputImage ? { input_image: asImage(inputImage) } : {}), ...(images?.length ? { images: images.map(asImage) } : {}) };
    const r = await call('POST', `${base()}/v1/${model.providerModelId}`, { key: creds.api_key, body, timeoutMs });
    if (!r?.id || !r.polling_url) throw new ProviderError('BFL returned no polling address', { accepted: 'unknown' });
    return { requestId: r.id, statusUrl: r.polling_url, responseUrl: r.polling_url, cancelUrl: null };
}

async function status(job, creds, timeoutMs) {
    const r = await call('GET', job.provider_status_url, { key: creds.api_key, timeoutMs });
    if (r.status === 'Ready') return { state: 'completed', result: r };
    if (r.status === 'Request Moderated' || r.status === 'Content Moderated') return { state: 'failed', error: r.status, errorType: 'content_policy_violation' };
    if (['Error', 'Task not found', 'Failed', 'No Card Generated'].includes(r.status)) return { state: 'failed', error: r.status, errorType: r.status };
    return { state: r.status === 'Pending' ? 'queued' : 'running' };
}

const result = (job, creds, timeoutMs) => call('GET', job.provider_response_url, { key: creds.api_key, timeoutMs });

const credits = (creds) => call('GET', `${base()}/v1/credits`, { key: creds.api_key });

async function test(creds) {
    const r = await credits(creds);
    return { ok: true, detail: typeof r?.credits === 'number' ? `Key accepted; ${r.credits} credits left.` : 'Key accepted.' };
}

async function balance(creds) {
    if (!creds.api_key) return null;
    const r = await credits(creds);
    return typeof r?.credits === 'number' ? { amount: (r.credits * CREDIT_USD_MICROS) / 1e6, currency: 'USD' } : null;
}

module.exports = {
    id: NAME,
    credentialSpec: [{ name: 'api_key', env: 'BFL_API_KEY', required: true, label: 'API key' }],
    outputHost: (host) => host.startsWith('delivery') && own(host),
    outputHeaders: () => ({}),
    supportsCancel: false,
    webhookUrl: () => undefined,
    billedUsdMicros: (raw) => (typeof raw?.cost === 'number' ? Math.round(raw.cost * CREDIT_USD_MICROS) : null),
    submit, status, result, cancel: async () => {}, test, balance,
};
