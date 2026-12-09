'use strict';
// One way to call a social platform, so every connector reports failures the same way.
// `auth`: the connection must be renewed. `retryable`: trying again is safe and may work.
// `unknown`: the platform may have acted, so nothing that publishes may be repeated.

class SocialError extends Error {
    constructor(message, { status = null, auth = false, retryable = false, unknown = false } = {}) {
        super(message);
        this.status = status;
        this.auth = auth;
        this.retryable = retryable;
        this.unknown = unknown;
    }
}

const NEVER_REACHED = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT']);

const detailOf = (json, text) => {
    const e = json?.error;
    return String(e?.message || json?.error_description || json?.message || json?.detail || json?.title || (typeof e === 'string' ? e : '') || text || '').slice(0, 300);
};

async function call(platform, method, url, { token, query, headers = {}, json, form, body, timeoutMs = 60_000, allow = [] } = {}) {
    const target = new URL(url);
    for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null) target.searchParams.set(k, String(v));
    let res;
    let text;
    try {
        res = await fetch(target, {
            method,
            redirect: 'error',
            signal: AbortSignal.timeout(timeoutMs),
            headers: {
                Accept: 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...(json ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}),
                ...(form && !(form instanceof FormData) ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
                ...headers,
            },
            body: json ? JSON.stringify(json) : form instanceof FormData ? form : form ? new URLSearchParams(form).toString() : body,
        });
        text = await res.text();
    } catch (err) {
        const reached = Boolean(res) || !NEVER_REACHED.has(err.cause?.code);
        throw new SocialError(`${platform} could not be reached: ${err.message}`, { retryable: true, unknown: reached });
    }
    let parsed = null;
    try { parsed = text ? JSON.parse(text) : null; } catch { /* some replies have no JSON */ }
    if (res.ok || allow.includes(res.status)) return { status: res.status, json: parsed, headers: res.headers };
    // Meta reports an expired token as 400 with code 190.
    const auth = res.status === 401 || parsed?.error?.code === 190 || parsed?.error === 'invalid_grant';
    throw new SocialError(`${platform} ${res.status}: ${detailOf(parsed, text)}`, {
        status: res.status, auth, retryable: res.status === 429 || res.status === 503, unknown: res.status >= 500 && res.status !== 503,
    });
}

const basic = (id, secret) => `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`;
const expiry = (seconds) => (seconds ? new Date(Date.now() + Number(seconds) * 1000) : null);
const tokensFrom = (r) => ({ accessToken: r.access_token, refreshToken: r.refresh_token || null, expiresAt: expiry(r.expires_in), refreshExpiresAt: expiry(r.refresh_expires_in || r.refresh_token_expires_in), scopes: r.scope || null });

module.exports = { call, SocialError, basic, expiry, tokensFrom };
