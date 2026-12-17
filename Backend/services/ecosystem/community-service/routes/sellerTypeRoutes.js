'use strict';
const { Router } = require('express');
const { z } = require('zod');
const svc = require('../service/sellerTypeService');
const { authMiddleware } = require('../middleware/authMiddleware');
const { rememberContact } = require('../middleware/rememberContact');
const { requirePerm } = require('../middleware/staffAccess');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');

const router = Router();
const authMw = [authMiddleware, rememberContact];
const h = (fn) => async (req, res, next) => { try { return sendSuccess(req, res, await fn(req)); } catch (err) { return next(err); } };
const switchSchema = z.object({ enabled: z.boolean(), note: z.string().trim().max(300).optional() });

// Public: which kinds of seller are taking new applications, so the sell pages can say so before anyone fills a form.
router.get('/sell/types', h(() => svc.publicStatus()));

// Staff: the on/off switch for each kind of seller.
router.get('/admin/seller-types', ...authMw, requirePerm('content.manage'), h(async () => ({ items: await svc.list() })));
router.put('/admin/seller-types/:type', ...authMw, requirePerm('content.manage'), h((req) => {
    const r = switchSchema.safeParse(req.body || {});
    if (!r.success) throw new AppError('VALIDATION_ERROR', `${r.error.issues[0].path.length ? `${r.error.issues[0].path.join('.')}: ` : ''}${r.error.issues[0].message}`, 422);
    return svc.set(req.params.type, r.data, req.auth.userId);
}));

module.exports = router;
