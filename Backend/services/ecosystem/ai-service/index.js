'use strict';
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config/appConfig');
const db = require('./db/pool');
const providers = require('./service/providers');
const razorpay = require('./billing/razorpay');
const { ipLimiter } = require('./middleware/rateLimit');
const { requireDeveloperApi } = require('./middleware/developerApi');
const { errorHandler, notFoundHandler } = require('./middleware/errors');

const app = express();
app.set('trust proxy', config.trustProxy);
app.disable('x-powered-by');

app.use(helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: false,
    referrerPolicy: { policy: 'no-referrer' },
}));
app.use(ipLimiter());

// Webhooks and signed files come before the JSON parser: raw bodies.
app.use('/v1/webhooks', require('./routes/webhooks'));
// The signed link is the permission. CORS lets our own pages read a file's bytes, as the 3D viewer must.
app.use('/v1/files', cors({ origin: config.corsOrigins, credentials: false }), require('./routes/files'));
app.use('/api/v1', requireDeveloperApi, cors({ origin: true, credentials: false }), require('./routes/publicApi'));

app.use(cors({ origin: config.corsOrigins, credentials: true }));
const parseJson = express.json({ limit: '128kb' });
// An upload's body is the file itself, whatever it claims to be.
const UPLOAD_PATH = /^\/v1\/(uploads|workspaces\/[^/]+\/files)\/?$/;
app.use((req, res, next) => (req.method === 'POST' && UPLOAD_PATH.test(req.path) ? next() : parseJson(req, res, next)));

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'ai-service' }));
app.get('/health/ready', async (req, res) => {
    try {
        await db.query('SELECT 1');
        const ready = {};
        for (const id of (await providers.all()).keys()) ready[id] = await providers.configured(id);
        res.json({ status: 'ready', providers: ready, payments: razorpay.isConfigured() });
    } catch (err) {
        console.error('[ai] readiness failed', err.message);
        res.status(503).json({ status: 'not_ready' });
    }
});

app.use('/v1', require('./routes/v1'));
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

if (require.main === module) {
    const { initGracefulShutdown, registerShutdown } = require('@baalvion/graceful-shutdown');
    const server = app.listen(config.port, () => {
        console.log(`[ai] listening on :${config.port} (${config.env}), schema ${config.db.schema}, storage ${config.storage.driver}`);
        // Payment keys come from the central vault (admin.baalvion.com) when it has them, otherwise from the server's settings.
        razorpay.startVaultRefresh().then((source) => {
            const missing = [!razorpay.isConfigured() && 'Razorpay keys (set them in the admin console, or RAZORPAY_KEY_ID/SECRET)'].filter(Boolean);
            if (razorpay.isConfigured()) console.log(`[ai] Razorpay keys loaded from ${source === 'vault' ? 'the central vault' : 'server settings'}`);
            if (missing.length) console.warn(`[ai] not configured: ${missing.join(', ')} — those features report themselves unavailable`);
        });
    });
    registerShutdown(() => db.pool.end());
    initGracefulShutdown(server);
}
