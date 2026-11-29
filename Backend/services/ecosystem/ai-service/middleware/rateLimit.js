'use strict';
const { rateLimit } = require('express-rate-limit');
const config = require('../config/appConfig');

const body = (message) => ({ success: false, error: { code: 'RATE_LIMITED', message } });

const ipLimiter = () => rateLimit({
    windowMs: 60_000, limit: config.limits.ipPerMin, standardHeaders: 'draft-7', legacyHeaders: false,
    message: body('Too many requests. Slow down and try again in a minute.'),
    skip: (req) => req.path === '/health' || req.path.startsWith('/v1/webhooks/'),
});

const generateLimiter = () => rateLimit({
    windowMs: 60_000, limit: config.limits.generatePerMin, standardHeaders: 'draft-7', legacyHeaders: false,
    keyGenerator: (req) => req.actor?.userId || req.ip,
    message: body('You are starting generations too quickly. Wait a moment.'),
});

module.exports = { ipLimiter, generateLimiter };
