'use strict';

/**
 * `refused` is true only when the provider certainly did not take the request. Otherwise a
 * call may be ringing, so it must not be dialled again straight away.
 */
class ProviderError extends Error {
    constructor(message, { refused = false } = {}) {
        super(message);
        this.name = 'ProviderError';
        this.refused = refused;
    }
}

module.exports = { ProviderError };
