import { describe, it, expect, beforeAll } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let oauth;

beforeAll(() => {
  process.env.OAUTH_GATEWAY_APP_ORIGINS = 'https://ai.baalvion.com/, http://localhost:3113';
  process.env.OAUTH_PUBLIC_BASE_URL = 'https://shop.example';
  oauth = require('../../service/oauthLogin');
});

describe('sites that sign in through the gateway', () => {
  it('only an exact listed origin is accepted', () => {
    expect(oauth.gatewayApp('https://ai.baalvion.com')).toBe('https://ai.baalvion.com');
    for (const bad of ['https://ai.baalvion.com.evil.com', 'https://evil.com', 'https://ai.baalvion.com/path', '', undefined, 5]) {
      expect(oauth.gatewayApp(bad)).toBeNull();
    }
  });

  it('their callback goes through the gateway; everyone else keeps the old one', () => {
    expect(oauth.redirectUri('google', 'https://ai.baalvion.com')).toBe('https://ai.baalvion.com/auth-bff/auth/oauth/google/callback');
    expect(oauth.redirectUri('google')).toBe('https://shop.example/auth-bff/oauth/google/callback');
    expect(oauth.redirectUri('google', 'https://evil.com')).toBe('https://shop.example/auth-bff/oauth/google/callback');
  });
});
