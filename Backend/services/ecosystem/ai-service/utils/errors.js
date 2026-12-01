'use strict';

class AppError extends Error {
    constructor(code, message, status = 400, details) {
        super(message);
        this.code = code;
        this.status = status;
        this.details = details;
    }
}

module.exports = {
    AppError,
    badRequest: (message, details) => new AppError('BAD_REQUEST', message, 400, details),
    unauthorized: (message = 'Sign in to continue.') => new AppError('UNAUTHORIZED', message, 401),
    forbidden: (message = 'You do not have access to this.') => new AppError('FORBIDDEN', message, 403),
    notFound: (message = 'Not found.') => new AppError('NOT_FOUND', message, 404),
    conflict: (message, code = 'CONFLICT') => new AppError(code, message, 409),
    insufficientCredits: (needed, available) => new AppError(
        'INSUFFICIENT_CREDITS',
        `This needs ${needed} credits and you have ${available}.`,
        402,
        { needed, available },
    ),
    unavailable: (message, code = 'UNAVAILABLE') => new AppError(code, message, 503),
};
