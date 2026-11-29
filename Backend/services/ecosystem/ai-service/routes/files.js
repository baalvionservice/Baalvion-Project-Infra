'use strict';
// Serves local-driver files behind HMAC-signed, expiring tokens. With S3, presigned URLs are
// used instead and this route is never linked. sendFile answers range requests, so video seeks.
const express = require('express');
const fs = require('node:fs/promises');
const storage = require('../service/storage');
const { sniff } = require('../utils/media');

const r = express.Router();

r.get('/:token', async (req, res) => {
    if (storage.driver !== 'local') return res.status(404).end();
    const grant = storage.verifyLocal(req.params.token);
    if (!grant) return res.status(403).json({ success: false, error: { code: 'LINK_EXPIRED', message: 'This link has expired.' } });
    const file = storage.localPath(grant.key);
    let handle;
    try { handle = await fs.open(file, 'r'); } catch { return res.status(404).end(); }
    const head = Buffer.alloc(4096);
    const { bytesRead } = await handle.read(head, 0, head.length, 0);
    await handle.close();
    const type = sniff(head.subarray(0, bytesRead))?.type || (grant.key.endsWith('.txt') ? 'text/plain' : 'application/octet-stream');
    return res.sendFile(file, {
        dotfiles: 'allow',
        cacheControl: false,
        headers: {
            'Content-Type': type,
            'Cache-Control': 'private, max-age=300',
            'X-Content-Type-Options': 'nosniff',
            'Cross-Origin-Resource-Policy': 'cross-origin',
            ...(grant.filename ? { 'Content-Disposition': `attachment; filename="${grant.filename.replace(/[^\w.-]/g, '_')}"` } : {}),
        },
    });
});

module.exports = r;
