'use strict';
// mergeParams so :collection from the catch-all mount is visible here.
const router = require('express').Router({ mergeParams: true });
const { authMiddleware } = require('../middleware/authMiddleware');
const { AppError } = require('../utils/errors');
const {
    listDocs, getDoc, createDoc, updateDoc, deleteDoc,
} = require('../controller/collectionController');

// Names that LOOK like a typed resource but are not the mounted path. Because this
// router is the trailing catch-all, a caller that guesses '/policies' instead of
// '/insurance_policies' gets a cheerful 200 with an empty list and writes into a
// generic document bucket — the failure mode that silently detached both the KYC
// and the insurance UIs from their real state machines. Fail loudly instead, and
// say where the real resource lives.
const SHADOWED = {
    policies: 'insurance_policies',
    claims: 'insurance_claims',
    insurance: 'insurance_policies',
    insurance_risk_thresholds: 'insurance_policies/quote',
    verifications: 'identity_verifications',
    verification_requests: 'identity_verifications',
    kyc: 'identity_verifications',
    shipments_tracking: 'tracking_search',
};

router.use((req, res, next) => {
    const real = SHADOWED[req.params.collection];
    if (!real) return next();
    return next(new AppError(
        'SHADOWED_COLLECTION',
        `'${req.params.collection}' is not a generic collection — use /v1/${real} instead.`,
        404,
    ));
});

// The store is closed to the browser. It used to accept any name and any JSON, so screens with no
// feature behind them looked as if they saved and sent things. Only the lists the server itself
// writes are reachable; everything else says plainly that it does not exist.
const SERVED = {
    alerts: ['list', 'read', 'update'],   // shipment exceptions, raised by shipmentController
    finance_events: ['list', 'read'],     // signed finance events, written by internalController
};

const served = (operation) => (req, res, next) => {
    if ((SERVED[req.params.collection] || []).includes(operation)) return next();
    return next(new AppError('NOT_AVAILABLE', 'This feature is not available yet.', 501));
};

router.get('/',       authMiddleware, served('list'),   listDocs);
router.get('/:id',    authMiddleware, served('read'),   getDoc);
router.post('/',      authMiddleware, served('create'), createDoc);
router.put('/:id',    authMiddleware, served('update'), updateDoc);
router.patch('/:id',  authMiddleware, served('update'), updateDoc);
router.delete('/:id', authMiddleware, served('delete'), deleteDoc);

module.exports = router;
