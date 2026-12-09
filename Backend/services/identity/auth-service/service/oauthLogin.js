'use strict';

/**
 * Consumer social login (Google / Facebook / Discord) for the central identity stack.
 *
 * Amarisé (and any frontend that talks to auth-service directly) uses this. Mirrors the
 * proxy-service OAuth design, adapted to auth-service repos + issuance:
 *   - credentials resolved per-site from the CMS vault (admin panel) → env fallback
 *   - returning user matched by social identity, then linked by VERIFIED email
 *   - new user → fresh org + owner membership provisioned exactly like register()
 *   - session minted via authService.issueTokenPair (RS256) — same tokens as password login
 */

const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const config = require('../config/appConfig');
const providers = require('./oauthProviders');
const vault = require('./oauthCmsVault');
const { userRepo, orgRepo, sessionRepo, auditRepo } = require('../repositories');
const password = require('../utils/password');
const { issueTokenPair, presentUser } = require('./authService');
const { AppError } = require('../utils/errors');
const eventBus = require('../utils/eventBus');

const VAULT_PROVIDER = { google: 'google-oauth', facebook: 'facebook-oauth', github: 'github-oauth', discord: 'discord-oauth', apple: 'apple-oauth' };
const envClientFor = (p) =>
  p === 'google' ? config.oauth.google
  : p === 'facebook' ? config.oauth.facebook
  : p === 'discord' ? config.oauth.discord
  : p === 'apple' ? config.oauth.apple
  : null;

const siteSlugFor = (app) => (typeof app === 'string' ? config.oauth.siteApps.get(app) || null : null);

// Apple's "secret" is made from three ids plus the .p8 key, so they are checked as a set.
const appleClient = (clientId, teamId, keyId, privateKey) =>
  clientId && teamId && keyId && privateKey ? { clientId, teamId, keyId, privateKey: providers.pemOf(privateKey) } : null;

async function resolveClient(provider, app) {
  const slug = siteSlugFor(app);
  try {
    const entry = slug ? await vault.getProvider(VAULT_PROVIDER[provider], slug) : await vault.getProvider(VAULT_PROVIDER[provider]);
    if (entry && entry.enabled !== false) {
      const cfg = entry.config || {};
      const sec = entry.secrets || {};
      const clientId = cfg.clientId || sec.clientId;
      if (provider === 'apple') {
        const c = appleClient(clientId, cfg.teamId || sec.teamId, cfg.keyId || sec.keyId, sec.privateKey);
        if (c) return c;
      } else if (clientId && sec.clientSecret) {
        return { clientId, clientSecret: sec.clientSecret };
      }
    }
  } catch {
    /* vault unavailable → env fallback */
  }
  // A site with its own keys never borrows the shared ones.
  if (slug) return null;
  const c = envClientFor(provider);
  if (provider === 'apple') return c ? appleClient(c.clientId, c.teamId, c.keyId, c.privateKey) : null;
  return c && c.clientId && c.clientSecret ? { clientId: c.clientId, clientSecret: c.clientSecret } : null;
}

async function isConfigured(provider, app) {
  return !!(await resolveClient(provider, app));
}

// `app` is a gateway site from the allow-list; its callback goes through the gateway's /auth routes.
const gatewayApp = (app) => (typeof app === 'string' && config.oauth.gatewayAppOrigins.includes(app) ? app : null);
// A site that may be named in ?app= and returned to.
const knownApp = (app) => gatewayApp(app) || (siteSlugFor(app) ? app : null);
const redirectUri = (provider, app) => {
  if (gatewayApp(app)) return `${app}/auth-bff/auth/oauth/${provider}/callback`;
  const base = siteSlugFor(app) ? app : String(config.oauth.publicBaseUrl).replace(/\/$/, '');
  return `${base}/auth-bff/oauth/${provider}/callback`;
};

async function authorizeUrl(provider, { state, codeChallenge, app } = {}) {
  const c = await resolveClient(provider, app);
  if (!c) throw new AppError('OAUTH_NOT_CONFIGURED', 'Provider is not configured', 400);
  return providers.buildAuthorizeUrl(provider, { clientId: c.clientId, redirectUri: redirectUri(provider, app), state, codeChallenge, nonce: state });
}

