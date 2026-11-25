'use strict';
// Proves a creator controls a YouTube channel through Google's own sign-in. The access token is
// used once and thrown away: nothing from the creator's Google account is stored but the channel ID.
const crypto = require('crypto');

const SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';
const config = () => {
    const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret, GOOGLE_REDIRECT_URI: redirect, MEDIA_STATE_SECRET: state } = process.env;
    return id && secret && redirect && state && state.length >= 32 ? { id, secret, redirect, state } : null;
};

const sign = (value) => crypto.createHmac('sha256', config().state).update(value).digest('base64url');

// The state ties Google's answer to the account that started the request, for ten minutes.
const makeState = (userId, now = Date.now()) => {
    const payload = `${userId}.${now + 600_000}`;
    return `${payload}.${sign(payload)}`;
};
const checkState = (state, userId, now = Date.now()) => {
    const [owner, expires, signature = ''] = String(state).split('.');
    const expected = sign(`${owner}.${expires}`);
    return signature.length === expected.length
        && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
        && owner === String(userId)
        && Number(expires) > now;
};

const authUrl = (userId) => {
    const c = config();
    const params = new URLSearchParams({
        client_id: c.id, redirect_uri: c.redirect, response_type: 'code', scope: SCOPE, access_type: 'online', prompt: 'consent', state: makeState(userId),
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
};

const fetchOwnChannels = async (code, fetcher = fetch) => {
    const c = config();
    const tokenResponse = await fetcher('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: c.id, client_secret: c.secret, redirect_uri: c.redirect, grant_type: 'authorization_code' }),
        signal: AbortSignal.timeout(10_000),
    });
    if (!tokenResponse.ok) throw new Error('Google refused the sign-in code');
    const { access_token: token } = await tokenResponse.json();
    const response = await fetcher('https://www.googleapis.com/youtube/v3/channels?part=id&mine=true', {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error('YouTube did not return your channels');
    const { items = [] } = await response.json();
    // Access is given back as soon as the question is answered.
    await fetcher('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token }),
        signal: AbortSignal.timeout(10_000),
    }).catch((err) => console.error('[BrandConnector] token revoke failed:', err.message));
    return items.map((item) => item.id);
};

module.exports = { enabled: () => config() !== null, authUrl, checkState, makeState, fetchOwnChannels };
