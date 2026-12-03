'use strict';
const { Router } = require('express');
const ctrl = require('../controller/mediaCreatorController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { loadStaff, requireStaff } = require('../middleware/staffMiddleware');
const router = Router();

router.use(authMiddleware);
router.get('/me', ctrl.getMine);
router.put('/me', ctrl.saveMine);
router.get('/', loadStaff, requireStaff('creator.read'), ctrl.list);
router.get('/summary', loadStaff, requireStaff('creator.read'), ctrl.summary);
router.post('/from-enquiry/:enquiryId', loadStaff, requireStaff('creator.manage'), ctrl.createFromEnquiry);
router.post('/bulk', loadStaff, requireStaff('creator.manage'), ctrl.bulk);
router.patch('/:id', loadStaff, requireStaff('creator.manage'), ctrl.update);

module.exports = router;
