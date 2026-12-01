'use strict';
// Deepgram speech to text and text to speech. The reply is the result itself. Read from
// developers.deepgram.com on 2026-11-30. A model's provider id is "<kind>#<model>".
const config = require('../config/appConfig');
const { request, classify, loadMedia, refusal, ProviderError } = require('./base');

const NAME = 'deepgram';
const base = () => config.deepgram.base;

async function call(method, path, { key, body, raw, type, binary, timeoutMs = 20_000 } = {}) {
    if (!key) throw new ProviderError('Deepgram key is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const res = await request(NAME, method, `${base()}${path}`, {
        headers: { Authorization: `Token ${key}`, ...(type ? { 'Content-Type': type } : {}), ...(binary ? { Accept: 'audio/mpeg' } : {}) },
        body, form: raw, binary, timeoutMs, origin: base(),
    });
    if (res.ok) return res;
    const detail = res.json?.err_msg || res.json?.message || res.text.slice(0, 300);
    if (res.status === 402) throw refusal(NAME, res.status, detail, 'PROVIDER_ACCOUNT_BLOCKED', { retryable: false });
    throw refusal(NAME, res.status, detail, classify(res.status, String(detail)));
}

async function submit({ model, input, creds, timeoutMs }) {
    const [kind, modelId] = model.providerModelId.split('#');
    if (kind === 'stt') {
        const audio = await loadMedia(input.audio, { maxBytes: 100 * 1024 * 1024 });
        const r = await call('POST', `/v1/listen?${new URLSearchParams({ model: modelId, smart_format: 'true', detect_language: 'true' })}`, { key: creds.api_key, raw: audio.buffer, type: audio.type, timeoutMs });
        const text = r.json?.results?.channels?.[0]?.alternatives?.[0]?.transcript;
        return { files: typeof text === 'string' && text ? [{ kind: 'text', text, contentType: 'text/plain' }] : [] };
    }
    const r = await call('POST', `/v1/speak?${new URLSearchParams({ model: input.voice })}`, { key: creds.api_key, body: { text: input.text }, binary: true, timeoutMs });
    return { files: r.bytes?.length ? [{ kind: 'audio', data: r.bytes, contentType: 'audio/mpeg' }] : [] };
}

async function test(creds) {
    await call('GET', '/v1/projects', { key: creds.api_key });
    return { ok: true, detail: 'Key accepted.' };
}

module.exports = {
    id: NAME,
    direct: true,
    credentialSpec: [{ name: 'api_key', env: 'DEEPGRAM_API_KEY', required: true, label: 'API key' }],
    outputHost: () => false,
    outputHeaders: () => ({}),
    supportsCancel: false,
    webhookUrl: () => undefined,
    billedUsdMicros: () => null,
    submit, cancel: async () => {}, test,
};
