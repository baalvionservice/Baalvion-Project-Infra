'use strict';
const pino = require('pino');

const isDev = process.env.NODE_ENV !== 'production';

const logger = pino({
    level: process.env.LOG_LEVEL || (isDev ? 'debug' : 'info'),
    base: { service: 'admin-service' },
    timestamp: pino.stdTimeFunctions.isoTime,
    ...(isDev && { transport: { target: 'pino/file', options: { destination: 1 } } }),
    // `to` is how both the local mailer and @baalvion/email log a recipient: customer addresses do
    // not belong in logs or in exported telemetry. The provider message id is enough to trace a send.
    serializers: { err: require('./safeError').safeError, to: () => '[REDACTED]' },
    redact: {
        paths: ['token', 'accessToken', 'email.recipient', 'recipient', 'req.headers.authorization', 'req.headers.cookie'],
        censor: '[REDACTED]',
    },
});

module.exports = logger;
