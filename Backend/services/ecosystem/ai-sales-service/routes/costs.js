'use strict';
const express = require('express');
const { z } = require('zod');
const { requireOperator, UUID } = require('../middleware/auth');
const costs = require('../service/costs');
const { smallBody, parse, handle, uuidParam, me } = require('./http');

const router = express.Router();
router.param('rateId', uuidParam('Rate'));
router.param('tierId', uuidParam('Tier'));

// Money arrives as text so that no digit is lost on the way in.
const money = z.string().trim().regex(/^\d{1,8}(\.\d{1,6})?$/, 'Use a plain amount such as 0.45');
const pulse = z.number().int().min(1).max(600);

const schemas = {
    rate: z.object({
        component: z.enum(['telephony', 'voice_agent', 'speech_to_text', 'text_to_speech', 'language_model', 'infrastructure', 'other']),
        provider: z.string().trim().min(2).max(80),
        label: z.string().trim().min(2).max(120),
        currency: z.enum(['INR', 'USD']),
        amountPerMinute: money,
        pulseSeconds: pulse,
        source: z.string().trim().min(3).max(300),
        verified: z.boolean().optional(),
    }).strict(),
    tier: z.object({
        name: z.string().trim().min(2).max(80),
        pricePerMinute: money,
        pricePulseSeconds: pulse,
        usdInr: z.string().trim().regex(/^(?!0+(\.0+)?$)\d{1,5}(\.\d{1,4})?$/, 'Rupees for one dollar').optional(),
        rateIds: z.array(z.string().regex(UUID)).min(1).max(12),
    }).strict(),
    quote: z.object({ tierId: z.string().regex(UUID), durationSeconds: z.number().int().min(1).max(14400) }).strict(),
};

const base = '/platform/costs';
router.use(base, requireOperator);

router.get(`${base}/rates`, handle(() => costs.listRates()));
router.post(`${base}/rates`, smallBody, handle((req) => costs.addRate(me(req), parse(schemas.rate, req.body)), 201));
router.post(`${base}/rates/:rateId/retire`, handle((req) => costs.retireRate(me(req), req.params.rateId)));
router.get(`${base}/tiers`, handle(() => costs.listTiers()));
router.post(`${base}/tiers`, smallBody, handle((req) => costs.addTier(me(req), parse(schemas.tier, req.body)), 201));
router.post(`${base}/tiers/:tierId/retire`, handle((req) => costs.retireTier(me(req), req.params.tierId)));
router.post(`${base}/quote`, smallBody, handle((req) => costs.quote(parse(schemas.quote, req.body))));

module.exports = router;
