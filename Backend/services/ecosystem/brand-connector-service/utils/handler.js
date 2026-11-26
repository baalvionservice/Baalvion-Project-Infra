'use strict';
const { AppError } = require('./errors');

// Wraps a controller: forwards errors, and lets nobody make changes while impersonating.
const handler = (fn) => async (req, res, next) => {
    try {
        if (req.method !== 'GET' && req.auth.isImpersonation) throw new AppError('FORBIDDEN', 'Changes are not allowed while impersonating', 403);
        return await fn(req, res);
    } catch (err) { return next(err); }
};
const invalid = (parsed) => new AppError('VALIDATION_ERROR', 'Please check the fields', 400, parsed.error.flatten().fieldErrors);
const notFound = (what) => new AppError('NOT_FOUND', `${what} not found`, 404);
const idOf = (req) => Number(req.params.id) || 0;

module.exports = { handler, invalid, notFound, idOf };
