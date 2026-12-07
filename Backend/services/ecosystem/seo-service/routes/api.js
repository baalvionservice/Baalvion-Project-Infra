'use strict';
/** Read-only access for a customer's own software, with a key from the console. */
const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const config = require('../config/appConfig');
const { inWorkspace } = require('../db');
const apiKeys = require('../service/apiKeys');
const sites = require('../service/sites');
const issues = require('../service/issues');
const report = require('../service/report');
const { parse, uuidParam } = require('./http');
const { AppError } = require('../utils/errors');

const router = express.Router();
const perMinute = (limit, key) => rateLimit({ windowMs: 60_000, limit, standardHeaders: 'draft-7', legacyHeaders: false, ...(key ? { keyGenerator: key } : {}) });

// A ceiling for guessing; every real key then has its own allowance.
router.use(perMinute(() => config.requestsPerMinute * 20));
router.use(async (req, res, next) => {
    try {
        const workspace = await apiKeys.open(String(req.get('authorization') || '').replace(/^Bearer /, ''));
        if (!workspace) return next(new AppError('UNAUTHORIZED', 'Send a valid API key.', 401));
        req.workspace = workspace;
        return next();
    } catch (err) {
        return next(err);
    }
});
router.use(perMinute(() => config.apiPerMinute, (req) => `key:${req.workspace.keyId}`));
router.param('siteId', uuidParam('Site'));

const get = (path, fn) => router.get(path, async (req, res, next) => {
    try {
        res.json({ success: true, data: await inWorkspace(req.workspace, () => fn(req)) });
    } catch (err) {
        next(err);
    }
});

// The ownership code stays in the console.
const shared = ({ verifyToken, ...site }) => site;
const filters = z.object({
    siteId: z.string().uuid().optional(), status: z.enum(['open', 'fixed', 'ignored']).optional(),
    severity: z.enum(['critical', 'high', 'medium', 'low']).optional(), page: z.coerce.number().int().min(1).max(10000).optional(),
});

get('/sites', async () => (await sites.list()).map(shared));
get('/sites/:siteId', async (req) => shared(await sites.get(req.params.siteId)));
get('/sites/:siteId/report', (req) => report.client(req.params.siteId));
get('/issues', (req) => issues.list(parse(filters, req.query)));

module.exports = router;
