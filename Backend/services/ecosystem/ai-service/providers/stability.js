'use strict';
// Stability AI: multipart requests answered with the result itself. Read from docs.stability.ai on
// 2026-11-30. A model's provider id is "<path under /v2beta>" with "#<model>" where one is chosen.
const config = require('../config/appConfig');
const { request, classify, loadMedia, refusal, ProviderError } = require('./base');

const NAME = 'stability';
const base = () => config.stability.base;
const FILE_FIELDS = ['image', 'mask'];
const CREDIT_USD = 0.01;

async function call(method, path, { key, form, binary, accept, timeoutMs = 20_000 } = {}) {
    if (!key) throw new ProviderError('Stability key is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const res = await request(NAME, method, `${base()}${path}`, {
        headers: { Authorization: `Bearer ${key}`, ...(accept ? { Accept: accept } : {}) }, form, binary, timeoutMs, origin: base(),
    });
    if (res.ok) return res;
    const e = res.json || {};
    const detail = `${e.name || ''} ${(e.errors || [e.message]).filter(Boolean).join('; ') || res.text.slice(0, 300)}`.trim();
    // 403 is also how this provider says its filter refused the request.
    if (e.name === 'content_moderation') throw refusal(NAME, res.status, detail, 'CONTENT_BLOCKED');
    throw refusal(NAME, res.status, detail, classify(res.status, detail));
}

async function submit({ model, input, creds, timeoutMs }) {
    const [path, variant] = model.providerModelId.split('#');
    const form = new FormData();
    if (variant) form.set('model', variant);
    for (const [name, value] of Object.entries(input)) {
        if (value === undefined) continue;
        if (FILE_FIELDS.includes(name)) form.set(name, (await loadMedia(value, { maxBytes: 9 * 1024 * 1024 })).blob, name);
        else form.set(name, String(value));
    }
    const is3d = model.media === '3d';
    const res = await call('POST', `/v2beta/${path}`, { key: creds.api_key, form, binary: is3d, accept: is3d ? undefined : 'application/json', timeoutMs });
    if (is3d) return { files: res.bytes ? [{ kind: 'model3d', data: res.bytes, contentType: 'model/gltf-binary' }] : [] };
    const encoded = model.media === 'audio' ? res.json?.audio : res.json?.image;
    // CONTENT_FILTERED means the picture came back blurred.
    return { files: encoded ? [{ kind: model.media, data: Buffer.from(encoded, 'base64'), flagged: res.json.finish_reason === 'CONTENT_FILTERED' }] : [] };
}

const account = async (creds) => (await call('GET', '/v1/user/balance', { key: creds.api_key })).json;

async function test(creds) {
    const r = await account(creds);
    return { ok: true, detail: typeof r?.credits === 'number' ? `Key accepted; ${r.credits.toFixed(1)} credits left.` : 'Key accepted.' };
}

async function balance(creds) {
    if (!creds.api_key) return null;
    const r = await account(creds);
    return typeof r?.credits === 'number' ? { amount: r.credits * CREDIT_USD, currency: 'USD' } : null;
}

module.exports = {
    id: NAME,
    direct: true,
    credentialSpec: [{ name: 'api_key', env: 'STABILITY_API_KEY', required: true, label: 'API key' }],
    outputHost: () => false,
    outputHeaders: () => ({}),
    supportsCancel: false,
    webhookUrl: () => undefined,
    billedUsdMicros: () => null,
    submit, cancel: async () => {}, test, balance,
};
