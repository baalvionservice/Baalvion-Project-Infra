'use strict';
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const config = require('./config/appConfig');
const { pool } = require('./db');
const v1 = require('./routes/v1');
const { errorHandler, notFoundHandler } = require('./middleware/errors');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } } }));
app.use(cors({ origin: config.corsOrigins, credentials: true }));

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'ai-sales-service' }));
app.get('/health/ready', async (req, res) => {
    try {
        await pool.query('SELECT 1 FROM workspaces LIMIT 1');
        return res.json({ status: 'ready' });
    } catch (err) {
        console.error('[ai-sales] readiness check failed', err.code || err.name);
        return res.status(503).json({ status: 'not_ready' });
    }
});

app.use('/v1', rateLimit({
    windowMs: 60_000, limit: config.limits.requestsPerMinute, standardHeaders: 'draft-7', legacyHeaders: false,
}), v1);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
