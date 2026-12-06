'use strict';
// Picture creation for the research features, bought through Baalvion AI (ai.baalvion.com, which runs the image providers such as fal.ai).
// This service is an ordinary customer of its developer API: it holds a Baalvion API key (RESEARCH_IMAGE_API_KEY), never a provider key.
// Nothing here logs a prompt or a key.
const { AppError } = require('../utils/errors');

// A sharper model costs us more per picture, so it costs the member more credits unless RESEARCH_IMAGE_CREDITS says otherwise.
const DEFAULT_CREDITS = { 'flux-schnell': 3, 'flux-dev': 10, 'flux-pro-1.1': 25 };

const config = (env = process.env) => ({
    // The AI service on the private network. Its signed file links are fetched from here too.
    apiUrl: (env.RESEARCH_IMAGE_API_URL || 'http://ai-service:3112').replace(/\/+$/, ''),
    key: env.RESEARCH_IMAGE_API_KEY || '',
    model: env.RESEARCH_IMAGE_MODEL || 'flux-schnell',
    // Research AI credits one picture costs the person.
    credits: Number(env.RESEARCH_IMAGE_CREDITS) || DEFAULT_CREDITS[env.RESEARCH_IMAGE_MODEL || 'flux-schnell'] || 3,
    // USD per picture, to record cost. Unset means cost is recorded as unknown.
    costUsd: env.RESEARCH_IMAGE_COST_USD ? Number(env.RESEARCH_IMAGE_COST_USD) : null,
    // The whole request must finish before the website's proxy gives up (30 seconds).
    waitMs: Number(env.RESEARCH_IMAGE_WAIT_MS) || 20_000,
    pollMs: 1000,
});

const MAX_BYTES = 8 * 1024 * 1024;
const KINDS = [['image/jpeg', [0xff, 0xd8, 0xff]], ['image/png', [0x89, 0x50, 0x4e, 0x47]], ['image/webp', [0x52, 0x49, 0x46, 0x46]]];

const enabled = () => Boolean(config().key);

const failed = () => new AppError('BAD_GATEWAY', 'The picture could not be made. Nothing was charged. Please try again.', 502);
const declined = () => new AppError('DECLINED', 'That description is not allowed. Nothing was charged. Please describe the picture differently.', 422);
const unavailable = () => new AppError('UNAVAILABLE', 'Picture creation is not available right now. Nothing was charged.', 503);

/** What the person is told when Baalvion AI says no. Account problems are ours to fix, so they are logged and not explained. */
const refusal = (status, code) => {
    if (/CONTENT/.test(code)) return declined();
    if (status === 429) return new AppError('BAD_GATEWAY', 'The picture service is busy. Nothing was charged. Please try again shortly.', 502);
    if ([401, 402, 403, 503].includes(status) || /^MODEL_/.test(code)) {
        console.warn(`[research] picture creation refused by Baalvion AI: ${status} ${code}`);
        return unavailable();
    }
    return failed();
};

const call = async (c, fetcher, method, path, { body, headers = {}, timeoutMs = 8000 } = {}) => {
    let res;
    try {
        res = await fetcher(`${c.apiUrl}/api/v1${path}`, {
            method, redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
            headers: { authorization: `Bearer ${c.key}`, ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
            ...(body ? { body: JSON.stringify(body) } : {}),
        });
    } catch { throw failed(); }
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.data) throw refusal(res.status, String(out.error?.code || ''));
    return out.data;
};

/** Downloads a finished picture. A link to the AI service's own files is read over the private network; anything else must be HTTPS. */
const download = async (c, fetcher, link) => {
    let url;
    try {
        const at = String(link).indexOf('/v1/files/');
        url = new URL(at >= 0 ? `${c.apiUrl}${String(link).slice(at)}` : String(link));
    } catch { throw failed(); }
    if (url.origin !== new URL(c.apiUrl).origin && url.protocol !== 'https:') throw failed();
    let bytes;
    try {
        const res = await fetcher(url.toString(), { redirect: 'error', signal: AbortSignal.timeout(7000) });
        if (!res.ok || Number(res.headers.get('content-length') || 0) > MAX_BYTES) throw failed();
        bytes = Buffer.from(await res.arrayBuffer());
    } catch { throw failed(); }
    const kind = KINDS.find(([, start]) => start.every((b, i) => bytes[i] === b));
    if (!kind || bytes.length > MAX_BYTES) throw failed();
    return { media_type: kind[0], image: bytes.toString('base64') };
};

/**
 * One 16:9 picture from a description. `key` makes a repeated send return the same job instead of buying twice.
 * @returns {Promise<{media_type: string, image: string}>}
 */
const generate = async ({ prompt, key, fetcher = fetch }) => {
    const c = config();
    if (!c.key) throw unavailable();
    const until = Date.now() + c.waitMs;
    let job = await call(c, fetcher, 'POST', '/generations', {
        headers: { 'idempotency-key': key },
        body: { model: c.model, prompt, parameters: { aspect_ratio: '16:9', quality: 'hd', num_images: 1 } },
    });
    const path = `/generations/${encodeURIComponent(job.id)}`;
    while (!['succeeded', 'failed', 'canceled'].includes(job.status)) {
        if (Date.now() >= until) {
            await call(c, fetcher, 'POST', `${path}/cancel`, { timeoutMs: 3000 }).catch(() => {});
            throw new AppError('TIMEOUT', 'The picture took too long. Nothing was charged. Please try again.', 504);
        }
        await new Promise((done) => setTimeout(done, c.pollMs));
        job = await call(c, fetcher, 'GET', path);
    }
    if (job.status !== 'succeeded') throw job.error?.code === 'CONTENT_BLOCKED' ? declined() : failed();
    const output = (job.outputs || []).find((o) => o.url);
    if (!output) throw failed();
    return download(c, fetcher, output.url);
};

module.exports = { config, enabled, generate };
