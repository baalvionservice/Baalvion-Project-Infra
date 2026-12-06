'use strict';

class AppError extends Error {
    constructor(code, message, status = 400, details = undefined) {
        super(message);
        this.code = code;
        this.status = status;
        this.details = details;
        this.expected = true;
    }
}

const badRequest = (message, details) => new AppError('BAD_REQUEST', message, 400, details);
const forbidden = (message = 'You do not have permission to do that') => new AppError('FORBIDDEN', message, 403);
// Also used for workspaces the caller is not in, so their existence is not revealed.
const notFound = (what = 'Resource', message = `${what} not found`) => new AppError('NOT_FOUND', message, 404);
const conflict = (message, details) => new AppError('CONFLICT', message, 409, details);

module.exports = { AppError, badRequest, forbidden, notFound, conflict };