async function exchangeCode(provider, { code, codeVerifier, app } = {}) {
  const c = await resolveClient(provider, app);
  if (!c) throw new AppError('OAUTH_NOT_CONFIGURED', 'Provider is not configured', 400);
  const ep = providers.ENDPOINTS[provider];
  const body = new URLSearchParams({
    client_id: c.clientId,
    client_secret: c.clientSecret,
    code,
    redirect_uri: redirectUri(provider, app),
    grant_type: 'authorization_code',
  });
  if (codeVerifier && (provider === 'google' || provider === 'facebook' || provider === 'discord')) body.set('code_verifier', codeVerifier);
  const res = await fetch(ep.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
  });
  if (!res.ok) throw new AppError('OAUTH_TOKEN_EXCHANGE_FAILED', 'Token exchange with provider failed', 502);
  const json = await res.json().catch(() => null);
  if (!json || !json.access_token) throw new AppError('OAUTH_TOKEN_EXCHANGE_FAILED', 'Provider returned no access token', 502);
  return json.access_token;
}

// ── Sign in with Apple ──
let appleKeys = { at: 0, jwks: null };
async function appleJwks() {
  if (appleKeys.jwks && Date.now() - appleKeys.at < 60 * 60 * 1000) return appleKeys.jwks;
  const res = await fetch(providers.ENDPOINTS.apple.keys);
  if (!res.ok) throw new AppError('OAUTH_PROFILE_FAILED', 'Could not reach Apple to check your sign-in', 502);
  appleKeys = { at: Date.now(), jwks: await res.json() };
  return appleKeys.jwks;
}

/** Trades Apple's code for an id_token, checks its signature, and returns the profile. `user` is Apple's one-time name field. */
async function appleProfile({ code, nonce, user, app } = {}) {
  const c = await resolveClient('apple', app);
  if (!c) throw new AppError('OAUTH_NOT_CONFIGURED', 'Provider is not configured', 400);
  const body = new URLSearchParams({
    client_id: c.clientId,
    client_secret: providers.makeAppleClientSecret(c),
    code,
    redirect_uri: redirectUri('apple', app),
    grant_type: 'authorization_code',
  });
  const res = await fetch(providers.ENDPOINTS.apple.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
  });
  if (!res.ok) throw new AppError('OAUTH_TOKEN_EXCHANGE_FAILED', 'Token exchange with provider failed', 502);
  const json = await res.json().catch(() => null);
  if (!json || !json.id_token) throw new AppError('OAUTH_TOKEN_EXCHANGE_FAILED', 'Provider returned no identity token', 502);
  let claims;
  try {
    claims = providers.verifyAppleIdToken(json.id_token, { jwks: await appleJwks(), clientId: c.clientId, nonce });
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError('OAUTH_PROFILE_FAILED', 'Could not verify your Apple sign-in', 502);
  }
  let who = null;
  try { who = typeof user === 'string' ? JSON.parse(user) : user || null; } catch { /* the name is optional */ }
  return checkProfile(providers.normalizeProfile('apple', claims, who));
}

async function fetchProfile(provider, accessToken) {
  const ep = providers.ENDPOINTS[provider];
  const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', 'User-Agent': 'baalvion-auth-oauth' };
  const res = await fetch(ep.userInfo, { headers });
  if (!res.ok) throw new AppError('OAUTH_PROFILE_FAILED', 'Could not fetch your profile from the provider', 502);
  const raw = await res.json().catch(() => ({}));
  let emails = null;
  if (provider === 'github') {
    try {
      const er = await fetch(ep.emails, { headers });
      if (er.ok) emails = await er.json();
    } catch {
      /* normalizeProfile rejects if no verified email */
    }
  }
  return checkProfile(providers.normalizeProfile(provider, raw, emails));
}

function checkProfile(profile) {
  if (!profile.providerUserId) throw new AppError('OAUTH_NO_ID', 'Provider did not return a user id', 400);
  if (!profile.email) throw new AppError('OAUTH_NO_EMAIL', 'Provider did not return an email address', 400);
  if (!profile.emailVerified) throw new AppError('OAUTH_EMAIL_UNVERIFIED', 'Your provider email is not verified', 400);
  if (profile.providerUserId.length > 255 || profile.email.length > 255) {
    throw new AppError('OAUTH_PROFILE_INVALID', 'Provider returned an invalid profile', 400);
  }
  if (profile.fullName && profile.fullName.length > 200) profile.fullName = profile.fullName.slice(0, 200);
  if (profile.avatarUrl && profile.avatarUrl.length > 1024) profile.avatarUrl = null;
  return profile;
}

async function exchangeAndFetchProfile(provider, { code, codeVerifier, app, nonce, user } = {}) {
  if (provider === 'apple') return appleProfile({ code, nonce, user, app });
  return fetchProfile(provider, await exchangeCode(provider, { code, codeVerifier, app }));
}

/**
 * Find-or-create the user, provision an org for new users, enforce the same gates as
 * login (status / org-suspension / MFA), and mint an RS256 session.
 * Returns { accessToken, refreshToken, expiresAt, user, isNewUser }.
 */
