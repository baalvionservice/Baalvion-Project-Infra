'use strict';
const { notFound } = require('../utils/errors');

const notFoundHandler = (req, res, next) => next(notFound('Route'));

const send = (res, status, code, message, details) => res.status(status).json({
    success: false, error: { code, message, ...(details ? { details } : {}) },
});

// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
    if (error.expected) return send(res, error.status, error.code, error.message, error.details);
    if (error.name === 'AuthError' || error.statusCode === 401) return send(res, 401, 'UNAUTHORIZED', 'Sign in to continue.');
    if (error.type === 'entity.too.large') return send(res, 413, 'TOO_LARGE', 'The upload is too large.');
    if (error instanceof SyntaxError && 'body' in error) return send(res, 400, 'BAD_REQUEST', 'The request body was not valid JSON.');
    // Unique and foreign-key violations are two requests racing, not a server fault.
    if (error.code === '23505' || error.code === '23503') return send(res, 409, 'CONFLICT', 'That changed while you were saving. Reload and try again.');
    // Database messages can quote personal data, so only the code and route are logged.
    console.error('[ai-sales] unhandled error', { route: `${req.method} ${req.path}`, name: error.name, code: error.code });
    return send(res, 500, 'INTERNAL_SERVER_ERROR', 'Something went wrong.');
}

module.exports = { errorHandler, notFoundHandler };
