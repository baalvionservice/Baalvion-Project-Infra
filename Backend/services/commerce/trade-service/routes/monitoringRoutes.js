'use strict';
// Continuous Monitoring — mounted at /v1/monitoring (Phase 2, Step 19). Admin-only.
const router = require('express').Router();
const { authMiddleware } = require('../middleware/authMiddleware');
const { requirePlatformStaff } = require('../utils/platformAccess');
const ctrl = require('../controller/monitoringController');

router.use(authMiddleware);
router.use(requirePlatformStaff);

router.post('/run', ctrl.runMonitoringCycle);

module.exports = router;
