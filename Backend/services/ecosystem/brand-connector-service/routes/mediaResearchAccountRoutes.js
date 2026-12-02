'use strict';
const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const ctrl = require('../controller/mediaResearchAccountController');
const track = require('../controller/mediaResearchTrackController');
const channels = require('../controller/mediaResearchChannelsController');
const aiHelp = require('../controller/mediaResearchAiController');
const planCtl = require('../controller/mediaResearchPlanController');
const { authMiddleware } = require('../middleware/authMiddleware');

const router = Router();
const limit = rateLimit({
    windowMs: 60_000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests, try again in a minute' } },
});

// Every route needs a signed-in user, and works only on that user's own rows.
router.use(limit, authMiddleware, planCtl.suspendedCheck);
router.get('/plan', planCtl.plan);
router.post('/billing/checkout', planCtl.checkout);
router.post('/billing/cancel', planCtl.cancel);
router.get('/saved', ctrl.list);
router.post('/saved', ctrl.save);
router.get('/saved/:id', ctrl.history);
router.post('/saved/:id/check', ctrl.check);
router.post('/saved/:id/remove', ctrl.remove);
router.post('/erase', ctrl.erase);
router.get('/export', require('../controller/mediaResearchPrivacyController').exportMine);
router.get('/tracked', track.list);
router.post('/tracked', track.add);
router.get('/tracked/:id', track.detail);
router.post('/tracked/:id/remove', track.remove);
router.get('/channels', channels.list);
router.post('/channels/connect', channels.start);
router.get('/channels/:id', channels.detail);
router.post('/channels/:id/sync', channels.sync);
router.post('/channels/:id/disconnect', channels.disconnect);
router.get('/ai/usage', aiHelp.usage);
router.post('/ai/titles', aiHelp.titles);
router.post('/ai/coach', aiHelp.coach);
router.get('/channels/:id/audit', aiHelp.audit);

module.exports = router;
