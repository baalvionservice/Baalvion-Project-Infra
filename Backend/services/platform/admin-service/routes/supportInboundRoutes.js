'use strict';
// admin-service :: support desk — inbound email webhook. Server-to-server only: a shared
// secret (SUPPORT_INBOUND_SECRET) authenticates the mail forwarder; there is no user token.
const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const ctrl = require('../controller/supportController');

router.post('/email', rateLimit({ windowMs: 60_000, max: 120, standardHeaders: true, legacyHeaders: false }), ctrl.inboundEmail);

module.exports = router;
