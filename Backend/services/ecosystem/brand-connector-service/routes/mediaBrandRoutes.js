'use strict';
const { Router } = require('express');
const ctrl = require('../controller/mediaBrandController');
const work = require('../controller/mediaDeliverableController');
const tickets = require('../controller/mediaTicketController');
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
router.post('/staff/brands/bulk', staff('brand.manage'), ctrl.bulkReviewBrands);
router.patch('/staff/brands/:id', staff('brand.manage'), ctrl.reviewBrand);
router.get('/staff/briefs', staff('brief.read'), ctrl.listBriefs);
router.patch('/staff/briefs/:id', staff('brief.manage'), ctrl.reviewBrief);

// Deliverables: addressed by invitation, reviewed by the brand that owns the brief
router.get('/creator/invites/:id/deliverables', work.listForCreator);
router.post('/creator/invites/:id/deliverables', work.submit);
router.get('/brand/invites/:id/deliverables', work.listForBrand);
router.patch('/brand/deliverables/:id', work.review);

// Support
router.get('/tickets', tickets.mine);
router.post('/tickets', tickets.open);
router.post('/tickets/:id/messages', tickets.reply);
router.get('/staff/tickets', staff('ticket.read'), tickets.list);
router.get('/staff/tickets/:id', staff('ticket.read'), tickets.thread);
router.patch('/staff/tickets/:id', staff('ticket.manage'), tickets.update);
router.get('/staff/outbox', staff('outbox.read'), tickets.outbox);

module.exports = router;
