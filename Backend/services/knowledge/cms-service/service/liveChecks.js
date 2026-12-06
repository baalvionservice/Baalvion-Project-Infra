'use strict';
/**
 * Live key checks: a free, read-only call that proves a key really works at the provider, instead of
 * only proving that something was pasted. Each one lists models or reads an account figure; none
 * generates anything or spends money. A message never contains the key.
 *
 * Providers without an entry here (payments and the rest) are only checked for presence, and the
 * console says so honestly ("not live-verified").
 */
const CHECKS = new Map(Object.entries({
    openai: ({ secrets }) => ({ url: 'https://api.openai.com/v1/models', headers: { Authorization: `Bearer ${secrets.apiKey}` }, need: ['apiKey'], okText: (b) => `Key accepted; ${(b && b.data && b.data.length) || 0} models visible` }),
    anthropic: ({ secrets }) => ({ url: 'https://api.anthropic.com/v1/models', headers: { 'x-api-key': secrets.apiKey, 'anthropic-version': '2023-06-01' }, need: ['apiKey'], okText: (b) => `Key accepted; ${(b && b.data && b.data.length) || 0} models visible` }),
    fal: ({ secrets }) => ({ url: 'https://api.fal.ai/v1/models/pricing?endpoint_id=fal-ai%2Fflux%2Fschnell', headers: { Authorization: `Key ${secrets.apiKey}` }, need: ['apiKey'], okText: () => 'Key accepted by fal.ai' }),
    dataforseo: ({ secrets, config }) => ({
        url: `${String(config.apiBase || 'https://api.dataforseo.com').replace(/\/+$/, '')}/v3/appendix/user_data`,
        headers: { Authorization: `Basic ${Buffer.from(`${secrets.login}:${secrets.password}`).toString('base64')}` },
        need: ['login', 'password'],
        // Reading the account is free. Say the balance is fine only as a plain figure, never as advice.
        okText: (b) => { const m = b && b.tasks && b.tasks[0] && b.tasks[0].result && b.tasks[0].result[0] && b.tasks[0].result[0].money; return m && typeof m.balance === 'number' ? `Login accepted; balance ${m.balance.toFixed(2)} USD` : 'Login accepted'; },
        extraOk: (b) => b && b.status_code === 20000,
    }),
}));

const hasLiveCheck = (provider) => CHECKS.has(provider);

/**
 * @param {string} provider
 * @param {{secrets:Object, config:Object}} row
 * @param {{get:Function}} http an sdk.http-shaped client
 * @returns {Promise<{ok:boolean, message:string}|null>} null when this provider has no live check
 */
async function liveCheck(provider, { secrets, config = {} }, http) {
    if (!hasLiveCheck(provider)) return null;
    const build = CHECKS.get(provider);
    const spec = build({ secrets, config });
    const missing = spec.need.filter((k) => !secrets[k]);
    if (missing.length) return { ok: false, message: `Missing: ${missing.join(', ')}` };
    try {
        const resp = await http.get(spec.url, { headers: spec.headers, timeoutMs: 8000, retries: 0, internal: false, trace: false });
        if (resp.status === 401 || resp.status === 403) return { ok: false, message: 'The provider rejected this key' };
        if (!resp.ok) return { ok: false, message: `The provider answered HTTP ${resp.status}` };
        // The shared HTTP client puts the parsed reply in `data`.
        const body = resp.data;
        if (spec.extraOk && !spec.extraOk(body)) return { ok: false, message: 'The provider did not accept this login' };
        return { ok: true, message: spec.okText(body) };
    } catch (e) {
        return { ok: false, message: e && e.name === 'CircuitOpenError' ? 'Too many recent failures, try again shortly' : 'Could not reach the provider' };
    }
}

module.exports = { liveCheck, hasLiveCheck, LIVE_PROVIDERS: [...CHECKS.keys(), 'gemini'] };
