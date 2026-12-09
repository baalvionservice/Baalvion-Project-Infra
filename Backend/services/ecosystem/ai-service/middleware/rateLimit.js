'use strict';
const { rateLimit } = require('express-rate-limit');
const config = require('../config/appConfig');
const abuse = require('../service/abuse');

const body = (message) => ({ success: false, error: { code: 'RATE_LIMITED', message } });

const ipLimiter = () => rateLimit({
    windowMs: 60_000, limit: config.limits.ipPerMin, standardHeaders: 'draft-7', legacyHeaders: false,
    message: body('Too many requests. Slow down and try again in a minute.'),
    skip: (req) => req.path === '/health' || req.path.startsWith('/v1/webhooks/'),
});

const perAccount = (limit, message) => rateLimit({
    windowMs: 60_000, limit, standardHeaders: 'draft-7', legacyHeaders: false,
    keyGenerator: (req) => req.actor?.userId || req.ip,
    message: body(message),
    // Tell staff who keeps hitting a limit, once a minute at most, not once per refused request.
    handler: (req, res, next, options) => {
        if (req.actor?.userId) abuse.recordOnce(`rl:${req.path}:${req.actor.userId}`, 60_000, 'rate_limited', { userId: req.actor.userId, detail: { path: req.path } }).catch(() => {});
        res.status(options.statusCode).json(options.message);
    },
});

const generateLimiter = () => perAccount(config.limits.generatePerMin, 'You are starting generations too quickly. Wait a moment.');
const uploadLimiter = () => perAccount(config.limits.uploadPerMin, 'You are uploading too quickly. Wait a moment.');
const couponLimiter = () => perAccount(config.limits.couponPerMin, 'Too many code attempts. Wait a minute.');

module.exports = { ipLimiter, generateLimiter, uploadLimiter, couponLimiter };
