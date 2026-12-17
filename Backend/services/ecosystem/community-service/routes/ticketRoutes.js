'use strict';
const { Router } = require('express');
const svc = require('../service/ticketService');
const v = require('../validators/tickets');
const { authMiddleware } = require('../middleware/authMiddleware');
const { rememberContact } = require('../middleware/rememberContact');
const { requirePerm } = require('../middleware/staffAccess');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');

const router = Router();
const auth = [authMiddleware, rememberContact];
const manage = [auth, requirePerm('content.manage')];
const handle = [auth, requirePerm('content.handle')];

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

router.get('/tickets/events/:id', h((req) => svc.forEvent(req.params.id)));
router.post('/tickets/types/:id/orders', auth, h((req) => svc.buy(uid(req), req.params.id, parse(v.buySchema, req.body)), 201));
router.get('/tickets/orders/mine', auth, h((req) => svc.mine(uid(req))));
router.post('/tickets/orders/:id/upi', auth, h((req) => svc.submitUpi(uid(req), req.params.id, parse(v.upiSchema, req.body))));
router.post('/tickets/orders/:id/verify', auth, h((req) => svc.verify(uid(req), req.params.id, parse(v.verifySchema, req.body))));
router.post('/tickets/orders/:id/cancel', auth, h((req) => svc.cancel(uid(req), req.params.id)));
router.post('/tickets/payments/webhook', h((req) => svc.webhook(req.body, req.get('x-razorpay-signature'))));

router.get('/admin/tickets/events', manage, h(() => svc.adminEvents()));
router.post('/admin/tickets/events/:id/types', manage, h((req) => svc.createType(req.params.id, parse(v.typeSchema, req.body)), 201));
router.post('/admin/tickets/events/:id/cancel-sales', manage, h((req) => svc.cancelEventSales(req.params.id)));
router.patch('/admin/tickets/types/:id', manage, h((req) => svc.updateType(req.params.id, parse(v.typePatchSchema, req.body))));
router.get('/admin/tickets/orders', handle, h((req) => svc.adminOrders(req.query.status)));
for (const action of ['confirm', 'reject', 'refunded']) {
    router.post(`/admin/tickets/orders/:id/${action}`, handle, h((req) => svc.decide(req.params.id, action)));
}
router.post('/admin/tickets/check-in', handle, h((req) => svc.checkIn(parse(v.checkInSchema, req.body).code)));

module.exports = router;