async function loginWithProfile(profile, { ipAddress, userAgent, brand } = {}) {
  const db = require('../models');
  const normEmail = String(profile.email).toLowerCase().trim();

  // 1 — existing social identity
  let user = await db.User.findOne({ where: { oauth_provider: profile.provider, oauth_provider_id: profile.providerUserId } });

  // 2 — else by email → link this provider (without clobbering a different linked id)
  if (!user) {
    user = await userRepo.findByEmail(normEmail);
    if (user) {
      const patch = {};
      if (!user.oauth_provider_id) {
        patch.oauth_provider = profile.provider;
        patch.oauth_provider_id = profile.providerUserId;
      }
      if (!user.avatar_url && profile.avatarUrl) patch.avatar_url = profile.avatarUrl;
      if (!user.email_verified_at) {
        patch.email_verified_at = new Date();
        // Nobody had proved this address until now, so whoever set the password may not be its
        // owner. Keeping it would let someone register another person's email and wait for them to
        // arrive through the provider. The password stops working and open sessions end.
        patch.password_hash = await password.hash('oauth-link:' + crypto.randomBytes(24).toString('hex'));
        await sessionRepo.revokeAllForUser(user.id);
      }
      if (Object.keys(patch).length) await db.User.update(patch, { where: { id: user.id } });
    }
  }

  let isNewUser = false;
  let orgId = null;

  // 3 — new user → create (passwordless) + provision org + owner membership (mirrors register)
  if (!user) {
    const randomHash = await password.hash('oauth:' + crypto.randomBytes(24).toString('hex'));
    user = await userRepo.create({ email: normEmail, passwordHash: randomHash, fullName: profile.fullName, brand });
    await db.User.update(
      { oauth_provider: profile.provider, oauth_provider_id: profile.providerUserId, avatar_url: profile.avatarUrl || null, email_verified_at: new Date() },
      { where: { id: user.id } },
    );
    const org = await orgRepo.create({ name: `${(profile.fullName || normEmail).split('@')[0]}'s Workspace`, ownerId: user.id, type: 'buyer' });
    await orgRepo.addMember({ orgId: org.id, userId: user.id, role: 'owner' });
    orgId = org.id;
    isNewUser = true;
    // OAuth signups previously got zero welcome/onboarding emails — auth.registered was only
    // ever published from the password register() path. Fire-and-forget, mirrors that path.
    eventBus.publish('auth.registered', {
      userId: String(user.id), email: user.email, fullName: profile.fullName || null,
      orgId: org.id, orgName: org.name, ipAddress, brand,
    }).catch(() => {});
  }

  if (user.status && user.status !== 'active') throw new AppError('ACCOUNT_DISABLED', 'Account is suspended or inactive', 403);

  // derive org for existing users; provision one if somehow absent
  if (!orgId) {
    const membership = await orgRepo.getPrimaryMembership(user.id);
    if (membership && membership.organization && membership.organization.status === 'suspended') {
      throw new AppError('ORG_SUSPENDED', 'Your organization is suspended. Contact the platform administrator.', 403);
    }
    orgId = membership ? membership.org_id : null;
    if (!orgId) {
      const org = await orgRepo.create({ name: `${(profile.fullName || normEmail).split('@')[0]}'s Workspace`, ownerId: user.id, type: 'buyer' });
      await orgRepo.addMember({ orgId: org.id, userId: user.id, role: 'owner' });
      orgId = org.id;
    }
  }

  // MFA gate — the OAuth fast-path must NOT bypass MFA (mirrors login/issueOnBehalf).
  const fresh = await userRepo.findById(user.id);
  if (fresh && (fresh.mfa_enabled || (fresh.mfa_required && !fresh.mfa_enabled))) {
    throw new AppError('MFA_REQUIRED', 'This account uses multi-factor authentication. Please sign in with your email and password.', 409);
  }

  const session = await sessionRepo.create({ userId: user.id, orgId, ipAddress, userAgent });
  const tokens = await issueTokenPair(fresh || user, orgId, session.id, uuidv4());
  await userRepo.setLastLogin(user.id).catch(() => {});
  await auditRepo
    .append({ userId: user.id, orgId, action: isNewUser ? 'user.oauth_register' : 'user.oauth_login', ipAddress, metadata: { provider: profile.provider } })
    .catch(() => {});

  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAt: tokens.expiresAt,
    user: presentUser(fresh || user, { orgId, orgType: tokens.orgType, role: tokens.role }),
    isNewUser,
  };
}

module.exports = {
  isSupportedProvider: providers.isSupportedProvider,
  createPkce: providers.createPkce,
  encodeTx: providers.encodeTx,
  decodeTx: providers.decodeTx,
  isConfigured,
  redirectUri,
  gatewayApp, knownApp,
  authorizeUrl,
  exchangeAndFetchProfile,
  loginWithProfile,
};
