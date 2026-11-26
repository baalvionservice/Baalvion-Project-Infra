'use strict';
const { Router } = require('express');
const ctrl = require('../controller/staffController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { loadStaff, requireStaff } = require('../middleware/staffMiddleware');
const router = Router();

router.use(authMiddleware, loadStaff);
router.get('/me', ctrl.me);
router.get('/audit', requireStaff('audit.read'), ctrl.auditLog);
router.get('/roles', requireStaff('staff.manage'), ctrl.roles);
router.get('/', requireStaff('staff.manage'), ctrl.list);
router.post('/', requireStaff('staff.manage'), ctrl.create);
router.patch('/:id', requireStaff('staff.manage'), ctrl.update);

module.exports = router;
