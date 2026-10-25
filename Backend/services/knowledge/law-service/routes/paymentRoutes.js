'use strict';
const router = require('express').Router();
const { authMiddleware } = require('../middleware/authMiddleware');
const ctrl = require('../controller/paymentController');

// PayPal return: the buyer's browser, no bearer token. The handler captures server-side and verifies the amount.
router.get('/paypal/return',        ctrl.paypalReturnHandler);
router.get('/paypal/return/cancel', (req, res) => res.redirect(303, `${(process.env.LAW_SITE_URL || 'https://lawelitenetwork.com').replace(/\/+$/, '')}/dashboard?paypal=cancelled`));
router.get('/',             authMiddleware, ctrl.listPayments);
router.post('/',            authMiddleware, ctrl.createPayment);
router.post('/:id/verify',  authMiddleware, ctrl.verifyPayment);
router.get('/:id',          authMiddleware, ctrl.getPayment);
// NOTE: the Razorpay/Cashfree webhooks (POST /payments/webhook, /payments/cashfree-webhook) are
// registered in index.js with a raw body parser (signature verification needs the exact bytes),
// before express.json(). PayU has no signature header — it form-POSTs the result back, so this
// route is fine behind the ordinary urlencoded/json parsers.
router.post('/payu-webhook', ctrl.payuWebhookHandler);

module.exports = router;
