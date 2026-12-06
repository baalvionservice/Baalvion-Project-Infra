'use strict';
// Auth gateway endpoints. The access token is NEVER returned in a body — only HttpOnly cookies.
// Login/refresh proxy to auth-service (RS256); the gateway manages cookies + CSRF + session binding.
const { Router, urlencoded } = require('express');
const config = require('../config/appConfig');
const verifier = require('../lib/verifier');
const { createSession, getSession, revoke, updateSession } = require('../lib/redisSession');
const { genToken, sha256 } = require('../lib/crypto');
const { detectGeo } = require('../lib/geoDetect');
const { requireSession, requireCsrf } = require('../middleware/session');

const router = Router();

const clientIp = (req) => ((req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || (req.socket && req.socket.remoteAddress) || '';
const cookieOpts = (maxAgeSec, httpOnly = true) => ({ httpOnly, secure: config.cookie.secure, sameSite: config.cookie.sameSite, domain: config.cookie.domain, path: '/', maxAge: maxAgeSec * 1000 });
const decode = (t) => { try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()); } catch { return {}; } };

// Extract a named cookie's value from an array of raw Set-Cookie header strings.
function pickSetCookie(setCookies, name) {
  for (const c of setCookies) {
    const kv = c.split(';')[0];
    const i = kv.indexOf('=');
    if (i > 0 && kv.slice(0, i).trim() === name) return kv.slice(i + 1).trim();
  }
  return null;
}

