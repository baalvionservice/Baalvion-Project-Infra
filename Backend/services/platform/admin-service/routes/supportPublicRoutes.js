'use strict';
// admin-service :: support desk — PUBLIC routes (customers), mounted BEFORE the global CORS
// and auth in index.js at /v1/support/public.
//
// Three layers keep this safe to expose:
//   1. CORS allows ONLY origins that resolve in the @baalvion/sites registry, no credentials.
//   2. The brand is derived from that Origin (supportSites.resolveSite); the body cannot pick one.
//   3. A ticket is reachable only with its HMAC access token, and only from its own brand.
const router = require('express').Router();
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const path = require('path');
const ctrl = require('../controller/supportController');
const { isRegisteredOrigin } = require('../service/supportSites');

const corsPolicy = cors({
    origin: (origin, cb) => cb(null, !origin || isRegisteredOrigin(origin)),
    credentials: false,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
});

const limiter = (max) => rateLimit({
    windowMs: 60_000, max, standardHeaders: true, legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests — please try again shortly' } },
});

// The embeddable form (rate limited: it reads from disk). A plain <script> tag is a no-cors load, so helmet's default
// Cross-Origin-Resource-Policy: same-origin would block it on every other site.
router.get('/widget.js', limiter(300), (req, res) => {
    res.set('Cross-Origin-Resource-Policy', 'cross-origin').set('Cache-Control', 'public, max-age=300');
    res.type('application/javascript').sendFile(path.join(__dirname, '..', 'public', 'support-widget.js'));
});

router.use(corsPolicy);
router.use(require('../middleware/safeJson')({ limit: '64kb' }));
router.use((req, _res, next) => { req.requestId = require('crypto').randomUUID(); next(); });

router.get('/config', limiter(60), ctrl.publicConfig);
router.post('/tickets', limiter(10), ctrl.publicCreate);
router.get('/tickets/:number', limiter(60), ctrl.publicGet);
router.post('/tickets/:number/messages', limiter(20), ctrl.publicReply);
router.post('/tickets/:number/feedback', limiter(10), ctrl.publicFeedback);

module.exports = router;
