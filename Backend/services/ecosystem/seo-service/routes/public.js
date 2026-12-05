'use strict';
/**
 * Routes for visitors without an account. Only our own web app may call them: it proves itself with
 * a shared key and says which address the visitor came from. Without the key set they do not exist.
 */
const { timingSafeEqual } = require('node:crypto');
const express = require('express');
const { z } = require('zod');
const config = require('../config/appConfig');
const publicChecks = require('../service/publicChecks');
const billing = require('../service/billing');
const { smallBody, parse, handle, uuidParam } = require('./http');
const { notFound, forbidden } = require('../utils/errors');

const router = express.Router();

router.use((req, res, next) => {
    const expected = Buffer.from(config.publicCheck.key);
    if (!expected.length) return next(notFound());
    const given = Buffer.from(String(req.get('x-public-key') || ''));
    return given.length === expected.length && timingSafeEqual(given, expected) ? next() : next(forbidden());
});
router.param('checkId', uuidParam('Report'));
router.param('widgetKey', uuidParam('Form'));

const check = z.object({
    url: z.string().trim().min(4).max(300),
    widgetKey: z.string().uuid().optional(),
    email: z.string().trim().email().max(254).optional(),
    consent: z.boolean().optional(),
}).strict();

router.post('/checks', smallBody, handle((req) => publicChecks.create(parse(check, req.body), req.get('x-visitor-address') || req.ip), 201));
router.get('/checks/:checkId', handle((req) => publicChecks.read(req.params.checkId)));
router.get('/widgets/:widgetKey', handle(async (req) => {
    const { name, color } = await publicChecks.widget(req.params.widgetKey);
    return { name, color };
}));

// The website shows the same prices that are charged.
router.get('/plans', handle(() => billing.plans()));

module.exports = router;
