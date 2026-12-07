import { describe, it, expect, beforeAll } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

process.env.NODE_ENV = 'production';
process.env.REFRESH_COOKIE_DOMAIN = '.baalvion.com';
process.env.OAUTH_APP_URL = 'https://shop.example';
process.env.CMS_BASE_URL = 'http://127.0.0.1:9';

let ctrl, config;

beforeAll(() => {
  const oauth = require('../../service/oauthLogin');
  config = require('../../config/appConfig');
  // Stand in for the provider; only what the controller does with a successful sign-in is under test.
  oauth.decodeTx = () => ({ provider: 'google', nonce: 'n', verifier: 'v', returnTo: '/dashboard', app: tx.app });
  oauth.knownApp = (app) => app || null;
  oauth.exchangeAndFetchProfile = async () => ({});
  oauth.loginWithProfile = async () => ({ refreshToken: 'refresh-abc' });
  ctrl = require('../../controller/oauthController');
});

const tx = {};

async function signIn(app) {
  tx.app = app;
  const calls = [];
  const res = {
    cookie(name, value, options) { calls.push({ kind: 'set', name, value, options }); },
    clearCookie(name, options) { calls.push({ kind: 'clear', name, options }); },
    redirect(to) { calls.to = to; },
  };
  await ctrl.callback({ method: 'GET', params: { provider: 'google' }, query: { state: 'n', code: 'c' }, cookies: {}, headers: {} }, res);
  return { calls: calls.filter((c) => c.name === config.refreshCookieName), to: calls.to };
}

describe('the sign-in cookie after Google or Apple', () => {
  it('is the shared cookie on a baalvion.com site, so it replaces an older one', async () => {
    const { calls, to } = await signIn('https://research.baalvion.com');
    expect(to).toBe('https://research.baalvion.com/dashboard?oauth=ok');
    expect(calls[0]).toMatchObject({ kind: 'set', value: 'refresh-abc', options: { domain: '.baalvion.com', httpOnly: true, secure: true } });
    expect(calls[1].kind).toBe('clear');
    expect(calls[1].options.domain).toBeUndefined();
  });

  it('stays host-only on a site that cannot hold the shared cookie', async () => {
    for (const app of ['https://proxy.baalvionstack.com', 'https://notbaalvion.com']) {
      const { calls } = await signIn(app);
      expect(calls).toHaveLength(1);
      expect(calls[0].options.domain).toBeUndefined();
    }
  });
});
