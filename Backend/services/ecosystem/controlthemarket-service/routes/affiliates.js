'use strict';
const config = require('../config');
const { fail } = require('../lib/core');
const { router, signedIn, body, limit, text, webUrl, z } = require('../lib/http');
const affiliates = require('../services/affiliates');

// Signed-in person: apply, see the link and the earnings, save where to be paid.
const me = router();
me.use(limit(1, 240), signedIn);

const rules = () => ({
  percent: config.affiliateBps / 100, hold_days: config.affiliateHoldDays, min_payout_paise: config.minPayoutPaise, terms_version: config.termsVersion,
});

me.get('/', async (req, res) => {
  const a = await affiliates.mine(req.auth.userId);
  res.json({ affiliate: a ? await affiliates.dashboard(a) : null, rules: rules() });
});

me.post('/apply', limit(60, 10), async (req, res) => {
  const input = body({
    name: text(100), email: z.string().trim().email().max(200), channel: text(1000, 20), website: webUrl.optional(),
    accept_terms: z.literal(true),
  }, req);
  if (config.requireVerifiedEmail && req.auth.emailVerified !== true) fail(403, 'VERIFY_EMAIL', 'Verify your email address first');
  res.status(201).json(await affiliates.apply(req.auth.userId, input));
});

me.put('/payout-details', limit(60, 10), async (req, res) => {
  const input = body({
    legal_name: text(120), method: z.enum(['upi', 'bank', 'international']),
    pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'enter a valid PAN').optional(),
    iban: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6,34}$/).optional(), swift: z.string().trim().toUpperCase().regex(/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/).optional(),
    upi_id: z.string().trim().regex(/^[\w.-]{2,}@[A-Za-z]{2,}$/).optional(),
    account_number: z.string().trim().regex(/^\d{6,20}$/).optional(), ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/).optional(),
  }, req);
  const needed = { upi: [input.upi_id], bank: [input.account_number, input.ifsc], international: [input.iban, input.swift] }[input.method];
  if (!needed.every(Boolean)) fail(400, 'INVALID', 'Enter the payout account details');
  const hint = input.method === 'upi' ? `UPI ${input.upi_id.replace(/^(.{2}).*(@.*)$/, '$1***$2')}` : `Bank account ending ${(input.account_number || input.iban).slice(-4)}`;
  res.json(await affiliates.savePayout(req.auth.userId, input, hint));
});

// No sign-in: a visitor opened an affiliate link. The website asks whether the code is real.
const open = router();
open.post('/:code/visit', limit(1, 120), async (req, res) => {
  if (!/^[a-z0-9]{3,30}$/i.test(req.params.code)) return res.json({ valid: false });
  return res.json({ valid: await affiliates.visit(req.params.code) });
});

module.exports = { me, open };
