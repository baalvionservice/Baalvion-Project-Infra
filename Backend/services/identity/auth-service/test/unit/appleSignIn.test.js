import { describe, it, expect, beforeAll } from 'vitest';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
let providers;
let oauth;

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

beforeAll(() => {
  process.env.OAUTH_PUBLIC_BASE_URL = 'https://shop.example';
  process.env.CMS_BASE_URL = 'http://127.0.0.1:9';
  providers = require('../../service/oauthProviders');
  oauth = require('../../service/oauthLogin');
});

describe('Apple client secret', () => {
  it('is an ES256 token Apple can verify with the matching public key', () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
    const jwt = providers.makeAppleClientSecret({ teamId: 'TEAM123456', keyId: 'KEY1234567', clientId: 'com.baalvion.web', privateKey: pem, now: 1000 });
    const [h, c, sig] = jwt.split('.');
    expect(JSON.parse(Buffer.from(h, 'base64url'))).toEqual({ alg: 'ES256', kid: 'KEY1234567', typ: 'JWT' });
    expect(JSON.parse(Buffer.from(c, 'base64url'))).toEqual({ iss: 'TEAM123456', iat: 1000, exp: 1300, aud: 'https://appleid.apple.com', sub: 'com.baalvion.web' });
    expect(crypto.verify('sha256', Buffer.from(`${h}.${c}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url'))).toBe(true);
  });

  it('accepts a key stored on one line with \\n escapes (how an env var holds it)', () => {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const oneLine = privateKey.export({ type: 'pkcs8', format: 'pem' }).trim().split('\n').join('\\n');
    expect(() => providers.makeAppleClientSecret({ teamId: 'T', keyId: 'K', clientId: 'c', privateKey: oneLine })).not.toThrow();
  });

  it('accepts a key pasted flattened onto one line with no line breaks', () => {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const flat = privateKey.export({ type: 'pkcs8', format: 'pem' }).split('\n').join('');
    const jwt = providers.makeAppleClientSecret({ teamId: 'T', keyId: 'K', clientId: 'c', privateKey: flat });
    expect(jwt.split('.')).toHaveLength(3);
    expect(providers.pemOf('')).toBe('');
  });

  it('refuses to sign when anything is missing', () => {
    expect(() => providers.makeAppleClientSecret({ teamId: 'T', keyId: 'K', clientId: 'c' })).toThrow();
  });
});

describe('Apple id_token check', () => {
  const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...rsa.publicKey.export({ format: 'jwk' }), kid: 'apple-key-1' };
  const jwks = { keys: [jwk] };
  const sign = (claims, header = { alg: 'RS256', kid: 'apple-key-1' }, key = rsa.privateKey) => {
    const input = `${b64(header)}.${b64(claims)}`;
    return `${input}.${crypto.sign('RSA-SHA256', Buffer.from(input), key).toString('base64url')}`;
  };
  const good = { iss: 'https://appleid.apple.com', aud: 'com.baalvion.web', exp: 5000, sub: 'apple-user-1', email: 'a@privaterelay.appleid.com', email_verified: 'true', nonce: 'n1' };
  const opts = { jwks, clientId: 'com.baalvion.web', nonce: 'n1', now: 1000 };

  it('accepts a genuine token', () => {
    expect(providers.verifyAppleIdToken(sign(good), opts).sub).toBe('apple-user-1');
  });

  it('rejects a forged signature, wrong audience, wrong issuer, expiry, nonce and unknown key', () => {
    const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    expect(() => providers.verifyAppleIdToken(sign(good, undefined, other), opts)).toThrow(/signature/);
    expect(() => providers.verifyAppleIdToken(sign({ ...good, aud: 'someone.else' }), opts)).toThrow(/audience/);
    expect(() => providers.verifyAppleIdToken(sign({ ...good, iss: 'https://evil.example' }), opts)).toThrow(/issuer/);
    expect(() => providers.verifyAppleIdToken(sign({ ...good, exp: 999 }), opts)).toThrow(/expired/);
    expect(() => providers.verifyAppleIdToken(sign({ ...good, nonce: 'other' }), opts)).toThrow(/nonce/);
    expect(() => providers.verifyAppleIdToken(sign(good, { alg: 'RS256', kid: 'unknown' }), opts)).toThrow(/key/);
  });

  it('rejects an unsigned (alg none) or HS256 token', () => {
    expect(() => providers.verifyAppleIdToken(`${b64({ alg: 'none', kid: 'apple-key-1' })}.${b64(good)}.`, opts)).toThrow();
    expect(() => providers.verifyAppleIdToken(sign(good, { alg: 'HS256', kid: 'apple-key-1' }), opts)).toThrow(/algorithm/);
  });
});

describe('Apple sign-in address and profile', () => {
  it('asks for a POST back, name and email, a nonce, and no PKCE', () => {
    const url = providers.buildAuthorizeUrl('apple', { clientId: 'com.baalvion.web', redirectUri: 'https://research.baalvion.com/auth-bff/oauth/apple/callback', state: 's1', nonce: 's1', codeChallenge: 'x' });
    expect(url.startsWith('https://appleid.apple.com/auth/authorize?')).toBe(true);
    const q = new URL(url).searchParams;
    expect(q.get('response_mode')).toBe('form_post');
    expect(q.get('scope')).toBe('name email');
    expect(q.get('nonce')).toBe('s1');
    expect(q.has('code_challenge')).toBe(false);
    expect(url).toContain('scope=name%20email');
    expect(url).not.toContain('+');
  });

  it('takes the name from Apple\'s one-time field and trusts a relay address', () => {
    const p = providers.normalizeProfile('apple', { sub: 'u1', email: 'X@privaterelay.appleid.com', email_verified: 'true' }, { name: { firstName: 'Asha', lastName: 'Rao' } });
    expect(p).toMatchObject({ provider: 'apple', providerUserId: 'u1', email: 'x@privaterelay.appleid.com', fullName: 'Asha Rao', emailVerified: true });
    expect(providers.normalizeProfile('apple', { sub: 'u1', email: 'a@b.c', email_verified: false }).emailVerified).toBe(false);
    expect(providers.normalizeProfile('apple', { sub: 'u1', email: 'a@b.c', email_verified: true }).fullName).toBe('');
  });
});

describe('Apple keys on a site', () => {
  it('stay off until all four parts exist, and a site never borrows shared ones', async () => {
    expect(await oauth.isConfigured('apple')).toBe(false);
    expect(await oauth.isConfigured('apple', 'https://research.baalvion.com')).toBe(false);
    expect(oauth.redirectUri('apple', 'https://research.baalvion.com')).toBe('https://research.baalvion.com/auth-bff/oauth/apple/callback');
    expect(oauth.isSupportedProvider('apple')).toBe(true);
  });
});
