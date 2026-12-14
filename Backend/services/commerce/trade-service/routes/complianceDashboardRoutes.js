'use strict';
// Compliance Dashboard — mounted at /v1/compliance_dashboard (Phase 2, Step 16).
// Admin/reviewer-only.
const router = require('express').Router();
const { authMiddleware } = require('../middleware/authMiddleware');
const { requireReviewer } = require('../utils/platformAccess');
const ctrl = require('../controller/complianceDashboardController');

router.use(authMiddleware);
router.use(requireReviewer);

router.get('/', ctrl.getDashboard);

module.exports = router;
