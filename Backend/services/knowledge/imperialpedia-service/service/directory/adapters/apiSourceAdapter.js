'use strict';

const { SourceAdapter } = require('./sourceAdapter');

// Abstraction for providers whose records arrive from an API rather than a file.
//
// This is a base class, NOT an integration. No real provider's API is implemented here —
// doing that without credentials and documentation would mean inventing an endpoint contract.
// A concrete provider subclasses this and implements `authenticate` and `fetchPage`; every
// other concern (pagination, rate limiting, retry, resume, normalisation) is solved once here.

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_BASE_BACKOFF_MS = 1000;
const DEFAULT_PAGE_SIZE = 500;

class RateLimitError extends Error {
    constructor(message, retryAfterMs = null) {
        super(message);
        this.name = 'RateLimitError';
        this.retryAfterMs = retryAfterMs;
    }
}

class ApiSourceAdapter extends SourceAdapter {
    constructor({
        columnMapping = {},
        credentials = {},
        pageSize = DEFAULT_PAGE_SIZE,
        maxAttempts = DEFAULT_MAX_ATTEMPTS,
        baseBackoffMs = DEFAULT_BASE_BACKOFF_MS,
        // Resume token from a previous run — an interrupted API import must not restart from
        // page 1 and re-consume the provider's quota.
        startCursor = null,
        sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    } = {}) {
        super({ columnMapping });
        this.credentials = credentials;
        this.pageSize = pageSize;
        this.maxAttempts = maxAttempts;
        this.baseBackoffMs = baseBackoffMs;
        this.cursor = startCursor;
        this.sleep = sleep;
        this.authenticated = false;
    }

    /**
     * Establish credentials. Override when the provider needs a token exchange.
     * Credentials are held in memory only and must never be logged or persisted onto a batch.
     */
    async authenticate() {
        this.authenticated = true;
    }

    /**
     * Fetch one page. MUST be implemented by a concrete provider adapter.
     * Returns { records: [...], nextCursor: string|null }.
     * Throw RateLimitError (optionally with retryAfterMs) to trigger backoff.
     */
    /* eslint-disable-next-line no-unused-vars */
    async fetchPage(cursor) {
        throw new Error('ApiSourceAdapter.fetchPage(cursor) must be implemented by a provider adapter');
    }

    /** Exponential backoff with full jitter, honouring a server-supplied Retry-After. */
    backoffFor(attempt, retryAfterMs = null) {
        if (retryAfterMs) return retryAfterMs;
        const ceiling = this.baseBackoffMs * (2 ** (attempt - 1));
        // Jitter matters at scale: synchronised retries from several workers would otherwise
        // hit the provider in lockstep and re-trigger the same rate limit.
        return Math.floor(Math.random() * ceiling);
    }

    async fetchPageWithRetry(cursor) {
        let lastError = null;
        for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
            try {
                return await this.fetchPage(cursor);
            } catch (err) {
                lastError = err;
                const isRateLimit = err instanceof RateLimitError || err.status === 429;
                const isTransient = isRateLimit || (err.status >= 500 && err.status < 600) || err.code === 'ETIMEDOUT';
                if (!isTransient || attempt === this.maxAttempts) throw err;
                await this.sleep(this.backoffFor(attempt, err.retryAfterMs));
            }
        }
        throw lastError;
    }

    /**
     * Streams records page by page. Only one page is held at a time, so an API feed costs the
     * same memory whether it returns a thousand records or ten million.
     */
    async *rawRows() {
        if (!this.authenticated) await this.authenticate();

        let rowNumber = 0;
        let cursor = this.cursor;
        const seenCursors = new Set();

        for (;;) {
            // A provider returning the same cursor forever would otherwise loop indefinitely
            // and silently burn quota.
            if (cursor !== null && seenCursors.has(cursor)) {
                throw new Error(`API adapter detected a repeated cursor (${cursor}) — aborting to avoid an infinite loop`);
            }
            if (cursor !== null) seenCursors.add(cursor);

            const { records = [], nextCursor = null } = await this.fetchPageWithRetry(cursor) || {};
            for (const raw of records) {
                rowNumber += 1;
                yield { rowNumber, raw };
            }

            if (!nextCursor || records.length === 0) break;
            cursor = nextCursor;
            this.cursor = nextCursor; // exposed so a batch can persist a resume point
        }
    }
}

module.exports = { ApiSourceAdapter, RateLimitError, DEFAULT_PAGE_SIZE };
