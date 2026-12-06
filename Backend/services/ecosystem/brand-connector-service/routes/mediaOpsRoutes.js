'use strict';
const { Router, raw } = require('express');
const community = require('../controller/mediaCommunityController');
const retention = require('../service/retention');
const exportsController = require('../controller/mediaExportController');
const consent = require('../controller/mediaConsentController');
const account = require('../controller/mediaAccountController');
const documents = require('../controller/mediaDocumentController');
const youtube = require('../controller/mediaYoutubeController');
const ops = require('../controller/mediaOpsController');
const finance = require('../controller/mediaFinanceController');
const payoutAccounts = require('../controller/mediaPayoutAccountController');
const reports = require('../controller/mediaReportController');
const production = require('../controller/mediaProductionController');
const researchTools = require('../controller/mediaResearchController');
const researchPlans = require('../controller/mediaResearchPlanController');
const researchGrowth = require('../controller/mediaResearchGrowthController');
const myDay = require('../controller/mediaMyDayController');
const network = require('../controller/mediaNetworkController');
const portal = require('../controller/mediaPortalController');
const teams = require('../controller/mediaTeamController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { loadStaff, requireStaff } = require('../middleware/staffMiddleware');
const router = Router();
const staff = (permission) => [loadStaff, requireStaff(permission)];

router.use(authMiddleware);

// Creator's own records
router.get('/creator/contracts', ops.myContracts);
router.patch('/creator/contracts/:id', ops.answerContract);
router.get('/creator/assets', ops.myAssets);
router.post('/creator/assets', ops.addAsset);
router.get('/creator/cases', ops.myCases);
router.post('/creator/cases', ops.openCase);
router.get('/creator/channels', ops.myChannels);
router.post('/creator/channels', ops.addChannel);
router.get('/creator/earnings', finance.myEarnings);
router.get('/creator/earnings/summary', finance.myEarningsSummary);
router.get('/creator/payout-account', payoutAccounts.mine);
router.put('/creator/payout-account', payoutAccounts.saveMine);
router.get('/creator/announcements', teams.myAnnouncements);

// Regional staff teams
router.get('/staff/teams', staff('region.read'), teams.teams);
router.post('/staff/teams', staff('region.manage'), teams.createTeam);
router.patch('/staff/teams/:id', staff('region.manage'), teams.updateTeam);
router.delete('/staff/teams/:id', staff('region.manage'), teams.deleteTeam);
router.post('/staff/teams/:id/members', staff('region.manage'), teams.addMember);
router.delete('/staff/teams/:id/members/:userId', staff('region.manage'), teams.removeMember);

// Announcements to creators: written by one person, sent by another
router.get('/staff/announcements', staff('announcement.read'), teams.announcements);
router.post('/staff/announcements', staff('announcement.write'), teams.createAnnouncement);
router.patch('/staff/announcements/:id', staff('announcement.write'), teams.updateAnnouncement);
router.get('/staff/announcements/:id/preview', staff('announcement.read'), teams.previewAnnouncement);
router.post('/staff/announcements/:id/send', staff('announcement.send'), teams.sendAnnouncement);
router.post('/staff/announcements/:id/cancel', staff('announcement.write'), teams.cancelAnnouncement);
router.get('/creator/productions', portal.creatorProductions);
router.get('/creator/youtube', portal.youtubeStatus);
router.get('/creator/channel-stats', portal.creatorChannelStats);
router.get('/staff/channel-stats', staff('network.read'), portal.staffChannelStats);
router.get('/brand/report', portal.brandReport);

// Documents and YouTube ownership
router.get('/documents', documents.mine);
router.post('/documents', raw({ type: ['application/pdf', 'image/png', 'image/jpeg'], limit: '5mb' }), documents.upload);
router.get('/staff/documents', staff('documents.read'), documents.list);
router.get('/staff/documents/:id', staff('documents.read'), documents.download);
router.post('/creator/youtube/start', youtube.start);
router.post('/creator/youtube/finish', youtube.finish);

// Own data
router.get('/account/export', account.exportMine);
router.get('/account/deletion', account.myDeletion);
router.post('/account/deletion', account.requestDeletion);
router.get('/staff/privacy', staff('privacy.manage'), account.requests);
router.patch('/staff/privacy/:id', staff('privacy.manage'), account.closeRequest);
router.post('/staff/earnings/:id/funds', staff('finance.approve'), finance.confirmFunds);

// Brand team, shortlist, messages, referrals, academy
router.get('/brand/team', community.team);
router.post('/brand/team', community.inviteMember);
router.delete('/brand/team/:id', community.removeMember);
router.post('/brand/team/join', community.join);
router.get('/brand/shortlist', community.shortlist);
router.put('/brand/shortlist/:id', community.addToShortlist);
router.delete('/brand/shortlist/:id', community.removeFromShortlist);
router.get('/brand/invites/:id/messages', community.brandMessages.read);
router.post('/brand/invites/:id/messages', community.brandMessages.send);
router.get('/creator/invites/:id/messages', community.creatorMessages.read);
router.post('/creator/invites/:id/messages', community.creatorMessages.send);
router.get('/creator/referrals', community.myReferrals);
router.post('/creator/referrals', community.useReferral);
router.get('/creator/lessons', community.myLessons);
router.post('/creator/lessons', community.completeLesson);
router.get('/staff/invites/:id/messages', staff('brief.manage'), community.staffMessages);
router.get('/staff/referrals', staff('creator.read'), community.referrals);
// Deleting old data is for super admins only, and only after a preview.
router.get('/staff/retention', staff('staff.manage'), async (req, res, next) => {
    try { return res.json({ success: true, data: (await retention.apply()).map((r, i) => ({ id: i + 1, ...r })) }); } catch (err) { return next(err); }
});
router.post('/staff/retention', staff('staff.manage'), async (req, res, next) => {
    try {
        if (!req.body || req.body.confirm !== 'DELETE') return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Confirm with DELETE' } });
        const results = await retention.apply({ dryRun: false });
        await require('../service/audit').record(req, { action: 'retention.applied', targetType: 'retention', targetId: 0, after: Object.fromEntries(results.map((r) => [r.key, r.count])) });
        return res.json({ success: true, data: results });
    } catch (err) { return next(err); }
});

router.get('/account/consent', consent.status);
router.post('/account/consent', consent.accept);
router.get('/staff/export/:kind', staff(), exportsController.download);

// Staff
router.get('/staff/creator-options', staff('directory.read'), ops.creatorOptions);
router.get('/staff/contracts', staff('contract.read'), ops.contracts);
router.post('/staff/contracts', staff('contract.manage'), ops.createContract);
router.patch('/staff/contracts/:id', staff('contract.manage'), ops.updateContract);
router.get('/staff/assets', staff('rights.read'), ops.assets);
router.patch('/staff/assets/:id', staff('rights.manage'), ops.reviewAsset);
router.get('/staff/cases', staff('rights.read'), ops.cases);
router.patch('/staff/cases/:id', staff('rights.manage'), ops.updateCase);
router.get('/staff/channels', staff('network.read'), ops.channels);
router.patch('/staff/channels/:id', staff('network.manage'), ops.updateChannel);
router.get('/staff/earnings', staff('finance.read'), finance.earnings);
router.post('/staff/earnings', staff('finance.prepare'), finance.addEarning);
router.post('/staff/earnings/import', staff('finance.prepare'), finance.importRevenue);
router.get('/staff/receipts', staff('finance.read'), finance.receipts);
router.post('/staff/receipts', staff('finance.approve'), finance.addReceipt);
router.get('/staff/payouts', staff('finance.read'), finance.batches);
router.post('/staff/payouts', staff('finance.prepare'), finance.prepareBatch);
router.patch('/staff/payouts/:id', staff('finance.approve'), finance.decideBatch);
router.post('/staff/payouts/:id/paid', staff('finance.approve'), finance.markPaid);
router.get('/staff/payout-accounts', staff('finance.read'), payoutAccounts.list);
router.post('/staff/payout-accounts/:id/reveal', staff('finance.approve'), payoutAccounts.reveal);
router.patch('/staff/payout-accounts/:id', staff('finance.approve'), payoutAccounts.decide);
router.get('/staff/network/overview', staff(), network.overview);
router.get('/staff/productions', staff('production.read'), production.list);
router.post('/staff/productions', staff('production.manage'), production.create);
router.post('/staff/productions/bulk', staff('production.manage'), production.bulk);
router.get('/staff/productions/board', staff('production.read'), production.board);
router.get('/staff/productions/calendar', staff('production.read'), production.calendar);
router.get('/staff/productions/to-schedule', staff('production.read'), production.toSchedule);
router.get('/staff/productions/people',staff('production.read'), production.people);
router.patch('/staff/production-tasks/:id', staff('production.manage'), production.updateTask);
router.get('/staff/productions/:id', staff('production.read'), production.read);
router.patch('/staff/productions/:id', staff('production.manage'), production.update);
router.post('/staff/productions/:id/tasks', staff('production.manage'), production.addTask);
router.post('/staff/productions/:id/approval', staff('production.approve'), production.approve);
router.get('/staff/company-channels', staff('production.read'), production.channels);
router.post('/staff/company-channels', staff('production.approve'), production.addChannel);
router.patch('/staff/company-channels/:id', staff('production.approve'), production.updateChannel);
router.get('/staff/my-day', staff(), myDay.myDay);
router.get('/staff/research/status', staff('research.read'), researchTools.status);
router.get('/staff/research/channels', staff('research.read'), researchTools.channels);
router.post('/staff/research/channels', staff('research.manage'), researchTools.addChannel);
router.post('/staff/research/channels/refresh', staff('research.manage'), researchTools.refresh);
router.get('/staff/research/channels/:id', staff('research.read'), researchTools.channel);
router.post('/staff/research/channels/:id/remove', staff('research.manage'), researchTools.removeChannel);
router.get('/staff/research/niches', staff('research.read'), researchTools.niches);
router.get('/staff/research/niches/suggestions', staff('research.read'), researchTools.suggestions);
router.get('/staff/research/health', staff('research.read'), researchPlans.health);
router.get('/staff/research/users', staff('research.manage'), researchPlans.users);
const accessCtl = require('../controller/mediaResearchAccessController');
router.get('/staff/research/access', staff('research.manage'), accessCtl.staffList);
router.get('/staff/research/access-summary', staff('research.manage'), accessCtl.staffSummary);
router.post('/staff/research/access/:id/decide', staff('research.manage'), accessCtl.decide);
router.post('/staff/research/access-gate', staff('research.manage'), accessCtl.setGate);
const adminCtl = require('../controller/mediaResearchAdminController');
router.get('/staff/research/users/:userId', staff('research.manage'), adminCtl.user);
router.get('/staff/research/admin/overview', staff('research.read'), adminCtl.overview);
router.get('/staff/research/admin/channels', staff('research.read'), adminCtl.channels);
router.get('/staff/research/admin/fraud', staff('research.read'), adminCtl.fraud);
router.get('/staff/research/admin/ai', staff('research.read'), adminCtl.ai);
router.get('/staff/research/admin/providers', staff('research.read'), adminCtl.providers);
router.get('/staff/research/admin/activity', staff('research.read'), adminCtl.activity);
router.get('/staff/research/features', staff('research.read'), adminCtl.features);
router.get('/staff/research/feedback', staff('research.read'), require('../controller/mediaResearchShareController').staffFeedback);
router.post('/staff/research/features', staff('research.manage'), adminCtl.setFeatures);
const billingCtl = require('../controller/mediaResearchBillingController');
router.get('/staff/research/billing/catalog', staff('research.read'), billingCtl.staffCatalog);
router.post('/staff/research/billing/plans/:id', staff('research.manage'), billingCtl.staffUpdatePlan);
router.post('/staff/research/billing/prices', staff('research.manage'), billingCtl.staffSetPrice);
router.post('/staff/research/billing/prices/:id/sync', staff('research.manage'), billingCtl.staffSyncPrice);
router.post('/staff/research/billing/prices/:id/active', staff('research.manage'), billingCtl.staffSetPriceActive);
router.post('/staff/research/coupons/:id/offer', staff('research.manage'), billingCtl.staffCouponOffer);
router.get('/staff/research/billing/subscriptions', staff('research.read'), billingCtl.staffSubscriptions);
router.get('/staff/research/billing/payments', staff('research.read'), billingCtl.staffPayments);
router.get('/staff/research/billing/revenue', staff('research.read'), billingCtl.staffRevenue);
router.get('/staff/research/billing/countries', staff('research.read'), billingCtl.staffCountries);
router.post('/staff/research/users/:userId/plan', staff('research.manage'), researchPlans.setPlan);
router.post('/staff/research/users/:userId/block', staff('research.manage'), researchPlans.block);
router.post('/staff/research/users/:userId/unblock', staff('research.manage'), researchPlans.unblock);
router.post('/staff/research/users/:userId/grant-days', staff('research.manage'), researchGrowth.staffGrant);
router.post('/staff/research/policies/reviewed', staff('research.manage'), require('../controller/mediaResearchProtectController').staffReviewed);
router.get('/staff/research/coupons', staff('research.read'), researchGrowth.staffCoupons);
router.post('/staff/research/coupons', staff('research.manage'), researchGrowth.staffCreateCoupon);
router.post('/staff/research/coupons/:id/active', staff('research.manage'), researchGrowth.staffSetCoupon);
router.get('/staff/research/coupons/:id/use', staff('research.read'), researchGrowth.staffCouponUse);
router.get('/staff/research/referrals', staff('research.read'), researchGrowth.staffReferrals);
router.get('/staff/research/settings', staff('research.read'), researchGrowth.staffSettings);
router.post('/staff/research/settings', staff('research.manage'), researchGrowth.staffSetSettings);
router.post('/staff/research/explore', staff('research.manage'), researchTools.explore);
router.post('/staff/research/trending', staff('research.manage'), researchTools.trending);
router.get('/staff/research/explores', staff('research.read'), researchTools.explores);
router.get('/staff/research/explores/:id', staff('research.read'), researchTools.exploreOne);
router.post('/staff/research/niches', staff('research.manage'), researchTools.addNiche);
router.post('/staff/research/niches/scan', staff('research.manage'), researchTools.scan);
router.post('/staff/research/niches/:id/remove', staff('research.manage'), researchTools.removeNiche);
router.get('/staff/reports', staff('report.read'), reports.summary);
router.get('/staff/health', staff('health.read'), reports.health);

module.exports = router;
