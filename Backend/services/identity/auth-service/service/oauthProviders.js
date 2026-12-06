'use strict';

/**
 * Pure provider metadata + helpers for consumer social login (Google / Facebook / Discord).
 * Dependency-free (crypto only) so it unit-tests without the DB/config chain.
 * Network + DB work lives in oauthLogin.js. ('github' is retained but dormant.)
 */

const crypto = require('crypto');

const SUPPORTED = ['google', 'facebook', 'github', 'discord', 'apple'];
const isSupportedProvider = (provider) => SUPPORTED.includes(provider);

const ENDPOINTS = {
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    userInfo: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid email profile',
  },
  facebook: {
    authorize: 'https://www.facebook.com/v19.0/dialog/oauth',
    token: 'https://graph.facebook.com/v19.0/oauth/access_token',
    userInfo: 'https://graph.facebook.com/me?fields=id,name,email,picture.type(large)',
    scope: 'email public_profile',
  },
  github: {
    authorize: 'https://github.com/login/oauth/authorize',
    token: 'https://github.com/login/oauth/access_token',
    userInfo: 'https://api.github.com/user',
    emails: 'https://api.github.com/user/emails',
    scope: 'read:user user:email',
  },
  discord: {
    authorize: 'https://discord.com/api/oauth2/authorize',
    token: 'https://discord.com/api/oauth2/token',
    userInfo: 'https://discord.com/api/users/@me',
    scope: 'identify email',
  },
  // Apple has no userInfo call: the person's details arrive in the signed id_token.
  apple: {
    authorize: 'https://appleid.apple.com/auth/authorize',
    token: 'https://appleid.apple.com/auth/token',
    keys: 'https://appleid.apple.com/auth/keys',
    issuer: 'https://appleid.apple.com',
    scope: 'name email',
  },
};

function buildAuthorizeUrl(provider, { clientId, redirectUri, state, codeChallenge, nonce } = {}) {
  const ep = ENDPOINTS[provider];
  if (!ep) throw new Error(`unsupported provider: ${provider}`);

  const url = new URL(ep.authorize);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', ep.scope);
  url.searchParams.set('state', state);

  if (provider === 'google') {
    url.searchParams.set('access_type', 'online');
    url.searchParams.set('prompt', 'select_account');
    url.searchParams.set('include_granted_scopes', 'true');
    if (codeChallenge) {
      url.searchParams.set('code_challenge', codeChallenge);
      url.searchParams.set('code_challenge_method', 'S256');
    }
  }
  if ((provider === 'facebook' || provider === 'discord') && codeChallenge) {
    url.searchParams.set('code_challenge', codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
  }
  if (provider === 'github') {
    url.searchParams.set('allow_signup', 'true');
  }
  if (provider === 'discord') {
    url.searchParams.set('prompt', 'consent');
  }
  if (provider === 'apple') {
    // Apple only releases name + email by POSTing them back to us (form_post). It ignores PKCE.
    url.searchParams.set('response_mode', 'form_post');
    if (nonce) url.searchParams.set('nonce', nonce);
    // Apple wants the scope space as %20, not +.
    return url.toString().split('+').join('%20');
  }
  return url.toString();
}

// ── Sign in with Apple ──
// The "client secret" is a short-lived ES256 token we sign ourselves with the .p8 key from Apple.
// Node's crypto only, so no extra package is needed.
// A .p8 can arrive with real line breaks, with "\n" typed in (env files), or flattened onto one line (a one-line form box).
// All three become the same standard PEM.
// The marker lines are built from parts so no key-shaped text sits in the source.
const PEM_BEGIN = ['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' ');
const PEM_END = ['-----END', 'PRIVATE', 'KEY-----'].join(' ');
function pemOf(key) {
  const text = String(key || '').split('\\n').join('\n').trim();
  const body = text.split(PEM_BEGIN).join('').split(PEM_END).join('').split(/\s+/).join('');
  if (!body) return '';
  return [PEM_BEGIN, ...body.match(/.{1,64}/g), PEM_END, ''].join('\n');
}

function makeAppleClientSecret({ teamId, keyId, clientId, privateKey, now = Math.floor(Date.now() / 1000), ttlSeconds = 300 } = {}) {
  if (!teamId || !keyId || !clientId || !privateKey) throw new Error('apple client secret needs teamId, keyId, clientId and privateKey');
  const header = { alg: 'ES256', kid: keyId, typ: 'JWT' };
  const claims = { iss: teamId, iat: now, exp: now + ttlSeconds, aud: 'https://appleid.apple.com', sub: clientId };
  const part = (o) => b64url(Buffer.from(JSON.stringify(o), 'utf8'));
  const input = `${part(header)}.${part(claims)}`;
  // ieee-p1363 = the raw r||s signature JWT needs (not DER).
  const signature = crypto.sign('sha256', Buffer.from(input), { key: pemOf(privateKey), dsaEncoding: 'ieee-p1363' });
  return `${input}.${b64url(signature)}`;
}

/** Checks an Apple id_token against Apple's published keys. `jwks` is Apple's { keys: [...] }. Returns the claims or throws. */
function verifyAppleIdToken(idToken, { jwks, clientId, nonce, now = Math.floor(Date.now() / 1000) } = {}) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new Error('malformed id_token');
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  if (header.alg !== 'RS256') throw new Error('unexpected id_token algorithm');
  const jwk = ((jwks && jwks.keys) || []).find((k) => k.kid === header.kid && k.kty === 'RSA');
  if (!jwk) throw new Error('id_token key not found');
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(parts[2], 'base64url'));
  if (!ok) throw new Error('id_token signature invalid');
  if (claims.iss !== ENDPOINTS.apple.issuer) throw new Error('id_token issuer invalid');
  if (claims.aud !== clientId) throw new Error('id_token audience invalid');
  if (!claims.exp || claims.exp < now) throw new Error('id_token expired');
  if (nonce && claims.nonce !== nonce) throw new Error('id_token nonce mismatch');
  return claims;
}

