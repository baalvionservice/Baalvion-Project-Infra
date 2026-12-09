'use strict';
const { AppError } = require('../utils/errors');

function notFoundHandler(req, res) {
    res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'No such endpoint.' } });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
    if (err instanceof AppError) {
        return res.status(err.status).json({ success: false, error: { code: err.code, message: err.message, details: err.details || {} } });
    }
    if (err.type === 'entity.too.large') return res.status(413).json({ success: false, error: { code: 'TOO_LARGE', message: 'Request body is too large.' } });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ success: false, error: { code: 'BAD_JSON', message: 'Request body is not valid JSON.' } });
    console.error(`[ai] ${req.method} ${req.originalUrl}`, err);
    return res.status(500).json({ success: false, error: { code: 'INTERNAL', message: 'Something went wrong on our side.' } });
}

module.exports = { notFoundHandler, errorHandler };
