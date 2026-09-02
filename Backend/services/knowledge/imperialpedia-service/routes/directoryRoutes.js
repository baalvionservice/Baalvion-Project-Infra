'use strict';

const router = require('express').Router();
const ctrl = require('../controller/directoryController');
const claimCtrl = require('../controller/directoryClaimController');
const imageCtrl = require('../controller/directoryImageController');
const { authMiddleware, optionalAuth } = require('../middleware/authMiddleware');

// ORDER MATTERS. The directory's public URLs are positional slug segments, so the greedy
// ":country/..." patterns at the bottom would swallow "/search" and "/countries" if those
// were declared after them. Every fixed path is registered first; the reserved-word list in
// service/directory/slugService.js keeps a country or category from ever being slugged into
// one of these names.

// --- fixed public paths ---------------------------------------------------------------
router.get('/', ctrl.getLanding);
router.get('/search', ctrl.search);
router.get('/countries', ctrl.listCountries);
router.get('/categories', ctrl.listCategories);

// Sitemap feeds. Fixed paths, so they must also precede the greedy patterns.
router.get('/sitemap/index', ctrl.sitemapIndex);
router.get('/sitemap/:type/:page', ctrl.sitemapPage);

// --- ownership claims -------------------------------------------------------------------
// Fixed paths, so they precede the greedy positional patterns below. Every one requires a
// real token: identity comes from `sub`, never from the request body, so there is no
// anonymous or self-asserted path into any of these.
router.post('/claims', authMiddleware, claimCtrl.submitClaim);
router.get('/claims/mine', authMiddleware, claimCtrl.listMyClaims);
// Verification delivery. `send` generates and dispatches a code (rate limited and
// cooldown-guarded); `verify` checks one. Both require the claim's own owner.
router.post('/claims/:claimId/verification/send', authMiddleware, claimCtrl.sendVerification);
router.post('/claims/:claimId/verification/verify', authMiddleware, claimCtrl.completeVerification);
// Retained: the original verify path, so a client written against it keeps working.
router.post('/claims/:claimId/verify', authMiddleware, claimCtrl.completeVerification);
router.post('/claims/:claimId/cancel', authMiddleware, claimCtrl.cancelClaim);

// Owner images. Upload lands in QUARANTINE — nothing here can publish.
router.post('/owned/:businessId/images', authMiddleware, imageCtrl.uploadImages);
router.get('/owned/:businessId/images', authMiddleware, imageCtrl.listOwnerImages);
router.delete('/owned/images/:imageId', authMiddleware, imageCtrl.removeOwnImage);

// The claimed-business surface. Ownership is resolved from an APPROVED claim server-side;
// authMiddleware only proves who is asking, never what they own.
router.get('/owned/:businessId', authMiddleware, claimCtrl.getOwnedBusiness);
router.patch('/owned/:businessId', authMiddleware, claimCtrl.updateOwnedBusiness);

// --- admin writes (declared before the greedy patterns for the same reason) ------------
router.post('/businesses', authMiddleware, ctrl.createBusiness);
router.patch('/businesses/:id', authMiddleware, ctrl.updateBusiness);
router.patch('/businesses/:id/status', authMiddleware, ctrl.setBusinessStatus);
router.post('/admin/categories', authMiddleware, ctrl.createCategory);
router.get('/admin/duplicates', authMiddleware, ctrl.listDuplicateCandidates);

// --- positional directory paths, deepest first ----------------------------------------
// /directory/{country}/{region}/{city}/{category}/{business}
// optionalAuth so an admin can preview a draft listing that the public would 404 on.
router.get('/:country/:region/:city/:category/:business', optionalAuth, ctrl.resolve);
router.get('/:country/:region/:city/:category', optionalAuth, ctrl.resolve);
router.get('/:country/:region/:city', optionalAuth, ctrl.resolve);
router.get('/:country/:region', optionalAuth, ctrl.resolve);
router.get('/:country', optionalAuth, ctrl.resolve);

module.exports = router;
