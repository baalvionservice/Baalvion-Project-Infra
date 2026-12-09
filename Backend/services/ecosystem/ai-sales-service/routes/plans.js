'use strict';
const express = require('express');
const { z } = require('zod');
const { requireOperator, inRole, UUID } = require('../middleware/auth');
const plans = require('../service/plans');
const subscriptions = require('../service/subscriptions');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const router = express.Router();
router.param('planId', uuidParam('Plan'));
router.param('subscriptionId', uuidParam('Subscription'));
router.param('accountId', uuidParam('Workspace'));

// Money arrives as text so that no digit is lost on the way in.
const amount = z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Use a plain amount such as 2000 or 1999.50');
const date = z.string().regex(/^20\d{2}-\d{2}-\d{2}$/)
    .refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Not a real date');

const schemas = {
    plan: z.object({
        name: z.string().trim().min(2).max(80),
        currency: z.enum(['USD', 'INR', 'AED', 'SGD', 'GBP']),
        price: amount,
        billing: z.enum(['yearly', 'lifetime']),
        minutesPerYear: z.number().int().min(0).max(10000000),
        extraMinutePrice: z.string().trim().regex(/^\d{1,6}(\.\d{1,4})?$/, 'Use a plain amount such as 0.12').optional(),
    }).strict(),
    start: z.object({ planId: z.string().regex(UUID), startsOn: date, price: amount.optional() }).strict(),
    payment: z.object({
        amount: amount.refine((a) => Number(a) > 0, 'Must be more than zero'),
        receivedOn: date,
        reference: z.string().trim().min(3).max(120),
    }).strict(),
    cancel: z.object({ reason: z.string().trim().min(3).max(300) }).strict(),
};

router.get('/workspaces/:workspaceId/plan', inRole('owner'), handle((req) => subscriptions.current(req.workspace)));

router.get('/platform/overview', requireOperator, handle(() => subscriptions.overview()));
router.get('/platform/plans', requireOperator, handle(() => plans.list()));
router.post('/platform/plans', requireOperator, smallBody, handle((req) => plans.add(me(req), parse(schemas.plan, req.body)), 201));
router.post('/platform/plans/:planId/retire', requireOperator, handle((req) => plans.retire(me(req), req.params.planId)));

const one = '/platform/accounts/:accountId';
const subscription = `${one}/subscriptions/:subscriptionId`;
router.get(one, requireOperator, handle((req) => subscriptions.platformAccount(req.params.accountId)));
router.post(`${one}/subscriptions`, requireOperator, smallBody,
    handle((req) => subscriptions.start(me(req), req.params.accountId, parse(schemas.start, req.body)), 201));
router.post(`${subscription}/payments`, requireOperator, smallBody,
    handle((req) => subscriptions.recordPayment(me(req), req.params.accountId, req.params.subscriptionId, parse(schemas.payment, req.body)), 201));
router.post(`${subscription}/cancel`, requireOperator, smallBody,
    handle((req) => subscriptions.cancel(me(req), req.params.accountId, req.params.subscriptionId, parse(schemas.cancel, req.body))));

module.exports = router;
