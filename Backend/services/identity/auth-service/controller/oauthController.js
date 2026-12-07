'use strict';

/**
 * Consumer social login endpoints (public — the auth entry point):
 *   GET /v1/auth/oauth/:provider/start     → set tx cookie, redirect to provider
 *   GET|POST /v1/auth/oauth/:provider/callback  → (Apple posts) verify state, exchange code, find-or-create, log in
 *
 * On success: set the refresh cookie (same as password login) and redirect the browser
 * back into the site (the SPA restores the session via the cookie on load). On failure:
 * redirect to the site with ?oauth_error=<code>. Amarisé reaches this directly via its
 * /auth-bff/* rewrite to auth-service /v1/auth/*.
 */

const crypto = require('crypto');
const oauth = require('../service/oauthLogin');
const config = require('../config/appConfig');
const logger = require('../utils/logger');
const { brandFromRequest } = require('../utils/brandFromOrigin');

const APP_URL = String(config.oauth.appUrl || '').replace(/\/$/, '');
const TX_COOKIE = 'oauth_tx';
const REFRESH_COOKIE = config.refreshCookieName;

// Only allow same-origin relative return paths (no open redirect).
const safePath = (p) => (typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') ? p : '/');

// The same cookie scope as password sign-in, where the site can hold it. A host-only copy beside an older
// shared cookie of the same name is not the one read at refresh, so the person lands back on the login page.
function setRefresh(res, token, base) {
  const options = { httpOnly: true, secure: config.env === 'production', sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 };
  const domain = String(config.refreshCookieDomain || '').replace(/^./, '');
  const host = URL.canParse(base) ? new URL(base).hostname : '';
  const shared = Boolean(domain) && (host === domain || host.endsWith(`.${domain}`));
  res.cookie(REFRESH_COOKIE, token, shared ? { ...options, domain: config.refreshCookieDomain } : options);
  // Drop a host-only copy left by an earlier social sign-in. It goes second: the gateway reads the first one.
  if (shared) res.clearCookie(REFRESH_COOKIE, { path: '/' });
}

const CLIENT_ERROR_CODES = new Set([
  'unsupported_provider', 'provider_not_configured', 'provider_denied', 'invalid_state',
  'state_mismatch', 'missing_code', 'start_failed', 'oauth_email_unverified',
  'oauth_no_email', 'oauth_no_id', 'account_disabled', 'org_suspended', 'mfa_required',
]);

// Apple's return is a cross-site POST, which a SameSite=Lax cookie would not travel with. Only Apple needs
// SameSite=None, and "none" is only allowed with secure, so it applies in production only.
const sameSiteFor = (provider) => (provider === 'apple' && config.env === 'production' ? 'none' : 'lax');

function fail(res, returnTo, code, base = APP_URL) {
  const safe = CLIENT_ERROR_CODES.has(code) ? code : 'login_failed';
  const path = safePath(returnTo);
  const sep = path.includes('?') ? '&' : '?';
  res.redirect(`${base}${path}${sep}oauth_error=${encodeURIComponent(safe)}`);
}

// Success → back to the (public) return page with an `oauth=ok` marker. The refresh
// cookie is set; the page forwards to the member area, which restores the session once
// (avoids a double /refresh that would trip refresh-token rotation/reuse detection).
function succeed(res, returnTo, base = APP_URL) {
  const path = safePath(returnTo);
  const sep = path.includes('?') ? '&' : '?';
  res.redirect(`${base}${path}${sep}oauth=ok`);
}

module.exports = {
  // Which sign-in buttons a site should show.
  providers: async (req, res) => {
    const app = oauth.knownApp(req.query && req.query.app);
    const has = (p) => oauth.isConfigured(p, app).catch(() => false);
    res.json({ success: true, data: { google: await has('google'), facebook: await has('facebook'), apple: await has('apple') } });
  },

  start: async (req, res) => {
    const returnTo = safePath(req.query.returnTo);
    // Only a listed site is ever returned to; anything else falls back to the default one.
    const app = oauth.knownApp(req.query.app);
    const base = app || APP_URL;
    try {
      const provider = String(req.params.provider || '').toLowerCase();
      if (!oauth.isSupportedProvider(provider)) return fail(res, returnTo, 'unsupported_provider', base);
      if (!(await oauth.isConfigured(provider, app))) return fail(res, returnTo, 'provider_not_configured', base);

      const nonce = crypto.randomBytes(24).toString('hex');
      const pkce = oauth.createPkce();
      // brand captured HERE (start), not at callback: the browser's own navigation to /start
      // reliably carries an Origin/Referer, but the callback is a top-level redirect FROM the
      // provider (accounts.google.com, etc.) so Origin/Referer there reflects the provider, not
      // the original site. Round-tripped through the tx cookie, same as returnTo.
      const brand = brandFromRequest(req);
      // Options inlined (not via a helper) so the httpOnly/secure flags are statically visible.
      res.cookie(TX_COOKIE, oauth.encodeTx({ nonce, provider, verifier: pkce.verifier, returnTo, brand, app }), {
        httpOnly: true,
        secure: config.env === 'production',
        sameSite: sameSiteFor(provider),
        maxAge: config.oauth.stateTtlMs,
        path: '/',
      });
      return res.redirect(await oauth.authorizeUrl(provider, { state: nonce, codeChallenge: pkce.challenge, app }));
    } catch (e) {
      logger.error('[oauth] start: ' + (e && e.message));
      return fail(res, returnTo, 'start_failed', base);
    }
  },

  callback: async (req, res) => {
    let returnTo = '/';
    let base = APP_URL;
    try {
      const provider = String(req.params.provider || '').toLowerCase();
      if (!oauth.isSupportedProvider(provider)) return fail(res, returnTo, 'unsupported_provider');

      // Google/Facebook come back as a GET with the answer in the address; Apple comes back as a POST with it in the body.
      const answer = req.method === 'POST' ? (req.body && typeof req.body === 'object' ? req.body : {}) : req.query;
      const tx = oauth.decodeTx(req.cookies && req.cookies[TX_COOKIE]);
      res.clearCookie(TX_COOKIE, { httpOnly: true, secure: config.env === 'production', sameSite: sameSiteFor(provider), path: '/' });
      if (tx && tx.returnTo) returnTo = safePath(tx.returnTo);
      // Checked again: the cookie came back from the browser.
      const app = oauth.knownApp(tx && tx.app);
      base = app || APP_URL;

      if (answer.error) return fail(res, returnTo, 'provider_denied', base);
      if (!tx || tx.provider !== provider) return fail(res, returnTo, 'invalid_state', base);
      if (!answer.state || answer.state !== tx.nonce) return fail(res, returnTo, 'state_mismatch', base);
      if (!answer.code) return fail(res, returnTo, 'missing_code', base);

      const ctx = { ipAddress: req.ip, userAgent: req.headers['user-agent'], brand: tx.brand };
      const profile = await oauth.exchangeAndFetchProfile(provider, { code: String(answer.code), codeVerifier: tx.verifier, app, nonce: tx.nonce, user: answer.user });
      const result = await oauth.loginWithProfile(profile, ctx);
      setRefresh(res, result.refreshToken, base);
      return succeed(res, returnTo, base);
    } catch (e) {
      logger.error('[oauth] callback: ' + (e && e.message));
      const code = e && e.code ? String(e.code).toLowerCase() : 'login_failed';
      return fail(res, returnTo, code, base);
    }
  },
};
