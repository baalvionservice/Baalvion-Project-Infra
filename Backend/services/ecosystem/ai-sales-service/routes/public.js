'use strict';
// The few things a visitor without an account may do. Only the website's own server calls these.
const express = require('express');
const rateLimit = require('express-rate-limit');
const bookings = require('./bookings');
const enquiries = require('./enquiries');
const { notFound } = require('../utils/errors');

const router = express.Router();
// The gateway signs what it forwards. Those requests are refused here, because it passes on
// the visitor address header that the limit below relies on.
router.use((req, res, next) => next(req.get('x-gateway-signature') === undefined ? undefined : notFound('Route')));

const perVisitor = rateLimit({
    windowMs: 60 * 60_000,
    limit: Number(process.env.BOOKINGS_PER_VISITOR_HOUR || 5),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // Every request comes from the website's server, which passes the visitor's address along.
    keyGenerator: (req) => String(req.get('x-visitor-address') || req.ip),
    validate: false,
});

router.post('/bookings', perVisitor, ...bookings.take);
router.use('/enquiries', enquiries.open);

module.exports = router;