// ── PKCE (RFC 7636) — verifier stays server-side (tx cookie); never sent to provider. ──
// Node's native 'base64url' = URL-safe + unpadded; no regex (avoids the ReDoS on replaces).
const b64url = (buf) => buf.toString('base64url');
const challengeFromVerifier = (verifier) => b64url(crypto.createHash('sha256').update(verifier).digest());
function createPkce() {
  const verifier = b64url(crypto.randomBytes(32));
  return { verifier, challenge: challengeFromVerifier(verifier) };
}

// ── Transaction cookie (state nonce + provider + PKCE verifier) — base64url JSON. ──
function encodeTx(obj) {
  return b64url(Buffer.from(JSON.stringify(obj), 'utf8'));
}
function decodeTx(value) {
  if (!value || typeof value !== 'string') return null;
  try {
    const json = Buffer.from(value, 'base64url').toString('utf8');
    const obj = JSON.parse(json);
    return obj && typeof obj === 'object' && obj.nonce && obj.provider ? obj : null;
  } catch {
    return null;
  }
}

/** Normalize → { provider, providerUserId, email, fullName, avatarUrl, emailVerified }. */
function normalizeProfile(provider, raw = {}, emails = null) {
  if (provider === 'google') {
    return {
      provider,
      providerUserId: raw.sub ? String(raw.sub) : '',
      email: raw.email ? String(raw.email).toLowerCase() : '',
      fullName: raw.name || [raw.given_name, raw.family_name].filter(Boolean).join(' ') || '',
      avatarUrl: raw.picture || null,
      emailVerified: raw.email_verified === true || raw.email_verified === 'true',
    };
  }
  if (provider === 'facebook') {
    const pic = raw.picture && raw.picture.data ? raw.picture.data.url : (typeof raw.picture === 'string' ? raw.picture : null);
    return {
      provider,
      providerUserId: raw.id ? String(raw.id) : '',
      email: raw.email ? String(raw.email).toLowerCase() : '',
      fullName: raw.name || '',
      avatarUrl: pic || null,
      emailVerified: !!raw.email, // Facebook only returns verified emails
    };
  }
  if (provider === 'github') {
    let email = raw.email ? String(raw.email).toLowerCase() : '';
    let emailVerified = false;
    if (Array.isArray(emails)) {
      const primary = emails.find((e) => e && e.primary && e.verified) || emails.find((e) => e && e.verified);
      if (primary && primary.email) {
        email = String(primary.email).toLowerCase();
        emailVerified = true;
      }
    }
    return {
      provider,
      providerUserId: raw.id ? String(raw.id) : '',
      email,
      fullName: raw.name || raw.login || '',
      avatarUrl: raw.avatar_url || null,
      emailVerified,
    };
  }
  if (provider === 'discord') {
    return {
      provider,
      providerUserId: raw.id ? String(raw.id) : '',
      email: raw.email ? String(raw.email).toLowerCase() : '',
      fullName: raw.global_name || raw.username || '',
      avatarUrl: raw.avatar && raw.id ? `https://cdn.discordapp.com/avatars/${raw.id}/${raw.avatar}.png` : null,
      // Discord only issues the `email` scope value once the account's email is verified.
      emailVerified: raw.verified === true,
    };
  }
  if (provider === 'apple') {
    // `raw` = verified id_token claims. `emails` carries Apple's one-time `user` field ({ name: { firstName, lastName } }).
    const n = (emails && emails.name) || {};
    return {
      provider,
      providerUserId: raw.sub ? String(raw.sub) : '',
      email: raw.email ? String(raw.email).toLowerCase() : '',
      fullName: [n.firstName, n.lastName].filter(Boolean).join(' '),
      avatarUrl: null,
      // Apple sends this as a boolean or the string "true". A hidden-email relay address counts: Apple verified it.
      emailVerified: raw.email_verified === true || raw.email_verified === 'true',
    };
  }
  throw new Error(`unsupported provider: ${provider}`);
}

module.exports = {
  SUPPORTED,
  ENDPOINTS,
  isSupportedProvider,
  makeAppleClientSecret,
  verifyAppleIdToken,
  pemOf,
  buildAuthorizeUrl,
  createPkce,
  challengeFromVerifier,
  encodeTx,
  decodeTx,
  normalizeProfile,
};
