'use strict';
const { Router } = require('express');
const ctrl = require('../controller/mediaBrandController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { loadStaff, requireStaff } = require('../middleware/staffMiddleware');
const router = Router();
const staff = (permission) => [loadStaff, requireStaff(permission)];

router.use(authMiddleware);

// Brand
router.get('/brand/me', ctrl.getMine);
router.put('/brand/me', ctrl.saveMine);
router.get('/brand/creators', ctrl.discover);
router.get('/brand/briefs', ctrl.myBriefs);
router.post('/brand/briefs', ctrl.createBrief);
router.post('/brand/briefs/:id/invites', ctrl.invite);

// Creator
router.get('/creator/invites', ctrl.myInvites);
router.patch('/creator/invites/:id', ctrl.respond);

// Staff
router.get('/staff/brands', staff('brand.read'), ctrl.listBrands);
router.patch('/staff/brands/:id', staff('brand.manage'), ctrl.reviewBrand);
router.get('/staff/briefs', staff('brief.read'), ctrl.listBriefs);
router.patch('/staff/briefs/:id', staff('brief.manage'), ctrl.reviewBrief);

module.exports = router;
