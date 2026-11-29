'use strict';
// Serves local-driver files behind HMAC-signed, expiring tokens. With S3, presigned URLs are
// used instead and this route is never linked.
const express = require('express');
const storage = require('../service/storage');
const { sniff } = require('../utils/media');

const r = express.Router();

r.get('/:token', async (req, res) => {
    if (storage.driver !== 'local') return res.status(404).end();
    const grant = storage.verifyLocal(req.params.token);
    if (!grant) return res.status(403).json({ success: false, error: { code: 'LINK_EXPIRED', message: 'This link has expired.' } });
    let buf;
    try { buf = await storage.read(grant.key); } catch { return res.status(404).end(); }
    const type = sniff(buf)?.type || (grant.key.endsWith('.txt') ? 'text/plain' : 'application/octet-stream');
    res.set({
        'Content-Type': type,
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        ...(grant.filename ? { 'Content-Disposition': `attachment; filename="${grant.filename.replace(/[^\w.-]/g, '_')}"` } : {}),
    });
    return res.send(buf);
});

module.exports = r;
