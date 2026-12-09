'use strict';
// ElevenLabs speech, sound effects, music and transcription. The reply is the result itself.
// Read from elevenlabs.io/docs on 2026-11-30. A model's provider id is "<kind>#<model>".
const config = require('../config/appConfig');
const { request, classify, loadMedia, refusal, ProviderError } = require('./base');

const NAME = 'elevenlabs';
const base = () => config.elevenlabs.base;
const FORMAT = 'mp3_44100_128';

async function call(method, path, { key, body, form, binary, timeoutMs = 20_000 } = {}) {
    if (!key) throw new ProviderError('ElevenLabs key is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    const res = await request(NAME, method, `${base()}${path}`, {
        headers: { 'xi-api-key': key, ...(binary ? { Accept: 'audio/mpeg' } : {}) }, body, form, binary, timeoutMs, origin: base(),
    });
    if (res.ok) return res;
    const d = res.json?.detail;
    const detail = Array.isArray(d) ? d.map((x) => x.msg).join('; ') : `${d?.code || d?.status || ''} ${d?.message || res.text.slice(0, 300)}`.trim();
    if (res.status === 402 || /insufficient_credits|quota_exceeded/.test(detail)) throw refusal(NAME, res.status, detail, 'PROVIDER_ACCOUNT_BLOCKED', { retryable: false });
    throw refusal(NAME, res.status, detail, classify(res.status, detail));
}

async function submit({ model, input, creds, timeoutMs }) {
    const [kind, modelId] = model.providerModelId.split('#');
    const key = creds.api_key;
    if (kind === 'stt') {
        const audio = await loadMedia(input.audio);
        const form = new FormData();
        form.set('model_id', modelId);
        form.set('file', audio.blob, 'audio');
        const r = (await call('POST', '/v1/speech-to-text', { key, form, timeoutMs })).json;
        return { files: typeof r?.text === 'string' ? [{ kind: 'text', text: r.text, contentType: 'text/plain' }] : [] };
    }
    let path;
    let body;
    if (kind === 'tts') {
        path = `/v1/text-to-speech/${encodeURIComponent(input.voice_id)}`;
        body = { text: input.text, model_id: modelId };
    } else if (kind === 'sound') {
        path = '/v1/sound-generation';
        body = { text: input.text, duration_seconds: input.duration_seconds, model_id: modelId };
    } else {
        path = '/v1/music';
        body = { prompt: input.prompt, music_length_ms: Number(input.seconds) * 1000, model_id: modelId };
    }
    const res = await call('POST', `${path}?output_format=${FORMAT}`, { key, body, binary: true, timeoutMs });
    return { files: res.bytes?.length ? [{ kind: 'audio', data: res.bytes, contentType: 'audio/mpeg' }] : [] };
}

async function test(creds) {
    const r = (await call('GET', '/v1/user/subscription', { key: creds.api_key })).json;
    return { ok: true, detail: r?.tier ? `Key accepted; ${r.tier} plan, ${r.character_count} of ${r.character_limit} characters used.` : 'Key accepted.' };
}

module.exports = {
    id: NAME,
    direct: true,
    credentialSpec: [{ name: 'api_key', env: 'ELEVENLABS_API_KEY', required: true, label: 'API key' }],
    outputHost: () => false,
    outputHeaders: () => ({}),
    supportsCancel: false,
    webhookUrl: () => undefined,
    billedUsdMicros: () => null,
    submit, cancel: async () => {}, test,
};
