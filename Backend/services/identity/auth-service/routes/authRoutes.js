const express = require('express');
const ctrl    = require('../controller/authController');
const oauthCtrl = require('../controller/oauthController');
const { authMiddleware }       = require('../middleware/authMiddleware');
const { registerLimiter, forgotPwLimiter, mfaChallengeLimiter, verifyEmailLimiter, verifyTokenLimiter, otpRequestLimiter, otpVerifyLimiter, emailOtpRequestLimiter, emailOtpVerifyLimiter } = require('../middleware/rateLimiter');
const internalAuth = require('../middleware/internalAuth');

// ---------------------------------------------------------------------------
// IP-based brute-force protection using express-rate-limit (in-memory store,
// Redis-independent so it never fails open when Redis is down).
// These run IN ADDITION to the existing Redis-backed per-credential limiters.
// ---------------------------------------------------------------------------
const rateLimit = require('express-rate-limit');

// POST /auth/login — 10 FAILED attempts per 15 minutes per IP.
// Successes are skipped: brute force is made of failures, so counting successful logins
// only punishes legitimate users (several devices, tabs, or a re-login after logout) with
// a 15-minute lockout whose message reads like a credentials problem. This matches the
// Redis brute-force layer, which already clears its counters on a successful login.
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many login attempts. Please try again in 15 minutes.' } },
    skipFailedRequests: false,
    skipSuccessfulRequests: true,
});

// POST /auth/token (client_credentials) — 30 attempts per 15 minutes per IP. Higher than
// /login since legitimate scheduled callers may retry on transient failures, but still bounded
// to slow down client_secret guessing.
const tokenLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many token requests. Please try again in 15 minutes.' } },
    skipFailedRequests: false,
});

// POST /auth/accept-invite — 20 attempts per hour per IP
const acceptInviteLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many invite acceptance attempts. Please try again in an hour.' } },
    skipFailedRequests: false,
});

// POST /auth/resend-verification — 5 per hour per IP, so it cannot be used to flood someone's inbox.
const resendVerificationLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again in an hour.' } },
    skipFailedRequests: false,
});

const router = express.Router();

// Social login (Google / Facebook) — public; the browser is redirected to the provider
// and back. See controller/oauthController.js + service/oauthLogin.js.
router.get('/oauth-providers',           oauthCtrl.providers);
router.get('/oauth/:provider/start',    oauthCtrl.start);
router.get('/oauth/:provider/callback', oauthCtrl.callback);
// Sign in with Apple returns by POST (response_mode=form_post). No CSRF header is possible there: the state nonce + tx cookie protect it.
router.post('/oauth/:provider/callback', oauthCtrl.callback);

router.post('/register',       registerLimiter,     ctrl.register);
router.post('/login',          loginLimiter,        ctrl.login);

// OAuth-style client_credentials grant for unattended machine callers (scheduled jobs). Public —
// trust comes from the client_secret, not a session. See service/clientCredentialsService.js.
router.post('/token',          tokenLimiter,        ctrl.token);

// Passwordless email-OTP login (public). request → emails a code; verify → mints a session.
// Reachable from every frontend via its /auth-bff/* rewrite to auth-service /v1/auth/*.
router.post('/email/otp/request', emailOtpRequestLimiter, ctrl.requestEmailOtp);
router.post('/email/otp/verify',  emailOtpVerifyLimiter,  ctrl.verifyEmailOtp);
router.post('/refresh',                             ctrl.refresh);
router.post('/logout',         authMiddleware,       ctrl.logout);
router.post('/forgot-password', forgotPwLimiter,    ctrl.forgotPassword);
router.post('/reset-password',                      ctrl.resetPassword);
router.get('/verify-email',    verifyEmailLimiter,  ctrl.verifyEmail);
router.post('/verify-email',   verifyEmailLimiter,  ctrl.verifyEmail);
// Sends a new verification link. The answer never says whether the address has an account.
router.post('/resend-verification', resendVerificationLimiter, ctrl.resendVerification);
router.post('/verify-token',   verifyTokenLimiter,  ctrl.verifyToken);

// Internal S2S (dual-issue window): an island service mints a canonical token for a user it has
// already authenticated locally. Rate-limited + HMAC-guarded (INTERNAL_SERVICE_SECRET).
router.post('/issue-on-behalf', verifyTokenLimiter, internalAuth, ctrl.issueOnBehalf);
router.get('/validate-invite',                      ctrl.validateInvite);
router.post('/accept-invite',   acceptInviteLimiter, ctrl.acceptInvite);

router.get('/me', authMiddleware, ctrl.getMe);
router.patch('/me', authMiddleware, ctrl.updateMe);

// Phone verification (OTP) — authenticated. authMiddleware runs FIRST so the limiter can key on
// the user id. Reachable from the frontend via the gateway's /auth/svc/* passthrough.
router.post('/phone/otp/request', authMiddleware, otpRequestLimiter, ctrl.requestPhoneOtp);
router.post('/phone/otp/verify',  authMiddleware, otpVerifyLimiter,  ctrl.verifyPhoneOtp);

router.get('/sessions',              authMiddleware, ctrl.listSessions);
router.delete('/sessions',           authMiddleware, ctrl.revokeAllSessions);
router.delete('/sessions/:sessionId', authMiddleware, ctrl.revokeSession);

router.get('/audit-logs', authMiddleware, ctrl.getAuditLogs);

router.post('/mfa/challenge', mfaChallengeLimiter, ctrl.mfaChallenge);
// Force-MFA enrolment (public — keyed by the enrolment challenge token, like /mfa/challenge).
router.post('/mfa/enroll/start', mfaChallengeLimiter, ctrl.enrollMfaStart);
router.post('/mfa/enroll',       mfaChallengeLimiter, ctrl.enrollMfa);
router.post('/mfa/enable', authMiddleware, ctrl.enableMfa);
router.post('/mfa/verify', authMiddleware, ctrl.verifyMfa);
router.delete('/mfa/disable', authMiddleware, ctrl.disableMfa);

module.exports = router;
