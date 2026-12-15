'use strict';
// What the browser extension may do with a device token. Deliberately small: its own saved keywords, a summary of its plan, and suggestions from those.
const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const ext = require('../controller/mediaResearchExtensionController');
const account = require('../controller/mediaResearchAccountController');
const planCtl = require('../controller/mediaResearchPlanController');

const router = Router();
router.use(
    rateLimit({ windowMs: 60_000, max: 90, standardHeaders: true, legacyHeaders: false, message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests, try again in a minute' } } }),
    ext.extAuth,
    planCtl.suspendedCheck,
);
const aiHelp = require('../controller/mediaResearchAiController');
router.get('/me', ext.me);
router.get('/channel', ext.channel);
router.get('/ai/usage', aiHelp.usage);
router.post('/ai/ideas', aiHelp.needCredits, aiHelp.ideas);
router.post('/ai/title-check', aiHelp.needCredits, aiHelp.titleCheck);
router.get('/saved', account.list);
router.post('/saved', account.save);
router.get('/suggestions', ext.suggestions);
router.post('/disconnect', ext.disconnect);
module.exports = router;
