'use strict';
const { AppError } = require('../utils/errors');
const logger       = require('../utils/logger');

function errorHandler(err, req, res, _next) {
    // Malformed or oversized request bodies are the caller's mistake, not a server fault, and the
    // parser's error carries the raw body: answer 4xx and log nothing.
    if (err && typeof err.type === 'string' && err.status >= 400 && err.status < 500) {
        return res.status(err.status).json({
            success: false,
            error: { code: err.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'INVALID_BODY', message: err.status === 413 ? 'Request body is too large' : 'Request body could not be read', requestId: req.requestId },
        });
    }
    if (!(err instanceof AppError)) {
        logger.error({ err, requestId: req.requestId }, 'Unhandled error');
        return res.status(500).json({
            success: false,
            error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred', requestId: req.requestId },
        });
    }
    if (err.statusCode >= 500) logger.error({ err, requestId: req.requestId }, 'Server error');
    res.status(err.statusCode).json({
        success: false,
        error: { code: err.code, message: err.message, details: err.details, requestId: req.requestId },
    });
}

function notFoundHandler(req, res) {
    res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.url} not found`, requestId: req.requestId },
    });
}

module.exports = { errorHandler, notFoundHandler };
