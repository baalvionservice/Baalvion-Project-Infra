'use strict';
// Claude (Anthropic Messages API) for captions, titles, hashtags and translation. The reply is the
// result itself. Retries are the worker's job: an SDK retry after a lost reply could bill twice.
const Anthropic = require('@anthropic-ai/sdk');
const config = require('../config/appConfig');
const { refusal, classify, ProviderError } = require('./base');

const NAME = 'anthropic';
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const NEVER_REACHED = /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT/;

function client(creds, timeoutMs) {
    if (!creds.api_key) throw new ProviderError('Anthropic API key is not set', { code: 'PROVIDER_NOT_CONFIGURED' });
    return new Anthropic({ apiKey: creds.api_key, authToken: null, baseURL: config.anthropic.base, maxRetries: 0, timeout: timeoutMs });
}

function translate(err) {
    if (err instanceof Anthropic.APIConnectionError) {
        const reached = !NEVER_REACHED.test(`${err.cause?.code || ''} ${err.cause?.cause?.code || ''}`);
        return new ProviderError(`${NAME} unreachable: ${err.message}`, { code: 'PROVIDER_UNREACHABLE', retryable: !reached, accepted: reached ? 'unknown' : false });
    }
    if (err instanceof Anthropic.APIError) {
        const detail = `${err.type || ''} ${err.message}`.trim();
        if (err.status === 529) return refusal(NAME, 503, detail, 'PROVIDER_BUSY');
        if (err.type === 'billing_error' || /credit balance/i.test(detail)) return refusal(NAME, err.status, detail, 'PROVIDER_ACCOUNT_BLOCKED', { retryable: false });
        return refusal(NAME, err.status, detail, classify(err.status, detail));
    }
    return err;
}

async function submit({ model, input, creds, timeoutMs }) {
    const api = client(creds, timeoutMs);
    let message;
    try {
        message = await api.beta.messages.create({
            model: model.providerModelId,
            max_tokens: input.max_output_tokens,
            ...(input.system ? { system: input.system } : {}),
            messages: [{ role: 'user', content: input.prompt }],
            output_config: { effort: 'low' },
            // A request the safety system declines is retried on the model Anthropic recommends.
            betas: [FALLBACK_BETA],
            fallbacks: 'default',
        });
    } catch (err) {
        throw translate(err);
    }
    if (message.stop_reason === 'refusal') throw refusal(NAME, 200, `declined: ${message.stop_details?.category || 'unspecified'}`, 'CONTENT_BLOCKED');
    const text = (message.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    const u = message.usage || {};
    return {
        files: text ? [{ kind: 'text', text, contentType: 'text/plain' }] : [],
        tokens: { input: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), output: u.output_tokens || 0 },
    };
}

async function test(creds) {
    try {
        const m = await client(creds, 20_000).models.retrieve('claude-opus-5-5');
        return { ok: true, detail: `Key accepted; ${m.display_name || m.id} is available to it. This does not prove the account has credit.` };
    } catch (err) {
        throw translate(err);
    }
}

module.exports = {
    id: NAME,
    direct: true,
    credentialSpec: [{ name: 'api_key', env: 'ANTHROPIC_API_KEY', required: true, label: 'API key' }],
    outputHost: () => false,
    outputHeaders: () => ({}),
    supportsCancel: false,
    webhookUrl: () => undefined,
    billedUsdMicros: () => null,
    submit, cancel: async () => {}, test,
};
