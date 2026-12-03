'use strict';
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || require('crypto').generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'pem' });

test('MEDIA_ONLY hides the earlier API and keeps Baalvion Media', async () => {
    const app = express().use('/api', require('../routes/v1')).use((req, res) => res.status(404).end());
    app.use((err, req, res, next) => res.status(err.statusCode || 500).end());
    const server = app.listen(0);
    const status = async (path) => (await fetch(`http://127.0.0.1:${server.address().port}/api${path}`)).status;
    process.env.MEDIA_ONLY = 'true';
    for (const path of ['/brands', '/campaigns', '/influencers', '/leads', '/payments', '/admin/users', '/team', '/acquisition/history']) {
        assert.strictEqual(await status(path), 404, path);
    }
    assert.strictEqual(await status('/staff/me'), 401);
    assert.strictEqual(await status('/media/brand/me'), 401);
    delete process.env.MEDIA_ONLY;
    assert.strictEqual(await status('/leads'), 401);
    server.close();
});