// Call auth-service. Forwards the visitor's cookies + User-Agent + client IP so auth-service can
// (a) geo/device-enrich the session and (b) read the refresh cookie on /refresh. Captures the
// refresh token auth-service returns as an HttpOnly Set-Cookie (it is NOT in the body) so the
// gateway can re-issue it to the browser. `req` is the inbound Express request (optional).
async function authService(path, body, req) {
  const headers = { 'Content-Type': 'application/json' };
  if (req) {
    if (req.headers && req.headers.cookie) headers.cookie = req.headers.cookie;
    const ua = req.headers && req.headers['user-agent'];
    if (ua) headers['user-agent'] = ua;
    const ip = clientIp(req);
    if (ip) headers['x-forwarded-for'] = ip;
    // Which SITE the person is on. auth-service resolves a brand slug from this to theme
    // lifecycle email and to build verification / reset links; without it, every account
    // registered through this gateway was branded as the flagship whatever product it came
    // from, and its emails linked to the wrong application. Forwarded verbatim — the only
    // use downstream is a lookup in a fixed registry with a safe default.
    const origin = req.headers && (req.headers.origin || req.headers.referer);
    if (origin) headers.origin = origin;
  }
  const res = await fetch(`${config.authServiceUrl}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body || {}),
  });
  let json = null; try { json = await res.json(); } catch (e) { console.debug('[auth-gateway] authService: no/invalid JSON body from', path, '-', e.message); }
  const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  const refreshFromCookie = pickSetCookie(setCookies, config.cookie.refreshName);
  return { status: res.status, json, refreshFromCookie };
}

// Create the Redis session (csrf + fingerprint + geo binding) and set all cookies. Returns the csrf token.
async function establish(req, res, accessToken, refreshToken) {
  const c = decode(accessToken);
  const csrfToken = genToken();
  const geo = detectGeo(req); // Phase 7 — record login-time country in session
  await createSession({
    sid: c.sid, userId: c.sub, orgId: c.org_id, orgType: c.org_type ?? null, roles: c.roles, exp: c.exp,
    csrfToken, uaHash: sha256(req.headers['user-agent']), ipHash: sha256(clientIp(req)),
    geo: { country: geo.country, source: geo.source },
  });
  res.cookie(config.cookie.accessName, accessToken, cookieOpts(config.cookie.accessMaxAge));
  if (refreshToken) {
    // The cookie lives as long as the token it carries (members 7 days, staff a year), never shorter than the default.
    const exp = decode(refreshToken).exp;
    const own = exp ? Math.floor(exp - Date.now() / 1000) : 0;
    const maxAge = Math.min(Math.max(own, config.cookie.refreshMaxAge), 400 * 24 * 3600);
    res.cookie(config.cookie.refreshName, refreshToken, cookieOpts(maxAge));
  }
  res.cookie(config.cookie.csrfName, csrfToken, cookieOpts(config.cookie.accessMaxAge, false)); // NON-HttpOnly → JS sends x-csrf-token
  return { c, csrfToken };
}

function clearCookies(res) {
  for (const n of [config.cookie.accessName, config.cookie.refreshName, config.cookie.csrfName]) {
    res.clearCookie(n, { path: '/', domain: config.cookie.domain });
  }
}

// POST /auth/login → auth-service RS256 → cookies + SAFE profile + csrf (NO access token in body).
// Three possible auth-service outcomes (all returned as success): a full token pair (establish the
// session), `mfa_required` (already-enrolled second factor), or `mfa_enrollment_required` (force-MFA
// — the user must enrol before a session exists). The latter two return 200 with the challenge token
// and NO cookies (there is no session yet); the client drives the MFA step from there.
router.post('/login', async (req, res) => {
  const { status, json, refreshFromCookie } = await authService('/login', { email: req.body && req.body.email, password: req.body && req.body.password }, req);
  // Genuine auth failure: non-2xx, or a 2xx with no usable data payload.
  if ((status !== 200 && status !== 201) || !json || !json.success || !json.data) {
    return res.status(status || 401).json({ error: (json && json.error) || { code: 'LOGIN_FAILED', message: 'Invalid credentials' } });
  }
  const data = json.data;
  // MFA continuation paths — no session/cookies yet, just relay the challenge token.
  if (data.mfa_required) {
    return res.status(200).json({ mfaRequired: true, challengeToken: data.challengeToken });
  }
  if (data.mfa_enrollment_required) {
    return res.status(200).json({ mfaEnrollmentRequired: true, challengeToken: data.challengeToken });
  }
  if (!data.accessToken) {
    return res.status(401).json({ error: (json && json.error) || { code: 'LOGIN_FAILED', message: 'Invalid credentials' } });
  }
  const { accessToken, refreshToken, user } = data;
  const { c, csrfToken } = await establish(req, res, accessToken, refreshFromCookie);
  // accessToken is ALSO returned in the body (not cookie-only) for consumer apps whose client
  // (e.g. proxy.baalvionstack.com) calls OTHER, cross-origin services directly with a bearer
  // header — those calls can't rely on this gateway's same-origin cookie. Deliberate trade-off:
  // only the short-lived access token is exposed to JS; the refresh token stays cookie-only.
  return res.json({ accessToken, user: { id: user && user.id, email: user && user.email, fullName: user && user.fullName, roles: c.roles || [], orgId: c.org_id ?? null, orgType: c.org_type ?? null, businesses: c.businesses || {} }, csrfToken });
});

// POST /auth/sso/exchange — bootstrap a gateway session from the shared auth.baalvion.com sign-in
// surface's hand-off. That page mints its OWN raw access token via auth-service directly (not
// through this gateway) and hands it to the browser via a redirect fragment; the target site then
// posts it here, same-origin, so THIS site gets a real gateway session instead of just holding an
// unverified, unpersisted token in memory. Verified cryptographically (same RS256 keys/issuer/
// audience every service already trusts) — not just decoded.
//
// No refresh token is available here (auth.baalvion.com never exposes its own refresh cookie
// cross-origin, by design), so only the access cookie is set — the session survives page reloads
// for the access token's lifetime (accessMaxAge) but cannot silently refresh past that. That is a
// deliberate trade-off, not an oversight: getting a real refresh token would mean putting it in a
// URL, which is worse.
router.post('/sso/exchange', async (req, res) => {
  const token = req.body && req.body.accessToken;
  if (!token || typeof token !== 'string') {
    return res.status(400).json({ error: { code: 'SSO_TOKEN_MISSING', message: 'No sign-in token was provided.' } });
  }
  let c;
  try {
    c = await verifier.verify(token);
  } catch (err) {
    return res.status(401).json({ error: { code: 'SSO_TOKEN_INVALID', message: 'Your sign-in link has expired. Please sign in again.' } });
  }
  const csrfToken = genToken();
  const geo = detectGeo(req);
  await createSession({
    sid: c.sid, userId: c.sub, orgId: c.org_id ?? null, orgType: c.org_type ?? null, roles: c.roles, exp: c.exp,
    csrfToken, uaHash: sha256(req.headers['user-agent']), ipHash: sha256(clientIp(req)),
    geo: { country: geo.country, source: geo.source },
  });
  res.cookie(config.cookie.accessName, token, cookieOpts(config.cookie.accessMaxAge));
  res.cookie(config.cookie.csrfName, csrfToken, cookieOpts(config.cookie.accessMaxAge, false));
  return res.json({
    accessToken: token,
    user: { id: c.sub, email: c.email, fullName: null, roles: c.roles || [], orgId: c.org_id ?? null, orgType: c.org_type ?? null, businesses: c.businesses || {} },
    csrfToken,
  });
});

// POST /auth/register → auth-service register (registers + auto-logs-in) → cookies + SAFE profile + csrf.
// Mirrors /login exactly; the access token is NEVER returned in the body.
router.post('/register', async (req, res) => {
  const { status, json, refreshFromCookie } = await authService('/register', {
    email:       req.body && req.body.email,
    password:    req.body && req.body.password,
    fullName:    req.body && req.body.fullName,
    orgName:     req.body && req.body.orgName,
    // Public self-service buyer/seller selection + optional phone (verified later via OTP).
    accountType: req.body && req.body.accountType,
    phone:       req.body && req.body.phone,
  }, req);
  if ((status !== 200 && status !== 201) || !json || !json.success || !json.data || !json.data.accessToken) {
    return res.status(status || 400).json({ error: (json && json.error) || { code: 'REGISTER_FAILED', message: 'Registration failed' } });
  }
  const { accessToken, refreshToken, user } = json.data;
  const { c, csrfToken } = await establish(req, res, accessToken, refreshFromCookie);
  return res.status(201).json({ accessToken, user: { id: user && user.id, email: user && user.email, fullName: user && user.fullName, roles: c.roles || [], orgId: c.org_id ?? null, orgType: c.org_type ?? null, businesses: c.businesses || {} }, csrfToken });
});

// Passwordless email-OTP login. request → auth-service emails a one-time code (no session).
// verify → auth-service validates the code + mints a token pair (find-or-create); the gateway
// then establishes the session cookies exactly like /login. NO access token in the body.
router.post('/email/otp/request', async (req, res) => {
  const { status, json } = await authService('/email/otp/request', req.body || {}, req);
  return res.status(status || 502).json(json ?? { error: { code: 'OTP_REQUEST_FAILED', message: 'Could not send a login code' } });
});
router.post('/email/otp/verify', async (req, res) => {
  const { status, json, refreshFromCookie } = await authService('/email/otp/verify', { email: req.body && req.body.email, code: req.body && req.body.code }, req);
  if ((status !== 200 && status !== 201) || !json || !json.success || !json.data || !json.data.accessToken) {
    return res.status(status || 401).json({ error: (json && json.error) || { code: 'OTP_LOGIN_FAILED', message: 'Invalid or expired login code' } });
  }
  const { accessToken, user } = json.data;
  const { c, csrfToken } = await establish(req, res, accessToken, refreshFromCookie);
  return res.json({ accessToken, user: { id: user && user.id, email: user && user.email, fullName: user && user.fullName, roles: c.roles || [], orgId: c.org_id ?? null, orgType: c.org_type ?? null, businesses: c.businesses || {} }, csrfToken });
});

// POST /auth/invite → invite a member to the caller's org. Requires a valid session; forwards the
// session's access token to auth-service's team API (POST /v1/orgs/:orgId/invite). Body: { email, role }.
router.post('/invite', requireSession(), async (req, res) => {
  const orgId = req._claims && req._claims.org_id;
  const accessToken = req.cookies && req.cookies[config.cookie.accessName];
  if (!orgId || !accessToken) {
    return res.status(401).json({ error: { code: 'NO_ORG_CONTEXT', message: 'No org context in session' } });
  }
  const { email, role } = req.body || {};
  try {
    const r = await fetch(`${config.authServiceUrl}/orgs/${encodeURIComponent(orgId)}/invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ email, role }),
    });
    let json = null; try { json = await r.json(); } catch (e) { console.debug('[auth-gateway] /invite: no/invalid JSON body from auth-service -', e.message); }
    return res.status(r.status).json(json || { ok: r.ok });
  } catch (err) {
    console.error('[auth-gateway] /invite: auth-service request failed:', err.message);
    return res.status(502).json({ error: { code: 'INVITE_SERVICE_ERROR', message: 'Invite service unavailable' } });
  }
});

