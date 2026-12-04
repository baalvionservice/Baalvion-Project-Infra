'use strict';
// Reports from the voice and phone providers. No sign-in: each proves itself with a signature.
const express = require('express');
const rateLimit = require('express-rate-limit');
const voice = require('../service/voice');
const { handle } = require('./http');

const router = express.Router();

router.use(rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false }));

router.post('/exotel/:workspaceId/:callId/:token',
    express.json({ limit: '64kb' }), express.urlencoded({ extended: false, limit: '64kb' }),
    handle((req) => voice.exotelCallback(req.params, req.body)));
// The signature covers the exact bytes, so the body is not parsed before checking it.
router.post('/elevenlabs', express.raw({ type: () => true, limit: '2mb' }),
    handle((req) => voice.elevenLabsCallback(req.body, req.get('elevenlabs-signature'))));

module.exports = router;
