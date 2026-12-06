import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';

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
let ctrl, oauth, realFetch, logins, appleNonce, sentSecret;

// A stand-in for the browser's side of express: records what the controller sets and where it sends the person.
function fakeRes() {
  const out = { cookies: [], cleared: [], redirectTo: null, status: null };
  return {
    out,
    cookie(name, value, options) { out.cookies.push({ name, value, options }); },
    clearCookie(name, options) { out.cleared.push({ name, options }); },
    redirect(a, b) { out.status = b === undefined ? 302 : a; out.redirectTo = b === undefined ? a : b; },
    json(body) { out.json = body; },
  };
}

beforeAll(() => {
  oauth = require('../../service/oauthLogin');
  logins = [];
  oauth.loginWithProfile = async (profile) => { logins.push(profile); return { refreshToken: 'refresh-abc' }; };
  ctrl = require('../../controller/oauthController');

  // Stand in for Apple's servers only.
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('https://appleid.apple.com/auth/keys')) {
      return new Response(JSON.stringify({ keys: [{ ...rsa.publicKey.export({ format: 'jwk' }), kid: 'k1' }] }));
    }
    if (String(url).startsWith('https://appleid.apple.com/auth/token')) {
      const sent = new URLSearchParams(init.body);
      sentSecret = sent.get('client_secret');
      const input = `${b64({ alg: 'RS256', kid: 'k1' })}.${b64({ iss: 'https://appleid.apple.com', aud: sent.get('client_id'), exp: Math.floor(Date.now() / 1000) + 600, sub: 'apple-1', email: 'new@privaterelay.appleid.com', email_verified: 'true', nonce: appleNonce })}`;
      const id_token = `${input}.${crypto.sign('RSA-SHA256', Buffer.from(input), rsa.privateKey).toString('base64url')}`;
      return new Response(JSON.stringify({ id_token }));
    }
    return realFetch(url, init);
  };
});

afterAll(() => { globalThis.fetch = realFetch; });

async function startApple() {
  const res = fakeRes();
  await ctrl.start({ params: { provider: 'apple' }, query: { returnTo: '/dashboard' }, headers: {}, get: () => undefined }, res);
  const location = new URL(res.out.redirectTo);
  return { location, cookie: res.out.cookies.find((c) => c.name === 'oauth_tx'), state: location.searchParams.get('state') };
}

async function postBack(body, cookie) {
  const res = fakeRes();
  const req = { method: 'POST', params: { provider: 'apple' }, query: {}, body, cookies: cookie ? { oauth_tx: cookie.value } : {}, headers: {}, get: () => undefined, ip: '127.0.0.1' };
  await ctrl.callback(req, res);
  return res.out;
}

describe('Sign in with Apple, start to finish', () => {
  it('starts: sends the person to Apple and sets a cookie that survives a cross-site POST', async () => {
    const { location, cookie } = await startApple();
    expect(location.origin + location.pathname).toBe('https://appleid.apple.com/auth/authorize');
    expect(location.searchParams.get('response_mode')).toBe('form_post');
    expect(location.searchParams.get('redirect_uri')).toBe('https://shop.example/auth-bff/oauth/apple/callback');
    expect(cookie.options).toMatchObject({ httpOnly: true, secure: true, sameSite: 'none' });
  });

  it('finishes: Apple POSTs back, the session starts, the name is kept, and the browser is sent on with a GET redirect', async () => {
    const { cookie, state } = await startApple();
    appleNonce = state;
    const out = await postBack({ code: 'apple-code', state, user: JSON.stringify({ name: { firstName: 'Asha', lastName: 'Rao' } }) }, cookie);
    // A 302 after Apple's POST: browsers always continue with a GET.
    expect(out.status).toBe(302);
    expect(out.redirectTo).toBe('https://shop.example/dashboard?oauth=ok');
    expect(logins.at(-1)).toMatchObject({ provider: 'apple', providerUserId: 'apple-1', email: 'new@privaterelay.appleid.com', fullName: 'Asha Rao' });
    expect(out.cookies.some((c) => /refresh/i.test(c.name))).toBe(true);
    // The start cookie is cleared with the same flags it was set with.
    expect(out.cleared[0].options).toMatchObject({ httpOnly: true, secure: true, sameSite: 'none' });
    // The secret we sent Apple is a signed ES256 token for our Services ID.
    const claims = JSON.parse(Buffer.from(sentSecret.split('.')[1], 'base64url'));
    expect(claims).toMatchObject({ iss: 'TEAM123456', sub: 'com.baalvion.web', aud: 'https://appleid.apple.com' });
  });

  it('refuses a POST with the wrong state, or without the start cookie', async () => {
    const { cookie } = await startApple();
    const before = logins.length;
    expect((await postBack({ code: 'c', state: 'not-the-state' }, cookie)).redirectTo).toContain('oauth_error=state_mismatch');
    expect((await postBack({ code: 'c', state: 'x' }, null)).redirectTo).toContain('oauth_error=invalid_state');
    expect(logins.length).toBe(before);
  });

  it('shows an Apple cancel as a plain "not allowed" message', async () => {
    const { cookie, state } = await startApple();
    expect((await postBack({ error: 'user_cancelled_authorize', state }, cookie)).redirectTo).toContain('oauth_error=provider_denied');
  });
});