// ── Authenticated auth-service passthrough ─────────────────────────────────────
// /auth/svc/* → forwards to auth-service /v1/auth/* with the session's access token as Bearer.
// This is the single seam through which the frontend reaches the full self-service admin
// surface (platform org management, members, invitations, user lifecycle, MFA enrolment, audit)
// WITHOUT a bespoke gateway route per endpoint. Session is required + CSRF on unsafe methods.
// auth-service still enforces org membership + capability checks on its side.
// Express 5 (path-to-regexp v8) rejects a bare '*' with "Missing parameter name";
// the wildcard must be named. Nothing below reads the capture — the target path is
// rebuilt from req.url — so this is purely the v5 spelling of the same route.
router.all('/svc/*splat', requireSession(), requireCsrf, async (req, res) => {
  const accessToken = req.cookies && req.cookies[config.cookie.accessName];
  if (!accessToken) return res.status(401).json({ error: { code: 'NO_SESSION', message: 'No session' } });

  // req.url inside this router looks like '/svc/platform/organizations?search=x'.
  const rest = req.url.replace(/^\/svc/, '') || '/';
  const target = `${config.authServiceUrl}${rest}`;
  const method = req.method.toUpperCase();
  const hasBody = !['GET', 'HEAD'].includes(method);

  try {
    const r = await fetch(target, {
      method,
      headers: {
        'Content-Type': 'application/json',
        authorization: `Bearer ${accessToken}`,
      },
      ...(hasBody ? { body: JSON.stringify(req.body || {}) } : {}),
    });
    let json = null; try { json = await r.json(); } catch (e) { console.debug('[auth-gateway] /svc passthrough: no/invalid JSON body from auth-service -', e.message); }
    return res.status(r.status).json(json ?? { ok: r.ok });
  } catch (err) {
    console.error('[auth-gateway] /svc passthrough: auth-service request failed:', err.message);
    return res.status(502).json({ error: { code: 'AUTH_SVC_UNAVAILABLE', message: 'Auth service unavailable' } });
  }
});

