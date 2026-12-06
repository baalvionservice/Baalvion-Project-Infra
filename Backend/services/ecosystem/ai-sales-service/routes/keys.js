'use strict';
const express = require('express');
const { z } = require('zod');
const { requireOperator } = require('../middleware/auth');
const settings = require('../service/providerSettings');
const { notFound } = require('../utils/errors');
const { smallBody, parse, handle, me } = require('./http');

const changes = z.object({
    changes: z.record(z.string().max(60), z.string().max(1000).nullable())
        .refine((c) => Object.keys(c).length > 0 && Object.keys(c).length <= 30, 'Nothing to save'),
}).strict();

const router = express.Router();
router.param('provider', (req, res, next, value) => (['exotel', 'elevenlabs'].includes(value) ? next() : next(notFound('Provider'))));
router.get('/platform/keys', requireOperator, handle(() => settings.view()));
router.put('/platform/keys', requireOperator, smallBody, handle((req) => settings.save(me(req), parse(changes, req.body).changes)));
router.post('/platform/keys/test/:provider', requireOperator, handle((req) => settings.test(req.params.provider)));

module.exports = router;
