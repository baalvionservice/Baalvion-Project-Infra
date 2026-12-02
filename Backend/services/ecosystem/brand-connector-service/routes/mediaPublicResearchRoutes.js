'use strict';
const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const ctrl = require('../controller/mediaPublicResearchController');
const track = require('../controller/mediaResearchTrackController');
const channels = require('../controller/mediaResearchChannelsController');
const planCtl = require('../controller/mediaResearchPlanController');

const router = Router();
const limited = (max, message) => rateLimit({
    windowMs: 60_000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message } },
});

// Searches are cheap when saved, so they get a generous limit; joining a list is tight.
router.get('/explore', limited(30, 'Too many searches, try again in a minute'), ctrl.explore);
router.get('/trending', limited(30, 'Too many requests, try again in a minute'), ctrl.trending);
router.get('/outliers', limited(30, 'Too many requests, try again in a minute'), track.outliers);
// Where Google sends the browser back to after a creator connects a channel. The signed state says who started it.
router.get('/connect/google/callback', limited(20, 'Too many attempts, try again in a minute'), channels.callback);
// Razorpay confirms subscriptions here. The signature on the raw body is the only proof, so there is no sign-in.
router.post('/billing/webhook', limited(120, 'Too many requests'), planCtl.webhook);
router.post('/waitlist', limited(5, 'Too many attempts, try again in a minute'), ctrl.waitlist);

module.exports = router;
