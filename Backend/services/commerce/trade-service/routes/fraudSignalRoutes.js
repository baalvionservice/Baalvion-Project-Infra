'use strict';
// Fraud Detection — mounted at /v1/fraud_signals (Phase 2, Step 11). Admin/
// reviewer-only throughout.
const router = require('express').Router();
const { authMiddleware } = require('../middleware/authMiddleware');
const { requireReviewer } = require('../utils/platformAccess');
const ctrl = require('../controller/fraudSignalController');

router.use(authMiddleware);
router.use(requireReviewer);

router.get('/', ctrl.listSignals);
router.post('/scan_user', ctrl.scanUser);
router.patch('/:id/confirm', ctrl.confirmSignal);
router.patch('/:id/dismiss', ctrl.dismissSignal);

module.exports = router;
