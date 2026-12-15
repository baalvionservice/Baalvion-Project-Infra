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
router.get('/shorts', limited(30, 'Too many searches, try again in a minute'), ctrl.shorts);
router.get('/trending', limited(120, 'Too many requests, try again in a minute'), ctrl.trending);
router.get('/trending-weekly', limited(120, 'Too many requests, try again in a minute'), track.weeklyFastest);
router.get('/outliers', limited(30, 'Too many requests, try again in a minute'), track.outliers);
router.get('/title-changes', limited(30, 'Too many requests, try again in a minute'), track.titleChanges);
router.get('/niches', limited(30, 'Too many requests, try again in a minute'), track.niches);
router.get('/channel-patterns', limited(20, 'Too many requests, try again in a minute'), require('../controller/mediaResearchPatternController').get);
router.get('/rising', limited(30, 'Too many requests, try again in a minute'), track.rising);
router.get('/proven', limited(30, 'Too many requests, try again in a minute'), track.proven);
// Where Google sends the browser back to after a creator connects a channel. The signed state says who started it.
router.get('/connect/google/callback', limited(20, 'Too many attempts, try again in a minute'), channels.callback);
// Razorpay confirms subscriptions here. The signature on the raw body is the only proof, so there is no sign-in.
// What can be bought and in which currencies: public, so the pricing page can show it before sign-in.
router.get('/plans', limited(60, 'Too many requests, try again in a minute'), require('../controller/mediaResearchBillingController').offers);
router.get('/region', limited(60, 'Too many requests, try again in a minute'), require('../controller/mediaResearchBillingController').region);
// The extension swaps a short code for its device token. Strictly limited: codes are single-use and expire, and guesses are throttled.
router.get('/shared/:token', limited(30, 'Too many requests, try again in a minute'), require('../controller/mediaResearchShareController').view);
router.post('/extension/redeem', limited(8, 'Too many attempts, try again in a minute'), require('../controller/mediaResearchExtensionController').redeem);
router.post('/billing/webhook', limited(120, 'Too many requests'), planCtl.webhook);
router.get('/kits/:handle', limited(60, 'Too many requests, try again in a minute'), require('../service/researchFeatures').requireOn('business'), require('../controller/mediaResearchBusinessController').publicKit);
router.post('/kits/:handle/enquiries', limited(10, 'Too many attempts, try again in a minute'), require('../service/researchFeatures').requireOn('business'), require('../controller/mediaResearchBusinessController').sendEnquiry);
router.post('/unsubscribe', limited(20, 'Too many attempts, try again in a minute'), require('../controller/mediaResearchEmailController').unsubscribe);
router.post('/waitlist', limited(5, 'Too many attempts, try again in a minute'), ctrl.waitlist);

module.exports = router;
