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

async function request(name, method, url, { headers = {}, body, timeoutMs = 20_000, origin } = {}) {
    const target = new URL(url);
    // Status and result URLs come back from the provider; never send our key to another host.
    if (origin && target.origin !== new URL(origin).origin) throw new ProviderError(`refusing non-${name} URL ${target.origin}`);
    let res;
    try {
        res = await fetch(target, {
            method,
            headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
            body: body ? JSON.stringify(body) : undefined,
            redirect: 'error',
            signal: AbortSignal.timeout(timeoutMs),
        });
    } catch (err) {
        const reached = !NEVER_REACHED.has(err.cause?.code);
        throw new ProviderError(`${name} unreachable: ${err.message}`, { retryable: true, code: 'PROVIDER_UNREACHABLE', accepted: reached ? 'unknown' : false });
    }
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    return { ok: res.ok, status: res.status, json, text, headers: res.headers };
}

function classify(status, detail = '') {
    if (/content_policy_violation|nsfw|safety (filter|system)|sensitive content/i.test(detail)) return 'CONTENT_BLOCKED';
    if (status === 401 || status === 402 || status === 403) return 'PROVIDER_ACCOUNT_BLOCKED';
    if (status === 429) return 'PROVIDER_BUSY';
    if (status === 400 || status === 404 || status === 422) return 'PROVIDER_REJECTED_INPUT';
    return 'PROVIDER_ERROR';
}

module.exports = { ProviderError, request, classify };
