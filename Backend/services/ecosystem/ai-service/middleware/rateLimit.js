'use strict';
const { rateLimit } = require('express-rate-limit');
const config = require('../config/appConfig');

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
});

const generateLimiter = () => perAccount(config.limits.generatePerMin, 'You are starting generations too quickly. Wait a moment.');
const uploadLimiter = () => perAccount(config.limits.uploadPerMin, 'You are uploading too quickly. Wait a moment.');
const couponLimiter = () => perAccount(config.limits.couponPerMin, 'Too many code attempts. Wait a minute.');

module.exports = { ipLimiter, generateLimiter, uploadLimiter, couponLimiter };
