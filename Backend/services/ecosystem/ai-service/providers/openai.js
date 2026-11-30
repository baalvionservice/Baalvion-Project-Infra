'use strict';
// OpenAI text, images and transcription. The reply is the result itself.
// Read from developers.openai.com on 2026-11-30. Sora video and the speech voices are being shut
// down by OpenAI, so neither is built.
const config = require('../config/appConfig');
const { request, classify, loadMedia, refusal, ProviderError } = require('./base');

const NAME = 'openai';
const base = () => config.openai.base;
// These say the account cannot pay; trying again will not help.
const NO_FUNDS = /insufficient_quota|credit_balance_exhausted|spend_limit_exceeded|usage_limit_exceeded/;
// USD per million tokens for the current image models, so the figure is also millionths of a dollar per token.
const PRICE = { text: 5, image: 8, output: 30 };
const MAX_AUDIO = 25 * 1024 * 1024;

async function call(method, path, { key, body, form, timeoutMs = 20_000 } = {}) {
    if (!key) throw new ProviderError('OpenAI key is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const res = await request(NAME, method, `${base()}${path}`, { headers: { Authorization: `Bearer ${key}` }, body, form, timeoutMs, origin: base() });
    if (res.ok) return res.json;
    const e = res.json?.error || {};
    const detail = `${e.code || e.type || ''} ${e.message || res.text.slice(0, 300)}`.trim();
    if (e.code === 'moderation_blocked') throw refusal(NAME, res.status, detail, 'CONTENT_BLOCKED');
    if (NO_FUNDS.test(`${e.code} ${e.type}`)) throw refusal(NAME, res.status, detail, 'PROVIDER_ACCOUNT_BLOCKED', { retryable: false });
    throw refusal(NAME, res.status, detail, classify(res.status, detail));
}

async function text({ model, input, creds, timeoutMs }) {
    const r = await call('POST', '/v1/responses', {
        key: creds.api_key, timeoutMs,
        body: { model: model.providerModelId, input: input.prompt, ...(input.system ? { instructions: input.system } : {}), max_output_tokens: input.max_output_tokens, reasoning: { effort: 'low' }, store: false },
    });
    const parts = (r?.output || []).filter((o) => o.type === 'message').flatMap((o) => o.content || []);
    if (r?.incomplete_details?.reason === 'content_filter' || (parts.some((p) => p.type === 'refusal') && !parts.some((p) => p.type === 'output_text'))) {
        throw refusal(NAME, 200, 'declined by the model', 'CONTENT_BLOCKED');
    }
    const out = parts.filter((p) => p.type === 'output_text').map((p) => p.text).join('').trim();
    return { files: out ? [{ kind: 'text', text: out, contentType: 'text/plain' }] : [], tokens: { input: r?.usage?.input_tokens || 0, output: r?.usage?.output_tokens || 0 } };
}

async function submit({ model, input, creds, timeoutMs }) {
    if (model.task === 'text_generation') return text({ model, input, creds, timeoutMs });
    if (model.task === 'transcribe') {
        const audio = await loadMedia(input.audio, { maxBytes: MAX_AUDIO });
        const form = new FormData();
        form.set('model', model.providerModelId);
        form.set('file', audio.blob, `audio.${(audio.type.split('/')[1] || 'mp3').replace('mpeg', 'mp3')}`);
        const r = await call('POST', '/v1/audio/transcriptions', { key: creds.api_key, form, timeoutMs });
        return { files: typeof r?.text === 'string' ? [{ kind: 'text', text: r.text, contentType: 'text/plain' }] : [] };
    }
    const { image, ...fields } = input;
    const r = await call('POST', image ? '/v1/images/edits' : '/v1/images/generations', {
        key: creds.api_key, timeoutMs, body: { model: model.providerModelId, ...fields, ...(image ? { images: [{ image_url: image }] } : {}) },
    });
    const files = (r?.data || []).filter((d) => d.b64_json).map((d) => ({ kind: 'image', data: Buffer.from(d.b64_json, 'base64') }));
    return { files, usage: r?.usage };
}

function billedUsdMicros(result) {
    const u = result?.usage;
    if (!u || typeof u.output_tokens !== 'number') return null;
    return Math.round((u.input_tokens_details?.text_tokens || 0) * PRICE.text + (u.input_tokens_details?.image_tokens || 0) * PRICE.image + u.output_tokens * PRICE.output);
}

// -> { flagged, categories } for a string or a list of content parts.
async function moderate(creds, input) {
    const r = await call('POST', '/v1/moderations', { key: creds.api_key, body: { model: 'omni-moderation-latest', input } });
    const first = r?.results?.[0];
    if (!first) throw new ProviderError('openai returned no moderation result');
    return first;
}

async function test(creds) {
    const r = await call('GET', '/v1/models', { key: creds.api_key });
    return { ok: true, detail: `Key accepted; ${r?.data?.length ?? 0} models visible to it.` };
}

module.exports = {
    id: NAME,
    direct: true,
    credentialSpec: [{ name: 'api_key', env: 'OPENAI_API_KEY', required: true, label: 'API key' }],
    outputHost: () => false,
    outputHeaders: () => ({}),
    supportsCancel: false,
    webhookUrl: () => undefined,
    billedUsdMicros,
    submit, cancel: async () => {}, test, moderate,
};
