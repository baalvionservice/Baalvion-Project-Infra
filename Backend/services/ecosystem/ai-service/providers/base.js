'use strict';
// Shared by the adapters. `accepted` is the important field on an error: false means the
// provider certainly did not take the work, so it is safe to retry or move to another provider.
// 'unknown' (a timeout, a dropped connection) means it might be running and billing us, so the
// job is refunded and never resubmitted.

class ProviderError extends Error {
    constructor(message, { retryable = false, status = null, code = 'PROVIDER_ERROR', accepted = false } = {}) {
        super(message);
        this.retryable = retryable;
        this.status = status;
        this.code = code;
        this.accepted = accepted;
    }
}

const NEVER_REACHED = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT']);

// `form` sends multipart instead of JSON. With `binary`, a reply that is not JSON comes back as bytes.
async function request(name, method, url, { headers = {}, body, form, binary = false, timeoutMs = 20_000, origin } = {}) {
    const target = new URL(url);
    // Status and result URLs come back from the provider; never send our key to another host.
    if (origin && target.origin !== new URL(origin).origin) throw new ProviderError(`refusing non-${name} URL ${target.origin}`);
    let res;
    let bytes = null;
    let text = '';
    try {
        res = await fetch(target, {
            method,
            headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
            body: form || (body ? JSON.stringify(body) : undefined),
            redirect: 'error',
            signal: AbortSignal.timeout(timeoutMs),
        });
        if (binary && res.ok && !/json/i.test(res.headers.get('content-type') || '')) bytes = Buffer.from(await res.arrayBuffer());
        else text = await res.text();
    } catch (err) {
        // Once a reply has started, the provider certainly took the work.
        const reached = Boolean(res) || !NEVER_REACHED.has(err.cause?.code);
        throw new ProviderError(`${name} unreachable: ${err.message}`, { retryable: !res, code: 'PROVIDER_UNREACHABLE', accepted: reached ? 'unknown' : false });
    }
    let json;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    return { ok: res.ok, status: res.status, json, text, bytes, headers: res.headers };
}

// An input file, as bytes. `url` is one we made ourselves: a data URI or our own signed link.
async function loadMedia(url, { maxBytes } = {}) {
    let buffer;
    let type;
    const data = /^data:([^;,]+);base64,(.*)$/s.exec(url);
    if (data) {
        [, type] = data;
        buffer = Buffer.from(data[2], 'base64');
    } else {
        const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(60_000) });
        if (!res.ok) throw new ProviderError(`could not read the input file (${res.status})`, { code: 'PROVIDER_ERROR' });
        type = res.headers.get('content-type') || 'application/octet-stream';
        buffer = Buffer.from(await res.arrayBuffer());
    }
    if (maxBytes && buffer.length > maxBytes) {
        throw new ProviderError(`input file is ${buffer.length} bytes; this provider takes at most ${maxBytes}`, { code: 'PROVIDER_REJECTED_INPUT' });
    }
    return { buffer, type, base64: buffer.toString('base64'), blob: new Blob([buffer], { type }) };
}

// What a provider's refusal means for the job. 429, other 4xx and 503 certainly did not take the
// work; other server errors may have.
function refusal(name, status, detail, code = classify(status, detail), { retryable = status === 429 || status === 503 } = {}) {
    return new ProviderError(`${name} ${status}: ${String(detail).slice(0, 400)}`, {
        status, code, retryable, accepted: status < 500 || status === 503 ? false : 'unknown',
    });
}

function classify(status, detail = '') {
    if (/content_policy_violation|nsfw|safety (filter|system)|sensitive content/i.test(detail)) return 'CONTENT_BLOCKED';
    if (status === 401 || status === 402 || status === 403) return 'PROVIDER_ACCOUNT_BLOCKED';
    if (status === 429) return 'PROVIDER_BUSY';
    if (status === 400 || status === 404 || status === 422) return 'PROVIDER_REJECTED_INPUT';
    return 'PROVIDER_ERROR';
}

module.exports = { ProviderError, request, classify, loadMedia, refusal };
