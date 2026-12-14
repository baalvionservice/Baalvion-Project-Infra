'use strict';
const router = require('express').Router();
const { authMiddleware } = require('../middleware/authMiddleware');
const { requirePlatformStaff } = require('../utils/platformAccess');
const ctrl = require('../controller/queueController');

router.get('/health',                authMiddleware, ctrl.health);
router.post('/dead-letter/replay',   authMiddleware, requirePlatformStaff, ctrl.replay);
router.patch('/:name/pause',         authMiddleware, requirePlatformStaff, ctrl.pause);
router.patch('/:name/resume',        authMiddleware, requirePlatformStaff, ctrl.resume);
router.post('/notifications/dispatch', authMiddleware, ctrl.dispatchNotification);

module.exports = router;
