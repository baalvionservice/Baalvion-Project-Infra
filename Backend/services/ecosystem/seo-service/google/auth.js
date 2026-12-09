'use strict';
const fs = require('node:fs');
const { createSign } = require('node:crypto');
const config = require('../config/appConfig');
const { AppError } = require('../utils/errors');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPES = 'https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/analytics.readonly';
const unavailable = (message) => new AppError('GOOGLE_UNAVAILABLE', message, 503);
let cached = null;

function serviceAccount() {
    const { keyJson, keyFile } = config.google;
    if (!keyJson && !keyFile) return null;
    try {
        const key = JSON.parse(keyJson || fs.readFileSync(keyFile, 'utf8'));
        if (!key.client_email || !key.private_key) throw new Error('incomplete');
        return key;
    } catch {
        // The parse error can quote the key, so it is not passed on.
        throw unavailable('The Google key is set but cannot be read.');
    }
}

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

async function accessToken(fetcher = fetch) {
    if (cached && cached.expires > Date.now() + 60_000) return cached.token;
    const key = serviceAccount();
    if (!key) throw unavailable('Google is not connected yet. An administrator has to add the service account key.');
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: key.client_email, scope: SCOPES, aud: TOKEN_URL, iat: now, exp: now + 3600 })}`;
    const signature = createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url');
    const response = await fetcher(TOKEN_URL, {
        method: 'POST',
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
        signal: AbortSignal.timeout(20_000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.access_token) throw unavailable('Google refused the service account key.');
    cached = { token: body.access_token, expires: Date.now() + (body.expires_in || 3600) * 1000 };
    return cached.token;
}

function status() {
    let email = null;
    let problem = null;
    try { email = serviceAccount()?.client_email || null; } catch (err) { problem = err.message; }
    return { connected: Boolean(email), serviceAccountEmail: email, pageSpeedKey: Boolean(config.google.pageSpeedKey), problem };
}

const reset = () => { cached = null; };

module.exports = { accessToken, status, reset, unavailable };
