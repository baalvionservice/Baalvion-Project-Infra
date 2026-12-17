'use strict';
const { Router } = require('express');
const svc = require('../service/channelMarketService');
const orders = require('../service/channelOrderService');
const v = require('../validators/channelMarket');
const { authMiddleware } = require('../middleware/authMiddleware');
const { rememberContact } = require('../middleware/rememberContact');
const { requirePerm } = require('../middleware/staffAccess');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');

const router = Router();
const auth = [authMiddleware, rememberContact];
const staff = [auth, requirePerm('verify.review')];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
router.param('id', (req, res, next, id) => (UUID.test(id) ? next() : next(new AppError('NOT_FOUND', 'Not found', 404))));

const parse = (schema, body) => {
    const r = schema.safeParse(body || {});
    if (!r.success) {
        const issue = r.error.issues[0];
        throw new AppError('VALIDATION_ERROR', `${issue.path.length ? `${issue.path.join('.')}: ` : ''}${issue.message}`, 422);
    }
    return r.data;
};
const h = (fn, status = 200) => async (req, res, next) => {
    try { return sendSuccess(req, res, await fn(req), status); } catch (err) { return next(err); }
};
const uid = (req) => req.auth.userId;

router.get('/channel-market/listings', h((req) => svc.listPublic(req.query)));
router.get('/channel-market/listings/:id', h((req) => svc.getPublicListing(req.params.id)));
router.get('/channel-market/stores/:handle', h((req) => svc.getStore(req.params.handle)));
router.get('/channel-market/certificates/:no', h((req) => svc.getCertificate(req.params.no)));
router.post('/channel-market/listings/:id/requests', auth, h((req) => svc.requestToBuy(uid(req), req.params.id, parse(v.requestSchema, req.body)), 201));

router.get('/channel-market/seller/me', auth, h((req) => svc.getMine(uid(req))));
router.put('/channel-market/seller/me', auth, h((req) => svc.saveSeller(uid(req), parse(v.sellerSchema, req.body))));
router.get('/channel-market/seller/listings', auth, h((req) => svc.myListings(uid(req))));
router.post('/channel-market/seller/listings', auth, h((req) => svc.createListing(uid(req), parse(v.listingSchema, req.body)), 201));
router.post('/channel-market/seller/listings/bulk', auth, h((req) => svc.createListings(uid(req), parse(v.bulkListingSchema, req.body).rows), 201));
router.put('/channel-market/seller/listings/:id', auth, h((req) => svc.updateListing(uid(req), req.params.id, req.body || {})));
router.get('/channel-market/requests', auth, h((req) => svc.buyerRequests(uid(req))));
router.patch('/channel-market/seller/listings/:id', auth, h((req) => svc.setMyListingStatus(uid(req), req.params.id, parse(v.listingStatusSchema, req.body).status)));
const UUIDISH = (req, res, next, id) => (UUID.test(id) ? next() : next(new AppError('NOT_FOUND', 'Not found', 404)));
router.param('proofId', UUIDISH);
const image = (fn) => async (req, res, next) => {
    try {
        const { mime, bytes } = await fn(req);
        res.set({ 'content-type': mime, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
        return res.send(bytes);
    } catch (err) { return next(err); }
};
router.post('/channel-market/seller/listings/:id/proofs', auth, h((req) => svc.addProof(uid(req), req.params.id, parse(v.proofSchema, req.body)), 201));
router.delete('/channel-market/seller/listings/:id/proofs/:proofId', auth, h((req) => svc.removeProof(uid(req), req.params.id, req.params.proofId)));
router.get('/channel-market/seller/listings/:id/proofs/:proofId', auth, image((req) => svc.myProof(uid(req), req.params.id, req.params.proofId)));
router.get('/admin/channel-market/listings/:id/proofs/:proofId', ...staff, image((req) => svc.readProof(req.params.id, req.params.proofId)));
// Razorpay calls this; the signature over the raw body is the only authentication.
router.post('/channel-market/payments/webhook', h((req) => orders.webhook(req.body, req.get('x-razorpay-signature'))));
router.post('/channel-market/listings/:id/checkout', auth, h((req) => orders.checkout(uid(req), req.params.id, parse(v.checkoutSchema, req.body)), 201));
router.get('/channel-market/orders', auth, h((req) => orders.mine(uid(req))));
router.post('/channel-market/orders/:id/verify', auth, h((req) => orders.verify(uid(req), req.params.id, parse(v.verifySchema, req.body))));
router.post('/channel-market/orders/:id/handed-over', auth, h((req) => orders.handedOver(uid(req), req.params.id)));
router.post('/channel-market/orders/:id/confirm', auth, h((req) => orders.confirm(uid(req), req.params.id)));
router.post('/channel-market/orders/:id/problem', auth, h((req) => orders.reportProblem(uid(req), req.params.id, parse(v.problemSchema, req.body))));
// Moving money is for the top staff tier only.
const money = [auth, requirePerm('staff.manage')];
router.get('/admin/channel-market/orders', ...staff, h(() => orders.adminList()));
router.post('/admin/channel-market/orders/:id/release', ...money, h((req) => orders.adminRelease(req.params.id)));
router.post('/admin/channel-market/orders/:id/refund', ...money, h((req) => orders.adminRefund(req.params.id)));
router.put('/admin/channel-market/sellers/:id/payout-account', ...money, h((req) => svc.setPayoutAccount(req.params.id, parse(v.payoutAccountSchema, req.body).accountId)));
router.post('/channel-market/seller/platforms', auth, h((req) => svc.requestPlatform(uid(req), parse(v.platformRequestSchema, req.body).platform)));
router.get('/admin/channel-market/platform-requests', ...staff, h(() => svc.platformRequests()));
// Only the main admin switches a platform on or off.
router.put('/admin/channel-market/sellers/:id/platforms', auth, requirePerm('staff.manage'), h((req) => svc.decidePlatform(uid(req), req.params.id, parse(v.platformDecisionSchema, req.body))));
router.get('/channel-market/seller/requests', auth, h((req) => svc.sellerRequests(uid(req))));

router.get('/admin/channel-market/sellers', ...staff, h((req) => svc.adminSellers(req.query)));
router.patch('/admin/channel-market/sellers/:id', ...staff, h((req) => svc.reviewSeller(uid(req), req.params.id, parse(v.sellerReviewSchema, req.body))));
router.get('/admin/channel-market/listings', ...staff, h((req) => svc.adminListings(req.query)));
router.post('/admin/channel-market/listings/approve', ...staff, h((req) => svc.approveListings(uid(req), parse(v.bulkApproveSchema, req.body).items)));
router.patch('/admin/channel-market/listings/:id', ...staff, h((req) => svc.reviewListing(uid(req), req.params.id, parse(v.listingReviewSchema, req.body))));
router.get('/admin/channel-market/listings/:id/youtube', ...staff, h((req) => svc.adminYoutubeCheck(req.params.id)));
router.get('/admin/channel-market/requests', ...staff, h((req) => svc.adminRequests(req.query)));
router.patch('/admin/channel-market/requests/:id', ...staff, h((req) => svc.setRequestStatus(req.params.id, parse(v.requestStatusSchema, req.body).status)));

module.exports = router;
