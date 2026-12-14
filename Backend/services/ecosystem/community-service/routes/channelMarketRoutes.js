'use strict';
const { Router } = require('express');
const svc = require('../service/channelMarketService');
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
        throw new AppError('VALIDATION_ERROR', `${issue.path.join('.') || 'body'}: ${issue.message}`, 422);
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
router.get('/channel-market/seller/requests', auth, h((req) => svc.sellerRequests(uid(req))));

router.get('/admin/channel-market/sellers', ...staff, h((req) => svc.adminSellers(req.query)));
router.patch('/admin/channel-market/sellers/:id', ...staff, h((req) => svc.reviewSeller(uid(req), req.params.id, parse(v.sellerReviewSchema, req.body))));
router.get('/admin/channel-market/listings', ...staff, h((req) => svc.adminListings(req.query)));
router.patch('/admin/channel-market/listings/:id', ...staff, h((req) => svc.reviewListing(uid(req), req.params.id, parse(v.listingReviewSchema, req.body))));
router.get('/admin/channel-market/listings/:id/youtube', ...staff, h((req) => svc.adminYoutubeCheck(req.params.id)));
router.get('/admin/channel-market/requests', ...staff, h((req) => svc.adminRequests(req.query)));
router.patch('/admin/channel-market/requests/:id', ...staff, h((req) => svc.setRequestStatus(req.params.id, parse(v.requestStatusSchema, req.body).status)));

module.exports = router;
