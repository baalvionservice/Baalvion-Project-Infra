const router = require('express').Router();

// Baalvion Media
router.use('/enquiries', require('./enquiryRoutes'));
router.use('/staff', require('./staffRoutes'));
router.use('/media-creators', require('./mediaCreatorRoutes'));
// Counts request outcomes on the research routes for the staff health page (service/researchMetrics.js).
router.use(['/media/me/research', '/media/ext/research', '/media/public/research'], require('../service/researchMetrics').middleware);
// Signed-in users of the research website: their own saved keywords. Authentication is applied inside.
router.use('/media/me/research', require('./mediaResearchAccountRoutes'));
router.use('/media/ext/research', require('./mediaExtensionRoutes'));
// Anonymous visitors of the public research website. Mounted first so no sign-in wall in the routers below applies.
router.use('/media/public/research', require('./mediaPublicResearchRoutes'));
router.use('/media', require('./mediaBrandRoutes'));
router.use('/media', require('./mediaOpsRoutes'));

// With MEDIA_ONLY=true nothing below is reachable. The earlier brand-connector API has not had a
// security review, so production keeps it switched off.
router.use((req, res, next) => (process.env.MEDIA_ONLY === 'true' ? next('router') : next()));
const ctrl = require('../controller/brandConnectorController');
const { authMiddleware } = require('../middleware/authMiddleware');

// ── Existing routes ────────────────────────────────────────────────────────────
router.use('/brands', require('./brandRoutes'));
router.use('/influencers', require('./influencerRoutes'));
router.use('/campaigns', require('./campaignRoutes'));
router.use('/partnerships', require('./partnershipRoutes'));

// Deliverables standalone update (e.g. submit/approve)
router.patch('/deliverables/:id', authMiddleware, ctrl.updateDeliverable);

// Analytics (auth) — existing
router.get('/analytics/campaigns', authMiddleware, ctrl.getCampaignAnalytics);

// ── New routes ─────────────────────────────────────────────────────────────────

// CRM / Leads
router.use('/leads', require('./crmRoutes'));

// AI Scoring (separate mount at /scoring)
router.use('/scoring', require('./scoringRoutes'));

// Deals
router.use('/deals', require('./dealsRoutes'));

// Proposals
router.use('/proposals', require('./proposalsRoutes'));

// Payments / Escrow
router.use('/payments', require('./paymentRoutes'));

// Outreach
router.use('/outreach', require('./outreachRoutes'));

// Matching
router.use('/matching', require('./matchingRoutes'));

// Creators (shortlisting)
router.use('/creators', require('./creatorsRoutes'));

// Acquisition
router.use('/acquisition', require('./acquisitionRoutes'));

// Billing
router.use('/billing', require('./billingRoutes'));

// Team
router.use('/team', require('./teamRoutes'));

// Notifications
router.use('/notifications', require('./notificationRoutes'));

// Analytics (new — overview, campaign/:id, creators/:campaignId)
// Note: mounted before existing /analytics/campaigns to let both coexist
router.use('/analytics', require('./analyticsRoutes'));

// Onboarding
router.use('/onboarding', require('./onboardingRoutes'));

// Automation
router.use('/automation', require('./automationRoutes'));

// Admin
router.use('/admin', require('./adminRoutes'));

// Disputes
router.use('/disputes', require('./disputeRoutes'));


module.exports = router;