// ── Public (unauthenticated) auth-service passthroughs ─────────────────────────
// Invitation discovery (no session — the invitee is not logged in yet).
router.get('/validate-invite', async (req, res) => {
  try {
    const q = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    const r = await fetch(`${config.authServiceUrl}/validate-invite${q}`, { method: 'GET' });
    let json = null; try { json = await r.json(); } catch (e) { console.debug('[auth-gateway] /validate-invite: no/invalid JSON body from auth-service -', e.message); }
    return res.status(r.status).json(json ?? { ok: r.ok });
  } catch (err) {
    console.error('[auth-gateway] /validate-invite: auth-service request failed:', err.message);
    return res.status(502).json({ error: { code: 'AUTH_SVC_UNAVAILABLE', message: 'Auth service unavailable' } });
  }
});

// Accept invite → auth-service creates/joins the user and returns a token pair; the gateway
// establishes the session cookies (auto-login) exactly like /login. NO token in the body.
router.post('/accept-invite', async (req, res) => {
  const { status, json, refreshFromCookie } = await authService('/accept-invite', req.body || {}, req);
  if ((status !== 200 && status !== 201) || !json || !json.success || !json.data) {
    return res.status(status || 400).json({ error: (json && json.error) || { code: 'ACCEPT_INVITE_FAILED', message: 'Could not accept invitation' } });
  }
  const data = json.data;
  // MFA continuation — the invite was accepted (membership joined) but the second factor is
  // still required before a session exists. Relay the challenge token exactly like /login; the
  // client completes via /auth/mfa-challenge or /auth/mfa-enroll. NO cookies are set yet.
  if (data.mfa_required) {
    return res.status(200).json({ mfaRequired: true, challengeToken: data.challengeToken });
  }
  if (data.mfa_enrollment_required) {
    return res.status(200).json({ mfaEnrollmentRequired: true, challengeToken: data.challengeToken });
  }
  if (!data.accessToken) {
    return res.status(400).json({ error: (json && json.error) || { code: 'ACCEPT_INVITE_FAILED', message: 'Could not accept invitation' } });
  }
  const { accessToken, refreshToken, user } = data;
  const { c, csrfToken } = await establish(req, res, accessToken, refreshFromCookie);
  return res.status(201).json({ accessToken, user: { id: user && user.id, email: user && user.email, fullName: user && user.fullName, roles: c.roles || [], orgId: c.org_id ?? null, orgType: c.org_type ?? null, businesses: c.businesses || {} }, csrfToken });
});

