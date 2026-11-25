'use strict';
const { Router, raw } = require('express');
const account = require('../controller/mediaAccountController');
const documents = require('../controller/mediaDocumentController');
const youtube = require('../controller/mediaYoutubeController');
const ops = require('../controller/mediaOpsController');
const finance = require('../controller/mediaFinanceController');
const reports = require('../controller/mediaReportController');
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
router.get('/staff/reports', staff('report.read'), reports.summary);
router.get('/staff/health', staff('health.read'), reports.health);

module.exports = router;
