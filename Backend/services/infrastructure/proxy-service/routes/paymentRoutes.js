const express = require('express');
const router = express.Router();

// The per-app payment routes are retired. Checkout goes through /billing/checkout (payment-service),
// and provider callbacks go to the signature-verified /billing/webhook/* handlers mounted in index.js.
router.use((req, res) => res.status(410).json({ error: { code: 'GONE', message: 'this payment route has been retired' } }));

module.exports = router;
