'use strict';
// Order journey — mounted at /v1/order_journeys. Static paths come before '/:id' so they are never
// read as an id. Everything requires a signed-in organisation; the rules are in service/journey.
const router = require('express').Router();
const { authMiddleware } = require('../middleware/authMiddleware');
const ctrl = require('../controller/orderJourneyController');

router.get('/',                                       authMiddleware, ctrl.mine);
router.get('/_status',                                authMiddleware, ctrl.status);
router.get('/_rules',                                 authMiddleware, ctrl.rules);
router.get('/_company',                              authMiddleware, ctrl.myCompany);
router.put('/_company',                              authMiddleware, ctrl.saveCompany);
router.get('/_transport/inbox',                      authMiddleware, ctrl.transportInbox);
router.post('/_transport/requests/:rid/quote',       authMiddleware, ctrl.transportQuote);
router.post('/_transport/requests/:rid/decline',     authMiddleware, ctrl.transportDecline);
router.get('/by_order/:orderId',                      authMiddleware, ctrl.byOrder);
router.get('/:id',                                    authMiddleware, ctrl.one);
router.get('/:id/steps',                              authMiddleware, ctrl.steps);
router.get('/:id/parties',                            authMiddleware, ctrl.listParties);
router.post('/:id/parties',                           authMiddleware, ctrl.invite);
router.post('/:id/parties/:partyId/respond',          authMiddleware, ctrl.respond);
router.patch('/:id/parties/:partyId',                 authMiddleware, ctrl.grants);
router.delete('/:id/parties/:partyId',                authMiddleware, ctrl.remove);
router.get('/:id/messages',                          authMiddleware, ctrl.listMessages);
router.post('/:id/messages',                         authMiddleware, ctrl.sendMessage);
router.post('/:id/messages/read',                    authMiddleware, ctrl.readMessages);
router.get('/:id/documents',                         authMiddleware, ctrl.listDocs);
router.post('/:id/documents',                        authMiddleware, ctrl.addDoc);
router.get('/:id/documents/:docId/download',         authMiddleware, ctrl.downloadDoc);
router.post('/:id/documents/:docId/review',          authMiddleware, ctrl.reviewDoc);
router.get('/:id/product-rules',                      authMiddleware, ctrl.productRules);
router.get('/:id/transport-requests',                authMiddleware, ctrl.listTransport);
router.post('/:id/transport-requests',               authMiddleware, ctrl.createTransport);
router.post('/:id/transport-requests/:rid/cancel',   authMiddleware, ctrl.cancelTransport);
router.post('/:id/transport-requests/:rid/quotes/:qid/accept', authMiddleware, ctrl.acceptTransport);
router.get('/:id/events',                             authMiddleware, ctrl.events);

module.exports = router;
