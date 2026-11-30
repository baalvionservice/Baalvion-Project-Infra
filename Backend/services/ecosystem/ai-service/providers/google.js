'use strict';
// Google Gemini API: images, video and speech through the Interactions endpoint, which returns the
// result itself. Read from Google's documentation on 2026-11-30, when Imagen and Veo had been shut
// down in this API.
const config = require('../config/appConfig');
const { request, classify, loadMedia, refusal, ProviderError } = require('./base');

const NAME = 'google';
const base = () => config.google.base;
const BLOCKED = /safety|prohibited|blocklist|recitation|content_blocked|spii/i;
const KIND = { image: 'image', video: 'video', audio: 'audio' };

async function call(method, path, { key, body, timeoutMs = 20_000 } = {}) {
    if (!key) throw new ProviderError('Google AI key is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const res = await request(NAME, method, `${base()}${path}`, { headers: { 'x-goog-api-key': key }, body, timeoutMs, origin: base() });
    if (res.ok) return res.json;
    const e = res.json?.error || {};
    const code = String(e.status || e.code || '');
    const detail = `${code} ${e.message || res.text.slice(0, 300)}`.trim();
    if (BLOCKED.test(code)) throw refusal(NAME, res.status, detail, 'CONTENT_BLOCKED');
    if (/quota_exceeded|payment_required/.test(code)) throw refusal(NAME, res.status, detail, 'PROVIDER_ACCOUNT_BLOCKED', { retryable: false });
    throw refusal(NAME, res.status, detail, classify(res.status, detail));
}

async function inputImage(url) {
    const file = await loadMedia(url, { maxBytes: 20 * 1024 * 1024 });
    return { type: 'image', mime_type: file.type, data: file.base64 };
}

async function body(model, input) {
    if (model.task === 'text_to_speech') {
        return {
            model: model.providerModelId,
            input: [{ type: 'user_input', content: [{ type: 'text', text: input.prompt }] }],
            response_format: { type: 'audio' },
            generation_config: { speech_config: [{ voice: input.voice }] },
        };
    }
    const parts = [{ type: 'text', text: input.prompt }, ...(input.image ? [await inputImage(input.image)] : [])];
    const format = model.media === 'video'
        ? { type: 'video', aspect_ratio: input.aspect_ratio, resolution: input.resolution, duration: `${input.duration}s` }
        : { type: 'image', mime_type: 'image/jpeg', aspect_ratio: input.aspect_ratio, image_size: input.image_size };
    return { model: model.providerModelId, input: parts, response_format: format };
}

async function text({ model, input, creds, timeoutMs }) {
    const r = await call('POST', '/v1beta/interactions', {
        key: creds.api_key, timeoutMs,
        body: { model: model.providerModelId, input: input.prompt, ...(input.system ? { system_instruction: input.system } : {}), generation_config: { max_output_tokens: input.max_output_tokens } },
    });
    const out = (r?.steps || []).filter((s) => s.type === 'model_output').flatMap((s) => s.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
    const u = r?.usage || {};
    // Thinking is billed as output.
    return { files: out ? [{ kind: 'text', text: out, contentType: 'text/plain' }] : [], tokens: { input: u.total_input_tokens || 0, output: (u.total_output_tokens || 0) + (u.total_thought_tokens || 0) } };
}

async function submit({ model, input, creds, timeoutMs }) {
    if (model.task === 'text_generation') return text({ model, input, creds, timeoutMs });
    const r = await call('POST', '/v1beta/interactions', { key: creds.api_key, body: await body(model, input), timeoutMs });
    const kind = KIND[model.media];
    const files = (r?.steps || []).filter((s) => s.type === 'model_output').flatMap((s) => s.content || [])
        .filter((c) => c.type === kind && c.data)
        .map((c) => ({ kind, data: Buffer.from(c.data, 'base64'), contentType: c.mime_type || (kind === 'audio' ? 'audio/wav' : undefined) }));
    return { files };
}

async function test(creds) {
    await call('GET', '/v1beta/models', { key: creds.api_key });
    return { ok: true, detail: 'Key accepted. This does not prove billing is enabled for it.' };
}

module.exports = {
    id: NAME,
    direct: true,
    credentialSpec: [{ name: 'api_key', env: 'GEMINI_API_KEY', required: true, label: 'API key' }],
    outputHost: () => false,
    outputHeaders: () => ({}),
    supportsCancel: false,
    webhookUrl: () => undefined,
    billedUsdMicros: () => null,
    submit, cancel: async () => {}, test,
};