// Onboarding intake — public (the applicant has no session yet). Forwards the
// completed department-wizard submission to auth-service, which creates a
// `pending` organization for the platform review queue. Never grants access.
router.post('/onboarding-application', async (req, res) => {
  const { status, json } = await authService('/onboarding-application', req.body || {}, req);
  return res.status(status || 502).json(json ?? { error: { code: 'ONBOARDING_SERVICE_ERROR', message: 'Onboarding service unavailable' } });
});

// Contact-form intake — public (no session). Forwards to auth-service, which
// emails the inquiry to the relevant department inbox. No org/session created.
router.post('/contact-inquiry', async (req, res) => {
  const { status, json } = await authService('/contact-inquiry', req.body || {}, req);
  return res.status(status || 502).json(json ?? { error: { code: 'CONTACT_SERVICE_ERROR', message: 'Contact service unavailable' } });
});

// Forgot / reset password — public, silent passthrough (no session).
router.post('/forgot-password', async (req, res) => {
  const { status, json } = await authService('/forgot-password', req.body || {}, req);
  return res.status(status || 200).json(json ?? { ok: true });
});
router.post('/reset-password', async (req, res) => {
  const { status, json } = await authService('/reset-password', req.body || {}, req);
  return res.status(status || 200).json(json ?? { ok: true });
});

// Email verification — public, token-gated (the token IS the proof, no session needed).
// POST is the primary path (token in the body, kept out of URLs/logs); GET supports a raw
// email link landing on the gateway directly (?token=...).
router.post('/verify-email', async (req, res) => {
  const { status, json } = await authService('/verify-email', { token: req.body && req.body.token }, req);
  return res.status(status || 400).json(json ?? { error: { code: 'VERIFY_EMAIL_FAILED', message: 'Verification failed' } });
});
// Re-send the verification link. Public and unauthenticated on purpose: somebody who never
// received the first mail cannot necessarily sign in to ask for a second one. The answer is
// the same whether or not the address has an account, so it leaks nothing.
router.post('/resend-verification', async (req, res) => {
  const { status, json } = await authService('/resend-verification', { email: req.body && req.body.email }, req);
  return res.status(status || 400).json(json ?? { error: { code: 'RESEND_FAILED', message: 'Could not resend verification' } });
});

router.get('/verify-email', async (req, res) => {
  try {
    const q = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    const r = await fetch(`${config.authServiceUrl}/verify-email${q}`, { method: 'GET' });
    let json = null; try { json = await r.json(); } catch (e) { console.debug('[auth-gateway] GET /verify-email: no/invalid JSON body from auth-service -', e.message); }
    return res.status(r.status).json(json ?? { ok: r.ok });
  } catch (err) {
    console.error('[auth-gateway] GET /verify-email: auth-service request failed:', err.message);
    return res.status(502).json({ error: { code: 'AUTH_SVC_UNAVAILABLE', message: 'Auth service unavailable' } });
  }
});

