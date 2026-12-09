'use strict';
const router = require('express').Router();
const { authMiddleware } = require('../middleware/authMiddleware');

// Public, token-authenticated invitation acceptance (must precede authMiddleware).
// Unmatched /staff paths fall through to the authenticated staff router below.
router.use('/staff', require('./staffPublicRoutes'));

// Public tracking: the landing page posts here with no token; reading the list is staff-only (see trackRoutes).
router.use('/track', require('./trackRoutes'));

// Support desk: inbound customer email (server-to-server, shared-secret auth, no user token).
router.use('/support/inbound', require('./supportInboundRoutes'));

// Email delivery events from Amazon SES/SNS (no user token; the SNS signature is verified).
router.use('/email/webhooks/ses', require('./emailRoutes').webhook);

router.use(authMiddleware);
// Phase 2 modules. The specific /admin/* prefixes MUST be registered BEFORE the generic
// /admin mount, otherwise Express routes /admin/feature-flags|analytics into adminRoutes
// (which lacks them) and 404s.
router.use('/admin/feature-flags', require('./featureFlagsRoutes'));
router.use('/admin/analytics', require('./analyticsRoutes'));
router.use('/admin/platforms', require('./platformRoutes'));
router.use('/admin/status', require('./statusRoutes'));
router.use('/admin/email', require('./emailRoutes'));
router.use('/admin', require('./adminRoutes'));
router.use('/support', require('./supportRoutes'));
router.use('/ai', require('./aiRoutes'));
router.use('/developer', require('./developerRoutes'));
router.use('/identity', require('./identityRoutes'));
router.use('/staff', require('./staffRoutes'));

module.exports = router;
