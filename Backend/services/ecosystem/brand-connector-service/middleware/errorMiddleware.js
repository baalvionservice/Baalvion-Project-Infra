const { AppError } = require('../utils/errors');
const { sendError } = require('../utils/response');

const notFoundHandler = (req, res, next) =>
    next(new AppError('NOT_FOUND', 'Route not found', 404));

const errorHandler = (error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof AppError) return sendError(req, res, error);
    // Errors raised by Express itself (bad JSON, too large) are the caller's fault.
    if (error.status >= 400 && error.status < 500) return sendError(req, res, new AppError('BAD_REQUEST', 'The request could not be read', error.status));
    // Anything else may carry database or file details, which stay in the log.
    console.error('[BrandConnector] unexpected error', req.requestId, error);
    return sendError(req, res, new AppError('INTERNAL_SERVER_ERROR', 'Something went wrong on our side', 500));
};

module.exports = { notFoundHandler, errorHandler };
