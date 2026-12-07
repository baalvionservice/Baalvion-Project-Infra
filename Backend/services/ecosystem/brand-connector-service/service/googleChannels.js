'use strict';
// Connecting a creator's own YouTube channel through Google (read-only), and reading its own analytics.
// Google's addresses can be changed by settings, so tests run against a stand-in. Secrets are never logged or returned.
const crypto = require('crypto');
const { AppError } = require('../utils/errors');

const CHANNEL_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';
const READ_SCOPE = 'https://www.googleapis.com/auth/yt-analytics.readonly';
const MONEY_SCOPE = 'https://www.googleapis.com/auth/yt-analytics-monetary.readonly';
// Connecting asks only for the first two. Revenue is a separate, explicit second step ("Also show my revenue").
const BASE_SCOPES = [CHANNEL_SCOPE, READ_SCOPE];
const SCOPES = [...BASE_SCOPES, MONEY_SCOPE]; // everything the product can ever ask for
const NONCE_COOKIE = 'rc_nonce';
const NONCE_MS = 600_000;
const DAY = 86_400_000;

const config = (env = process.env) => ({
    clientId: env.GOOGLE_OAUTH_CLIENT_ID || '',
    clientSecret: env.GOOGLE_OAUTH_CLIENT_SECRET || '',
    siteUrl: (env.RESEARCH_SITE_URL || 'http://localhost:3045').replace(/\/$/, ''),
    redirectUri: env.RESEARCH_CONNECT_REDIRECT_URI || `${(env.RESEARCH_SITE_URL || 'http://localhost:3045').replace(/\/$/, '')}/api/connect/google/callback`,
    authUrl: env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
    revokeUrl: env.GOOGLE_REVOKE_URL || 'https://oauth2.googleapis.com/revoke',
    ytApi: env.GOOGLE_YT_API || 'https://www.googleapis.com/youtube/v3',
    analyticsUrl: env.GOOGLE_ANALYTICS_URL || 'https://youtubeanalytics.googleapis.com/v2/reports',
    tokenKey: env.RESEARCH_TOKEN_KEY || '',
});
const enabled = () => { const c = config(); return Boolean(c.clientId && c.clientSecret && /^[0-9a-f]{64}$/i.test(c.tokenKey)); };
const need = () => { if (!enabled()) throw new AppError('UNAVAILABLE', 'Channel connection is not switched on yet', 503); };

// ---- encryption of the stored refresh token (AES-256-GCM, key from RESEARCH_TOKEN_KEY: 64 hex characters) ----
const seal = (plain) => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(config().tokenKey, 'hex'), iv);
    const body = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
    return [iv, cipher.getAuthTag(), body].map((b) => b.toString('base64')).join('.');
};
const unseal = (sealed) => {
    const [iv, tag, body] = String(sealed).split('.').map((p) => Buffer.from(p, 'base64'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(config().tokenKey, 'hex'), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
};

// ---- the signed "state" ties Google's answer to the user AND the browser that started it, for ten minutes ----
// Signing uses its own key, derived (HKDF) from RESEARCH_TOKEN_KEY, or RESEARCH_STATE_KEY if set, so one key does not both sign and encrypt.
// The token-encryption key itself is unchanged, so refresh tokens that are already stored still decrypt.
const stateKey = () => {
    if (process.env.RESEARCH_STATE_KEY && process.env.RESEARCH_STATE_KEY.length >= 32) return Buffer.from(process.env.RESEARCH_STATE_KEY);
    return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(config().tokenKey, 'hex'), Buffer.alloc(0), 'baalvion-research-oauth-state-v1', 32));
};
const sign = (value) => crypto.createHmac('sha256', stateKey()).update(value).digest('base64url');
const nonceHash = (nonce) => crypto.createHash('sha256').update(String(nonce)).digest('base64url');
const newNonce = () => crypto.randomBytes(24).toString('base64url');
const MODES = ['base', 'revenue'];
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** state = user . expiry . random . hash(browser nonce) . mode . signature */
const makeState = (userId, now = Date.now(), { nonce = '', mode = 'base' } = {}) => {
    const payload = [Buffer.from(String(userId)).toString('base64url'), now + NONCE_MS, crypto.randomBytes(8).toString('hex'), nonceHash(nonce), MODES.includes(mode) ? mode : 'base'].join('.');
    return payload + '.' + sign(payload);
};
/** Returns { userId, mode } only if the signature is valid, it has not expired, and `nonce` (the browser's cookie) matches. */
const readState = (state, nonce, now = Date.now()) => {
    const parts = String(state || '').split('.');
    if (parts.length !== 6) return null;
    const payload = parts.slice(0, 5).join('.');
    if (!same(parts[5], sign(payload)) || !(Number(parts[1]) > now)) return null;
    if (!nonce || !same(parts[3], nonceHash(nonce))) return null;
    if (!MODES.includes(parts[4])) return null;
    return { userId: Buffer.from(parts[0], 'base64url').toString('utf8'), mode: parts[4] };
};
const cookieOf = (header, name = NONCE_COOKIE) => {
    const hit = String(header || '').split(';').map((p) => p.trim()).find((p) => p.startsWith(name + '='));
    return hit ? decodeURIComponent(hit.slice(name.length + 1)) : '';
};
const nonceCookie = (nonce, { clear = false } = {}) => {
    const secure = config().siteUrl.startsWith('https://') ? '; Secure' : '';
    return NONCE_COOKIE + '=' + (clear ? '' : encodeURIComponent(nonce)) + '; Path=/api/connect; HttpOnly; SameSite=Lax; Max-Age=' + (clear ? 0 : NONCE_MS / 1000) + secure;
};

