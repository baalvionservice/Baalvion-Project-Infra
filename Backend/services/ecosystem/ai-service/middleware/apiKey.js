'use strict';
const db = require('../db/pool');
const config = require('../config/appConfig');
const { sha256 } = require('../utils/secrets');
const { AppError } = require('../utils/errors');

// Fixed-window counter per key per minute, shared through Redis when REDIS_URL is set so the
// limit holds across replicas. Falls back to this process's memory if Redis is unreachable.
const windows = new Map();
let redis = null;
function redisClient() {
    if (!config.redisUrl || config.isTest) return null;
    if (!redis) {
        const Redis = require('ioredis');
        redis = new Redis(config.redisUrl, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
        redis.on('error', () => {});
    }
    return redis;
}

async function overLimit(keyId, limit) {
    const minute = Math.floor(Date.now() / 60_000);
    const client = redisClient();
    if (client && client.status === 'ready') {
        try {
            const key = `ai:rl:${keyId}:${minute}`;
            const [[, count]] = await client.multi().incr(key).expire(key, 90).exec();
            return count > limit;
        } catch { /* fall through to memory */ }
    }
    const w = windows.get(keyId);
    if (!w || w.minute !== minute) {
        windows.set(keyId, { minute, count: 1 });
        return false;
    }
    w.count += 1;
    return w.count > limit;
}

async function requireApiKey(req, res, next) {
    const header = req.headers.authorization || '';
    const raw = header.startsWith('Bearer ') ? header.slice(7).trim() : (req.headers['x-api-key'] || '').trim();
    if (!/^bv_(live|test)_[A-Za-z0-9_-]{32,}$/.test(raw)) return next(new AppError('INVALID_API_KEY', 'Missing or malformed API key.', 401));

    const { rows: [key] } = await db.query(
        `SELECT k.id, k.user_id, k.rate_limit_per_min, k.scopes, u.status FROM api_keys k JOIN users u ON u.id = k.user_id
         WHERE k.key_hash = $1 AND k.revoked_at IS NULL`,
        [sha256(raw)],
    );
    if (!key) return next(new AppError('INVALID_API_KEY', 'This API key is not valid.', 401));
    if (key.status !== 'ACTIVE') return next(new AppError('ACCOUNT_INACTIVE', 'The account that owns this key is not active.', 403));
    if (await overLimit(key.id, key.rate_limit_per_min)) {
        res.set('Retry-After', String(60 - (Math.floor(Date.now() / 1000) % 60)));
        return next(new AppError('RATE_LIMITED', `Rate limit of ${key.rate_limit_per_min} requests per minute exceeded.`, 429));
    }

    req.actor = { userId: key.user_id, roles: [], emailVerified: true, via: 'api_key', apiKeyId: key.id, scopes: key.scopes };
    const started = Date.now();
    res.on('finish', () => {
        db.query(
            'INSERT INTO api_usage (api_key_id, user_id, method, path, status, job_id, duration_ms) VALUES ($1, $2, $3, $4, $5, $6, $7)',
            [key.id, key.user_id, req.method, req.route?.path ? `${req.baseUrl}${req.route.path}` : req.baseUrl, res.statusCode, res.locals.jobId || null, Date.now() - started],
        ).catch(() => {});
        db.query('UPDATE api_keys SET last_used_at = now() WHERE id = $1 AND (last_used_at IS NULL OR last_used_at < now() - interval \'1 minute\')', [key.id]).catch(() => {});
    });
    return next();
}

// A key does only what it was given. Any one of the listed scopes is enough.
const requireScope = (...scopes) => (req, res, next) => (scopes.some((s) => req.actor.scopes.includes(s))
    ? next()
    : next(new AppError('KEY_SCOPE', `This API key does not have the "${scopes[0]}" permission. Change it in the dashboard.`, 403)));

module.exports = { requireApiKey, requireScope };
