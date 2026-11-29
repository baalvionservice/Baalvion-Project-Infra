'use strict';
const crypto = require('node:crypto');
const db = require('../db/pool');
const secrets = require('../utils/secrets');
const { assertPublicHttps } = require('../utils/safeUrl');
const audit = require('./audit');
const { badRequest, notFound, conflict } = require('../utils/errors');

const MAX_KEYS = 10;

async function createKey(userId, name) {
    const { rows: [{ n }] } = await db.query('SELECT COUNT(*)::int AS n FROM api_keys WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
    if (n >= MAX_KEYS) throw conflict(`You can have up to ${MAX_KEYS} active keys. Revoke one first.`);
    const raw = `bv_live_${crypto.randomBytes(32).toString('base64url')}`;
    const { rows: [k] } = await db.query(
        'INSERT INTO api_keys (user_id, name, prefix, key_hash) VALUES ($1, $2, $3, $4) RETURNING id, name, prefix, rate_limit_per_min, created_at',
        [userId, name, raw.slice(0, 14), secrets.sha256(raw)],
    );
    await audit.log(db, { actorId: userId, action: 'api_key.create', targetType: 'api_key', targetId: k.id });
    // The only time the full key is ever returned.
    return { ...present(k), key: raw };
}

const present = (k) => ({ id: k.id, name: k.name, prefix: k.prefix, rateLimitPerMin: k.rate_limit_per_min, lastUsedAt: k.last_used_at || null, createdAt: k.created_at, revokedAt: k.revoked_at || null });

async function listKeys(userId) {
    const { rows } = await db.query('SELECT * FROM api_keys WHERE user_id = $1 ORDER BY revoked_at NULLS FIRST, created_at DESC', [userId]);
    return rows.map(present);
}

async function revokeKey(userId, keyId) {
    const { rowCount } = await db.query('UPDATE api_keys SET revoked_at = now() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL', [keyId, userId]);
    if (!rowCount) throw notFound('Key not found.');
    await audit.log(db, { actorId: userId, action: 'api_key.revoke', targetType: 'api_key', targetId: keyId });
}

async function usage(userId, days = 30) {
    const { rows: daily } = await db.query(
        `SELECT date_trunc('day', created_at) AS day, COUNT(*)::int AS requests, COUNT(*) FILTER (WHERE status >= 400)::int AS errors
         FROM api_usage WHERE user_id = $1 AND created_at > now() - make_interval(days => $2) GROUP BY 1 ORDER BY 1`,
        [userId, days],
    );
    const { rows: recent } = await db.query(
        `SELECT u.method, u.path, u.status, u.duration_ms, u.job_id, u.created_at, k.name AS key_name
         FROM api_usage u JOIN api_keys k ON k.id = u.api_key_id WHERE u.user_id = $1 ORDER BY u.id DESC LIMIT 50`,
        [userId],
    );
    const { rows: [credits] } = await db.query(
        `SELECT COALESCE(SUM(charged_credits), 0)::int AS n FROM generation_jobs
         WHERE user_id = $1 AND api_key_id IS NOT NULL AND created_at > now() - make_interval(days => $2)`,
        [userId, days],
    );
    return {
        daily: daily.map((d) => ({ day: d.day, requests: d.requests, errors: d.errors })),
        recent: recent.map((r) => ({ method: r.method, path: r.path, status: r.status, durationMs: r.duration_ms, jobId: r.job_id, keyName: r.key_name, at: r.created_at })),
        creditsUsed: credits.n,
    };
}

async function createWebhook(userId, url) {
    try { await assertPublicHttps(url); } catch (err) { throw badRequest(err.userFacing ? err.message : 'That URL cannot be used.'); }
    const { rows: [{ n }] } = await db.query('SELECT COUNT(*)::int AS n FROM developer_webhooks WHERE user_id = $1 AND active', [userId]);
    if (n >= 5) throw conflict('You can register up to 5 webhook endpoints.');
    const secret = `whsec_${crypto.randomBytes(24).toString('base64url')}`;
    const { rows: [w] } = await db.query(
        'INSERT INTO developer_webhooks (user_id, url, secret_ciphertext) VALUES ($1, $2, $3) RETURNING id, url, created_at',
        [userId, url, secrets.encrypt(secret)],
    );
    return { id: w.id, url: w.url, createdAt: w.created_at, secret };
}

async function listWebhooks(userId) {
    const { rows } = await db.query('SELECT id, url, active, created_at FROM developer_webhooks WHERE user_id = $1 AND active ORDER BY created_at DESC', [userId]);
    return rows.map((w) => ({ id: w.id, url: w.url, createdAt: w.created_at }));
}

async function deleteWebhook(userId, id) {
    const { rowCount } = await db.query('UPDATE developer_webhooks SET active = false, disabled_at = now() WHERE id = $1 AND user_id = $2 AND active', [id, userId]);
    if (!rowCount) throw notFound('Webhook not found.');
}

module.exports = { createKey, listKeys, revokeKey, usage, createWebhook, listWebhooks, deleteWebhook };