/** { url, nonce }: send the url to the browser and set `nonce` as the short-lived cookie. mode 'revenue' also asks for the revenue scope. */
const authorizeUrl = (userId, { mode = 'base', now = Date.now(), loginHint = '' } = {}) => {
    need();
    const c = config();
    const nonce = newNonce();
    const scope = (mode === 'revenue' ? SCOPES : BASE_SCOPES).join(' ');
    const url = c.authUrl + '?' + new URLSearchParams({
        client_id: c.clientId, redirect_uri: c.redirectUri, response_type: 'code', scope,
        access_type: 'offline', prompt: 'consent select_account', include_granted_scopes: 'false', state: makeState(userId, now, { nonce, mode }),
        // The address they signed in with, pre-selected in the account chooser. They can still switch.
        ...(loginHint ? { login_hint: loginHint } : {}),
    });
    return { url, nonce };
};

const post = async (url, form, fetcher = fetch) => {
    const res = await fetcher(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form), signal: AbortSignal.timeout(15_000) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new AppError('GOOGLE', `Google refused the request (${body.error || res.status})`, 502);
    return body;
};

const exchange = (code, fetcher) => { const c = config(); return post(c.tokenUrl, { code, client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: c.redirectUri, grant_type: 'authorization_code' }, fetcher); };
const accessTokenFor = async (refreshToken, fetcher) => { const c = config(); return (await post(c.tokenUrl, { refresh_token: refreshToken, client_id: c.clientId, client_secret: c.clientSecret, grant_type: 'refresh_token' }, fetcher)).access_token; };
const revoke = (token, fetcher) => post(config().revokeUrl, { token }, fetcher).catch(() => null);

const get = async (url, accessToken, fetcher = fetch) => {
    const res = await fetcher(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(20_000) });
    const text = await res.text();
    if (!res.ok) { const e = new AppError('GOOGLE', `YouTube refused the request (${res.status})`, 502); e.detail = text.slice(0, 300); throw e; }
    return JSON.parse(text);
};

/** The signed-in person's own channel. */
const ownChannel = async (accessToken, fetcher) => {
    const data = await get(`${config().ytApi}/channels?${new URLSearchParams({ part: 'snippet', mine: 'true' })}`, accessToken, fetcher);
    const item = data.items?.[0];
    if (!item) throw new AppError('NO_CHANNEL', 'That Google account has no YouTube channel.', 409);
    return { id: item.id, title: String(item.snippet.title).slice(0, 200) };
};

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const rowsOf = (data) => { const names = (data.columnHeaders ?? []).map((h) => h.name); return (data.rows ?? []).map((r) => Object.fromEntries(names.map((n, i) => [n, r[i]]))); };

/**
 * Daily analytics for the last `days` days (the window ends yesterday, since data trails by a day or two).
 * Revenue is asked for only when the sign-in allowed it; if YouTube refuses it (the channel is not in the Partner Programme) the
 * numbers are returned without revenue. Revenue is never estimated.
 */
const dailyReport = async (accessToken, { days = 28, monetary = false, now = Date.now(), fetcher } = {}) => {
    const base = { ids: 'channel==MINE', startDate: iso(now - days * DAY), endDate: iso(now - DAY), dimensions: 'day', sort: 'day' };
    const basic = ['views', 'estimatedMinutesWatched', 'subscribersGained', 'subscribersLost'];
    const ask = async (metrics) => rowsOf(await get(`${config().analyticsUrl}?${new URLSearchParams({ ...base, metrics: metrics.join(',') })}`, accessToken, fetcher));
    if (monetary) {
        try { return { rows: await ask([...basic, 'estimatedRevenue']), revenue: true }; } catch { /* not monetised, or not allowed: fall through */ }
    }
    return { rows: await ask(basic), revenue: false };
};

module.exports = { SCOPES, BASE_SCOPES, CHANNEL_SCOPE, READ_SCOPE, MONEY_SCOPE, NONCE_COOKIE, config, enabled, seal, unseal, makeState, readState, cookieOf, nonceCookie, authorizeUrl, exchange, accessTokenFor, revoke, ownChannel, dailyReport };
