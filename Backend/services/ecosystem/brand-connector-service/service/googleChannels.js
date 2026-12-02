'use strict';
// Connecting a creator's own YouTube channel through Google (read-only), and reading its own analytics.
// Google's addresses can be changed by settings, so tests run against a stand-in. Secrets are never logged or returned.
const crypto = require('crypto');
const { AppError } = require('../utils/errors');

const SCOPES = [
    'https://www.googleapis.com/auth/youtube.readonly',
    'https://www.googleapis.com/auth/yt-analytics.readonly',
    'https://www.googleapis.com/auth/yt-analytics-monetary.readonly',
];
const READ_SCOPE = 'https://www.googleapis.com/auth/yt-analytics.readonly';
const MONEY_SCOPE = 'https://www.googleapis.com/auth/yt-analytics-monetary.readonly';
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

// ---- the signed "state" ties Google's answer to the user who started it, for ten minutes ----
const sign = (value) => crypto.createHmac('sha256', config().tokenKey).update(value).digest('base64url');
const makeState = (userId, now = Date.now()) => { const payload = `${Buffer.from(String(userId)).toString('base64url')}.${now + 600_000}.${crypto.randomBytes(8).toString('hex')}`; return `${payload}.${sign(payload)}`; };
const readState = (state, now = Date.now()) => {
    const parts = String(state || '').split('.');
    if (parts.length !== 4) return null;
    const payload = parts.slice(0, 3).join('.');
    const expected = sign(payload);
    const ok = parts[3].length === expected.length && crypto.timingSafeEqual(Buffer.from(parts[3]), Buffer.from(expected));
    if (!ok || Number(parts[1]) <= now) return null;
    return Buffer.from(parts[0], 'base64url').toString('utf8');
};

const authorizeUrl = (userId) => {
    need();
    const c = config();
    return `${c.authUrl}?${new URLSearchParams({
        client_id: c.clientId, redirect_uri: c.redirectUri, response_type: 'code', scope: SCOPES.join(' '),
        access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state: makeState(userId),
    })}`;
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

module.exports = { SCOPES, READ_SCOPE, MONEY_SCOPE, config, enabled, seal, unseal, makeState, readState, authorizeUrl, exchange, accessTokenFor, revoke, ownChannel, dailyReport };
