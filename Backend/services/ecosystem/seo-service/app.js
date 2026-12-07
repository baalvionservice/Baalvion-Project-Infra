'use strict';
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const config = require('./config/appConfig');
const { pool } = require('./db');
const { errorHandler, notFoundHandler } = require('./middleware/errors');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } } }));
app.use(cors({ origin: config.corsOrigins, credentials: true }));

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'seo-service' }));
// This one asks the database, so it is not free to call.
const readyLimit = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false });
app.get('/health/ready', readyLimit, async (req, res) => {
    try {
        await pool.query('SELECT 1 FROM sites LIMIT 1');
        return res.json({ status: 'ready' });
    } catch (err) {
        console.error('[seo] readiness check failed', err.code || err.name);
        return res.status(503).json({ status: 'not_ready' });
    }
});

// The payment service posts here with the shared internal secret.
app.use('/v1/billing', require('./routes/internal'));
app.use('/public', require('./routes/public'));
app.use('/api/v1', require('./routes/api'));
app.use('/v1', require('./routes/v1'));

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