// MFA login challenge (second step after /login returns mfa_required) → establish cookies.
router.post('/mfa-challenge', async (req, res) => {
  const { status, json, refreshFromCookie } = await authService('/mfa/challenge', req.body || {}, req);
  if (status !== 200 || !json || !json.success || !json.data || !json.data.accessToken) {
    return res.status(status || 401).json({ error: (json && json.error) || { code: 'MFA_FAILED', message: 'MFA verification failed' } });
  }
  const { accessToken, refreshToken, user } = json.data;
  const { c, csrfToken } = await establish(req, res, accessToken, refreshFromCookie);
  return res.json({ accessToken, user: { id: user && user.id, email: user && user.email, fullName: user && user.fullName, roles: c.roles || [], orgId: c.org_id ?? null, orgType: c.org_type ?? null, businesses: c.businesses || {} }, csrfToken });
});

// POST /auth/mfa-enroll/start (public) → fetch the provisioning material (QR + secret + recovery
// codes) for the force-MFA enrolment challenge. NO cookies — the challenge is not yet consumed.
router.post('/mfa-enroll/start', async (req, res) => {
  const { status, json } = await authService('/mfa/enroll/start', { challengeToken: req.body && req.body.challengeToken }, req);
  if (status !== 200 || !json || !json.success || !json.data) {
    return res.status(status || 400).json({ error: (json && json.error) || { code: 'MFA_ENROLL_FAILED', message: 'Could not start MFA enrolment' } });
  }
  const { qrCodeUrl, secret, recoveryCodes } = json.data;
  return res.json({ qrCodeUrl, secret, recoveryCodes });
});

// POST /auth/mfa-enroll (public) → confirm the code, activate MFA, consume the challenge and
// establish the session (auto-login) exactly like /mfa-challenge. NO token in the body.
router.post('/mfa-enroll', async (req, res) => {
  const { status, json, refreshFromCookie } = await authService('/mfa/enroll', { challengeToken: req.body && req.body.challengeToken, code: req.body && req.body.code }, req);
  if ((status !== 200 && status !== 201) || !json || !json.success || !json.data || !json.data.accessToken) {
    return res.status(status || 401).json({ error: (json && json.error) || { code: 'MFA_ENROLL_FAILED', message: 'MFA enrolment failed' } });
  }
  const { accessToken, refreshToken, user } = json.data;
  const { c, csrfToken } = await establish(req, res, accessToken, refreshFromCookie);
  return res.json({ accessToken, user: { id: user && user.id, email: user && user.email, fullName: user && user.fullName, roles: c.roles || [], orgId: c.org_id ?? null, orgType: c.org_type ?? null, businesses: c.businesses || {} }, csrfToken });
});

// GET /auth/me → verify cookie + session; canonical user (NO token).
router.get('/me', async (req, res) => {
  try {
    const token = req.cookies && req.cookies[config.cookie.accessName];
    if (!token) return res.status(401).json({ error: { code: 'NO_SESSION', message: 'No session' } });
    const c = await verifier.verify(token);
    const session = await getSession(c.sid);
    if (!session) return res.status(401).json({ error: { code: 'SESSION_REVOKED', message: 'Session revoked' } });
    // `businesses` projects the per-business grants (trade, jobs, ir, …) issued in the admin
    // console. Apps behind this gateway run in COOKIE mode and never see the raw token, so
    // without it here they cannot learn what they were granted and fall back to inferring
    // authority from an org role — which is what the central grants exist to replace.
    //
    // `emailVerified` is null rather than false when the claim is absent, because "we do not
    // know" and "we checked and they have not" are different answers, and a consumer that
    // conflates them refuses every account issued by a version that predates the claim.
    return res.json({ user: { userId: c.sub, email: c.email, orgId: c.org_id ?? null, orgType: c.org_type ?? null, roles: c.roles || [], permissions: c.permissions || [], businesses: c.businesses || {}, sessionId: c.sid, emailVerified: typeof c.email_verified === 'boolean' ? c.email_verified : null }, csrfToken: session.csrfToken });
  } catch (err) {
    return res.status(401).json({ error: { code: err.code || 'INVALID_SESSION', message: err.message } });
  }
});

// POST /auth/refresh → rotate access cookie + new session/csrf. NO token in body.
// ---- sign in with Google ------------------------------------------------------------------------
// The browser is passed to auth-service, which talks to the provider. On the way back its refresh
// token becomes an ordinary gateway session, exactly as after a password sign-in.
const OAUTH_PROVIDERS = new Set(['google', 'apple']);

