'use strict';
// Text AI for the research features, behind one small interface so the provider can change. Today: Anthropic's Messages API.
// The key comes from the central vault (admin.baalvion.com, category "ai", provider "anthropic", secret "apiKey") or ANTHROPIC_API_KEY.
// Nothing here logs a prompt or a key. Cost is recorded only when the prices are configured: it is never guessed.
const { AppError } = require('../utils/errors');

const config = (env = process.env) => ({
    apiUrl: (env.RESEARCH_AI_API_URL || 'https://api.anthropic.com').replace(/\/$/, ''),
    model: env.RESEARCH_AI_MODEL || 'claude-sonnet-5-5',
    envKey: env.ANTHROPIC_API_KEY || '',
    // USD per million tokens. Set both to record cost; unset means cost is recorded as unknown.
    priceIn: env.RESEARCH_AI_PRICE_IN ? Number(env.RESEARCH_AI_PRICE_IN) : null,
    priceOut: env.RESEARCH_AI_PRICE_OUT ? Number(env.RESEARCH_AI_PRICE_OUT) : null,
    // One credit per this many tokens (input plus output), rounded up.
    tokensPerCredit: Number(env.RESEARCH_AI_TOKENS_PER_CREDIT) || 1000,
    cmsUrl: (env.CMS_INTERNAL_URL || env.CMS_BASE_URL || '').replace(/\/+$/, ''),
    internalSecret: env.INTERNAL_SERVICE_SECRET || '',
    slug: env.PAYMENT_SITE_SLUG || 'research',
    maxTokens: Number(env.RESEARCH_AI_MAX_TOKENS) || 1500,
});

/** The API key: central vault first (fail-open), then the server's settings. */
const apiKey = async (fetcher = fetch) => {
    const c = config();
    if (c.cmsUrl && c.internalSecret) {
        try {
            const res = await fetcher(`${c.cmsUrl}/api/v1/internal/integrations/${encodeURIComponent(c.slug)}?category=ai&provider=anthropic`, {
                headers: { 'x-internal-secret': c.internalSecret, 'x-internal-service': 'brand-connector-service' }, signal: AbortSignal.timeout(5000),
            });
            if (res.ok) {
                const list = (await res.json().catch(() => ({}))).data;
                const e = Array.isArray(list) && list.find((x) => String(x.provider).toLowerCase() === 'anthropic' && x.enabled && x.status === 'configured');
                if (e && e.secrets && e.secrets.apiKey) return e.secrets.apiKey;
            }
        } catch { /* vault down: use the settings */ }
    }
    return c.envKey || null;
};

const enabled = async () => Boolean(await apiKey());

/** @returns {Promise<{text: string, usage: {input_tokens: number, output_tokens: number}, model: string}>} */
const complete = async ({ system, user, maxTokens, fetcher = fetch }) => {
    const c = config();
    const key = await apiKey(fetcher);
    if (!key) throw new AppError('UNAVAILABLE', 'The AI features are not switched on yet', 503);
    let res;
    try {
        res = await fetcher(`${c.apiUrl}/v1/messages`, {
            method: 'POST',
            headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
            body: JSON.stringify({ model: c.model, max_tokens: maxTokens || c.maxTokens, system, messages: [{ role: 'user', content: user }] }),
            signal: AbortSignal.timeout(90_000),
        });
    } catch { throw new AppError('BAD_GATEWAY', 'Could not reach the AI service. Please try again.', 502); }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new AppError('BAD_GATEWAY', res.status === 429 ? 'The AI service is busy. Please try again shortly.' : `The AI service refused the request (${res.status}).`, 502);
    const text = (body.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    if (!text) throw new AppError('BAD_GATEWAY', 'The AI service returned nothing. Please try again.', 502);
    return { text, usage: { input_tokens: body.usage?.input_tokens ?? 0, output_tokens: body.usage?.output_tokens ?? 0 }, model: body.model || c.model };
};

/** What a call cost and what to charge. Cost is null (unknown) unless both prices are configured. */
const price = ({ input_tokens: i, output_tokens: o }) => {
    const c = config();
    const cost = c.priceIn !== null && c.priceOut !== null ? Math.round(((i * c.priceIn + o * c.priceOut) / 1e6) * 1e5) / 1e5 : null;
    return { cost_usd: cost, credits: Math.max(1, Math.ceil((i + o) / c.tokensPerCredit)) };
};

module.exports = { config, enabled, complete, price };
