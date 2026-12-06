'use strict';

/**
 * getEmailHub() — the one-line way for a service to join the central email system.
 *
 *   const { getEmailHub } = require('@baalvion/email');
 *   const hub = getEmailHub({ source: 'auth-service', logger });
 *
 * One hub per process (singleton). It logs to the shared Postgres schema "email" using
 *   EMAIL_DATABASE_URL, or DATABASE_URL, or DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME.
 * If none is set (or `pg` is missing) it still SENDS, but keeps logs in memory only and says so.
 * The retry worker starts automatically unless EMAIL_WORKER=off.
 */
const { createEmailHub } = require('./EmailHub');
const { createPgStore } = require('./pgStore');
const { createMemoryStore } = require('./memoryStore');

let singleton = null;

function poolFromEnv(env, logger) {
    const url = env.EMAIL_DATABASE_URL || env.DATABASE_URL;
    const host = env.DB_HOST || env.POSTGRES_HOST;
    if (!url && !host) return null;
    let Pool;
    try { ({ Pool } = require('./optional').requireOptional('pg')); } catch { logger.warn('[email] "pg" not installed — logging to memory only'); return null; }
    const ssl = env.DB_SSL === 'true' ? { rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined;
    return new Pool(url
        ? { connectionString: url, max: 3, ssl }
        : { host, port: Number(env.DB_PORT || 5432), user: env.DB_USER || env.POSTGRES_USER, password: env.DB_PASSWORD || env.POSTGRES_PASSWORD, database: env.DB_NAME || env.POSTGRES_DB || 'baalvion', max: 3, ssl });
}

function getEmailHub(opts = {}) {
    if (singleton && !opts.fresh) return singleton;
    const env = opts.env || process.env;
    const logger = opts.logger || console;
    const pool = opts.pool || poolFromEnv(env, logger);
    let store = opts.store;
    if (!store && pool) store = createPgStore(pool, { logger });
    if (!store) {
        // No database: keep working, but say so (once, on the first real send) instead of at start-up.
        store = createMemoryStore();
        const begin = store.begin; let said = false;
        store.begin = (e) => { if (!said) { said = true; (logger.warn || logger.log).call(logger, '[email] no database configured — email log is in memory only (mail is still sent)'); } return begin(e); };
    }
    const hub = createEmailHub({ ...opts, logger, store });
    if (env.EMAIL_WORKER !== 'off' && store.kind === 'pg') hub.startWorker({ intervalMs: Number(env.EMAIL_WORKER_INTERVAL_MS || 30000) });
    if (!opts.fresh) singleton = hub;
    return hub;
}

module.exports = { getEmailHub };