async function oauthPass(req, path, form) {
  const headers = {};
  for (const name of ['cookie', 'user-agent', 'referer']) if (req.headers[name]) headers[name] = req.headers[name];
  const ip = clientIp(req);
  if (ip) headers['x-forwarded-for'] = ip;
  // Apple returns by POST, so its answer is passed on as a form body.
  if (form) return fetch(`${config.authServiceUrl}${path}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/x-www-form-urlencoded' }, body: form, redirect: 'manual' });
  return fetch(`${config.authServiceUrl}${path}`, { headers, redirect: 'manual' });
}

router.get('/oauth-providers', async (req, res) => {
  const upstream = await oauthPass(req, '/oauth-providers').catch(() => null);
  const json = upstream && upstream.ok ? await upstream.json().catch(() => null) : null;
  return res.json(json?.data || { google: false });
});

router.get('/oauth/:provider/start', async (req, res) => {
  if (!OAUTH_PROVIDERS.has(req.params.provider)) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  const query = new URLSearchParams({ app: String(req.query.app || ''), returnTo: String(req.query.returnTo || '/') });
  const upstream = await oauthPass(req, `/oauth/${req.params.provider}/start?${query}`).catch(() => null);
  const location = upstream?.headers.get('location');
  if (!location) return res.status(502).json({ error: { code: 'OAUTH_UNAVAILABLE', message: 'Sign-in with that provider is unavailable.' } });
  for (const c of upstream.headers.getSetCookie()) res.append('Set-Cookie', c);
  return res.redirect(302, location);
});

async function oauthCallback(req, res) {
  if (!OAUTH_PROVIDERS.has(req.params.provider)) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  const post = req.method === 'POST';
  const answer = new URLSearchParams(Object.entries((post ? req.body : req.query) || {}).filter(([, v]) => typeof v === 'string'));
  const upstream = await (post ? oauthPass(req, `/oauth/${req.params.provider}/callback`, answer) : oauthPass(req, `/oauth/${req.params.provider}/callback?${answer}`)).catch(() => null);
  let location = upstream?.headers.get('location');
  if (!location) return res.status(502).json({ error: { code: 'OAUTH_UNAVAILABLE', message: 'Sign-in with that provider is unavailable.' } });
  const cookies = upstream.headers.getSetCookie();
  // Clears the one-time state cookie. The refresh cookie is not passed on: establish() sets it.
  for (const c of cookies) if (!c.startsWith(`${config.cookie.refreshName}=`)) res.append('Set-Cookie', c);
  const refreshToken = pickSetCookie(cookies, config.cookie.refreshName);
  if (refreshToken) {
    const turned = await authService('/refresh', {}, { headers: { cookie: `${config.cookie.refreshName}=${refreshToken}`, 'user-agent': req.headers['user-agent'], 'x-forwarded-for': req.headers['x-forwarded-for'] }, socket: req.socket });
    const accessToken = turned.json?.success && turned.json.data?.accessToken;
    if (accessToken) await establish(req, res, accessToken, turned.refreshFromCookie || refreshToken);
    else location = location.replace('oauth=ok', 'oauth_error=login_failed');
  }
  // 303 after Apple's POST so the browser continues with a GET.
  return res.redirect(post ? 303 : 302, location);
}
router.get('/oauth/:provider/callback', oauthCallback);
router.post('/oauth/:provider/callback', urlencoded({ extended: false, limit: '32kb' }), oauthCallback);

router.post('/refresh', async (req, res) => {
  const refreshToken = req.cookies && req.cookies[config.cookie.refreshName];
  if (!refreshToken) return res.status(401).json({ error: { code: 'NO_REFRESH', message: 'No refresh cookie' } });
  const { status, json, refreshFromCookie } = await authService('/refresh', {}, req);
  if (status !== 200 || !json || !json.success || !json.data || !json.data.accessToken) {
    clearCookies(res);
    return res.status(401).json({ error: { code: 'REFRESH_FAILED', message: 'Refresh failed' } });
  }
  const { accessToken } = json.data;
  const { csrfToken } = await establish(req, res, accessToken, refreshFromCookie || refreshToken);
  return res.json({ ok: true, accessToken, csrfToken });
});

// POST /auth/logout → revoke (blacklist jti + delete session) + clear cookies.
// SECURITY: revocation uses claims from the VERIFIED token only. If verification fails the token is
// already expired/invalid/tampered — we skip revocation (nothing to revoke) but still clear cookies.
router.post('/logout', async (req, res) => {
  const token = req.cookies && req.cookies[config.cookie.accessName];
  // SECURITY (js/user-controlled-bypass): the raw cookie is attacker-controlled, so it must NOT
  // drive any security decision by itself. The only branch it gates here is whether to ATTEMPT
  // revocation; the trust decision is delegated entirely to verifier.verify(), and revocation acts
  // solely on the VERIFIED claims it returns. We additionally require a string token before calling
  // verify so a non-string cookie value can never short-circuit validation.
  if (typeof token === 'string' && token.length > 0) {
    try {
      const c = await verifier.verify(token);
      if (c && c.sid) await revoke(c.sid, c.jti, c.exp);
    } catch (e) {
      // Token invalid, expired, or tampered — skip revocation (no trusted claims to act on).
      console.debug('[auth-gateway] /logout: skipping revocation (token not verifiable):', e.message);
    }
  }
  clearCookies(res);
  try { await authService('/logout', {}, req); } catch (e) { console.debug('[auth-gateway] /logout: best-effort auth-service logout failed:', e.message); }
  return res.json({ ok: true });
});

// GET /.well-known/session → lightweight probe for the auth-sdk cookie mode.
router.get('/.well-known/session', async (req, res) => {
  const token = req.cookies && req.cookies[config.cookie.accessName];
  if (!token) return res.json({ authenticated: false });
  try {
    const c = await verifier.verify(token);
    const session = await getSession(c.sid);
    return res.json({ authenticated: !!session, mode: 'cookie', userId: session ? c.sub : null });
  } catch { return res.json({ authenticated: false }); }
});

// POST /auth/step-up — re-verify credentials and elevate the current session.
// The elevated state (stepUpLevel='elevated') expires in 300 seconds.
// Body: { email, password }
// Does NOT issue new cookies or tokens — only updates the Redis session record.
router.post('/step-up', requireSession(), async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: { code: 'STEP_UP_MISSING_CREDS', message: 'email and password required for step-up' } });
  }
  let loginResult;
  try {
    loginResult = await authService('/login', { email, password }, req);
  } catch {
    return res.status(502).json({ error: { code: 'STEP_UP_SERVICE_ERROR', message: 'Auth service unavailable' } });
  }
  const { status, json } = loginResult;
  if (status !== 200 || !json || !json.success || !json.data || !json.data.user) {
    return res.status(401).json({ error: { code: 'STEP_UP_FAILED', message: 'Step-up credential verification failed' } });
  }
  if (String(json.data.user.id) !== String(req._session.userId)) {
    return res.status(403).json({ error: { code: 'STEP_UP_USER_MISMATCH', message: 'Credential does not match the current session user' } });
  }
  const now = Math.floor(Date.now() / 1000);
  const stepUpExpiresAt = now + 300;
  await updateSession(req._claims.sid, { stepUpAt: now, stepUpLevel: 'elevated', stepUpExpiresAt });
  return res.json({ ok: true, stepUpLevel: 'elevated', stepUpExpiresAt });
});

// GET /auth/step-up/status — check whether the current session has an active step-up elevation.
router.get('/step-up/status', requireSession(), (req, res) => {
  const s = req._session;
  const now = Math.floor(Date.now() / 1000);
  const elevated = s.stepUpLevel === 'elevated' && s.stepUpExpiresAt && s.stepUpExpiresAt > now;
  return res.json({
    elevated,
    stepUpLevel:     elevated ? 'elevated' : 'standard',
    stepUpExpiresAt: elevated ? s.stepUpExpiresAt : null,
    stepUpTtlRemaining: elevated ? s.stepUpExpiresAt - now : 0,
  });
});

module.exports = router;
