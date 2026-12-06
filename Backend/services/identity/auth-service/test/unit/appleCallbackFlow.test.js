import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import http from 'node:http';

const require = createRequire(import.meta.url);

// Production settings, so the cookie rules that matter for Apple's cross-site POST are the real ones.
process.env.NODE_ENV = 'production';
const ec = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.APPLE_OAUTH_CLIENT_ID = 'com.baalvion.web';
process.env.APPLE_OAUTH_TEAM_ID = 'TEAM123456';
process.env.APPLE_OAUTH_KEY_ID = 'KEY1234567';
process.env.APPLE_OAUTH_PRIVATE_KEY = ec.privateKey.export({ type: 'pkcs8', format: 'pem' });
process.env.OAUTH_PUBLIC_BASE_URL = 'https://shop.example';
process.env.OAUTH_APP_URL = 'https://shop.example';
process.env.CMS_BASE_URL = 'http://127.0.0.1:9';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
let server, base, oauth, realFetch, logins;

beforeAll(async () => {
  const express = require('express');
  const cookieParser = require('cookie-parser');
  oauth = require('../../service/oauthLogin');
  logins = [];
  oauth.loginWithProfile = async (profile) => { logins.push(profile); return { refreshToken: 'refresh-abc' }; };
  const ctrl = require('../../controller/oauthController');
  const app = express();
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.get('/oauth/:provider/start', ctrl.start);
  app.post('/oauth/:provider/callback', ctrl.callback);
  server = http.createServer(app);
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;

  // Stand in for Apple's servers only; our own requests go through.
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('https://appleid.apple.com/auth/keys')) {
      return new Response(JSON.stringify({ keys: [{ ...rsa.publicKey.export({ format: 'jwk' }), kid: 'k1' }] }));
    }
    if (String(url).startsWith('https://appleid.apple.com/auth/token')) {
      const sent = new URLSearchParams(init.body);
      const nonce = globalThis.__nonce;
      const input = `${b64({ alg: 'RS256', kid: 'k1' })}.${b64({ iss: 'https://appleid.apple.com', aud: sent.get('client_id'), exp: Math.floor(Date.now() / 1000) + 600, sub: 'apple-1', email: 'new@privaterelay.appleid.com', email_verified: 'true', nonce })}`;
      const id_token = `${input}.${crypto.sign('RSA-SHA256', Buffer.from(input), rsa.privateKey).toString('base64url')}`;
      globalThis.__sentSecret = sent.get('client_secret');
      return new Response(JSON.stringify({ id_token }));
    }
    return realFetch(url, init);
  };
});

afterAll(() => { globalThis.fetch = realFetch; server.close(); });

async function startApple() {
  const res = await realFetch(`${base}/oauth/apple/start?returnTo=/dashboard`, { redirect: 'manual' });
  const location = new URL(res.headers.get('location'));
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith('oauth_tx='));
  return { location, cookie, state: location.searchParams.get('state') };
}

describe('Sign in with Apple, start to finish', () => {
  it('starts: sends the person to Apple and sets a cookie that survives a cross-site POST', async () => {
    const { location, cookie } = await startApple();
    expect(location.origin + location.pathname).toBe('https://appleid.apple.com/auth/authorize');
    expect(location.searchParams.get('response_mode')).toBe('form_post');
    expect(location.searchParams.get('redirect_uri')).toBe('https://shop.example/auth-bff/oauth/apple/callback');
    expect(cookie).toMatch(/SameSite=None/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/HttpOnly/i);
  });

  it('finishes: Apple POSTs back, the session starts, the name is kept, and the browser is sent on with a GET redirect', async () => {
    const { cookie, state } = await startApple();
    globalThis.__nonce = state;
    const res = await realFetch(`${base}/oauth/apple/callback`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: cookie.split(';')[0] },
      body: new URLSearchParams({ code: 'apple-code', state, user: JSON.stringify({ name: { firstName: 'Asha', lastName: 'Rao' } }) }),
    });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('https://shop.example/dashboard?oauth=ok');
    expect(logins.at(-1)).toMatchObject({ provider: 'apple', providerUserId: 'apple-1', email: 'new@privaterelay.appleid.com', fullName: 'Asha Rao' });
    expect(res.headers.getSetCookie().join('\n')).toMatch(/refresh/i);
    // The secret we sent Apple is a signed ES256 token for our Services ID.
    const claims = JSON.parse(Buffer.from(globalThis.__sentSecret.split('.')[1], 'base64url'));
    expect(claims).toMatchObject({ iss: 'TEAM123456', sub: 'com.baalvion.web', aud: 'https://appleid.apple.com' });
  });

  it('refuses a POST with the wrong state, or without the start cookie', async () => {
    const { cookie } = await startApple();
    const post = (headers, state) => realFetch(`${base}/oauth/apple/callback`, {
      method: 'POST', redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
      body: new URLSearchParams({ code: 'c', state }),
    });
    const before = logins.length;
    const wrong = await post({ cookie: cookie.split(';')[0] }, 'not-the-state');
    expect(wrong.headers.get('location')).toContain('oauth_error=state_mismatch');
    const none = await post({}, 'x');
    expect(none.headers.get('location')).toContain('oauth_error=invalid_state');
    expect(logins.length).toBe(before);
  });

  it('shows an Apple cancel as a plain "not allowed" message', async () => {
    const { cookie, state } = await startApple();
    const res = await realFetch(`${base}/oauth/apple/callback`, {
      method: 'POST', redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: cookie.split(';')[0] },
      body: new URLSearchParams({ error: 'user_cancelled_authorize', state }),
    });
    expect(res.headers.get('location')).toContain('oauth_error=provider_denied');
  });
});
