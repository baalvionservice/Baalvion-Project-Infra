'use strict';
/** Called by the central payment service, never by a browser. */
const express = require('express');
const billing = require('../service/billing');
const { smallBody } = require('./http');

const router = express.Router();

router.post('/fulfill', smallBody, async (req, res) => {
    if (!billing.secretMatches(req.get('x-internal-secret'))) return res.status(401).json({ ok: false });
    try {
        return res.json({ ok: true, ...(await billing.fulfill(req.body || {})) });
    } catch (err) {
        const status = err.expected && err.status < 500 ? err.status : 503;
        console.error('[seo] fulfilment refused', status, err.code || err.name);
        return res.status(status).json({ ok: false, error: { code: err.code || 'FULFILL_FAILED' } });
    }
});

module.exports = router;
