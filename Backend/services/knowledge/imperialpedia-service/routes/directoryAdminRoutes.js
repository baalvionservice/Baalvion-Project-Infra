'use strict';

const router = require('express').Router();
const ctrl = require('../controller/directoryImportController');
const providerCtrl = require('../controller/directoryProviderController');
const directoryCtrl = require('../controller/directoryController');
const claimCtrl = require('../controller/directoryClaimController');
const imageCtrl = require('../controller/directoryImageController');
const { authMiddleware } = require('../middleware/authMiddleware');

// Admin surface for the directory import pipeline.
//
// authMiddleware is applied to the WHOLE router rather than per-route: these endpoints can
// write to the public directory and read files off the import volume, and a route added
// later must not be able to miss the guard by omission. The controller additionally checks
// for an admin role — authentication alone is not authorisation.
router.use(authMiddleware);

// Provider registry. Configuring a provider here is the only step required to ingest a new
// licensed dataset — no code change, no deploy. Declared before /imports/:id patterns so a
// provider key can never be captured as a batch id.
router.get('/providers', providerCtrl.listProviders);
router.post('/providers', providerCtrl.createProvider);
router.get('/providers/:providerKey', providerCtrl.getProvider);
router.patch('/providers/:providerKey', providerCtrl.updateProvider);
router.post('/providers/:providerKey/enabled', providerCtrl.setProviderEnabled);
router.post('/providers/:providerKey/license', providerCtrl.verifyLicense);
router.get('/providers/:providerKey/sources', providerCtrl.listProviderSources);

// SEO maintenance. Recomputes the listing-count rollups that decide which location and
// category pages are indexable, and clears the cached sitemap shards. Imports do this for
// themselves; this is the hook for manual corrections, licence changes and scheduled jobs.
router.post('/seo/rollups', directoryCtrl.recomputeRollups);

// Ownership claim review. The whole router is already behind authMiddleware; each handler
// additionally requires a reviewer role — authentication is not authorisation.
router.get('/claims', claimCtrl.listClaims);
router.get('/claims/:claimId', claimCtrl.getClaimForReview);
router.post('/claims/:claimId/approve', claimCtrl.approveClaim);
router.post('/claims/:claimId/reject', claimCtrl.rejectClaim);
router.post('/claims/:claimId/revoke', claimCtrl.revokeClaim);

// Image moderation. The central admin platform is the UI; these are its APIs. Every action
// is reviewer-gated and every one writes an audit event.
router.get('/images/pending', imageCtrl.listPendingImages);
router.get('/images/:imageId', imageCtrl.getImageForReview);
// Streams quarantined bytes to an authenticated moderator — the only way to view an
// unapproved image, so nothing in quarantine is ever reachable by URL alone.
router.get('/images/:imageId/preview', imageCtrl.previewImage);
router.post('/images/:imageId/approve', imageCtrl.approveImage);
router.post('/images/:imageId/reject', imageCtrl.rejectImage);
router.post('/images/:imageId/remove', imageCtrl.removeImage);
router.post('/images/:imageId/primary', imageCtrl.setPrimaryImage);

// "Where did this field come from?" — per-field provenance plus the audit trail.
router.get('/businesses/:businessId/provenance', claimCtrl.getBusinessProvenance);

// Batches
router.post('/imports', ctrl.createImport);
router.get('/imports', ctrl.listImports);
router.get('/imports/:id', ctrl.getImport);
router.post('/imports/:id/cancel', ctrl.cancelImport);
router.post('/imports/:id/retry', ctrl.retryImport);

// Import operation controls.
//
// Pre-flight and dry run are read-only and safe to run repeatedly — they exist so an operator
// can find a bad mapping in seconds rather than after four million rows. Pause and resume are
// cooperative: they set a flag the worker honours at a chunk boundary, never a process kill.
router.post('/imports/:id/preflight', ctrl.preflightImport);
router.post('/imports/:id/dry-run', ctrl.dryRunImport);
router.post('/imports/:id/pause', ctrl.pauseImport);
router.post('/imports/:id/resume', ctrl.resumeImport);

// Per-provider data-quality rollup — how good a dataset actually is, before it damages the
// directory. Aggregated in SQL rather than by scanning business rows.
router.get('/providers/:providerKey/quality', ctrl.providerQuality);

// Location review queue
router.get('/imports/:id/location-reviews', ctrl.listLocationReviews);
router.post('/imports/:id/location-reviews/:reviewId/approve', ctrl.approveLocationReview);
router.post('/imports/:id/location-reviews/:reviewId/reject', ctrl.rejectLocationReview);

// Duplicate candidates produced by a batch
router.get('/imports/:id/duplicates', ctrl.listBatchDuplicates);

// Category mapping review (provider taxonomy -> ours)
router.get('/category-mappings', ctrl.listCategoryMappings);
router.post('/category-mappings/:mappingId/map', ctrl.mapCategoryMapping);
router.post('/category-mappings/:mappingId/ignore', ctrl.ignoreCategoryMapping);

module.exports = router;
