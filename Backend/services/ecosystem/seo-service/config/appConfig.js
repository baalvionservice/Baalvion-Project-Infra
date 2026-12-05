'use strict';
require('dotenv').config();
const path = require('node:path');
const { requireEnv } = require('@baalvion/auth-node');

const parseList = (value, fallback) => (value ? value.split(',').map((s) => s.trim()).filter(Boolean) : fallback);
const isProd = process.env.NODE_ENV === 'production';
const schema = process.env.DB_SCHEMA || 'seo';

// The schema name is interpolated into DDL and search_path, so it is checked here once.
if (!/^[a-z][a-z0-9_]{0,62}$/.test(schema)) throw new Error('DB_SCHEMA must be a plain lowercase identifier');

module.exports = {
    env: process.env.NODE_ENV || 'development',
    isProd,
    port: Number(process.env.PORT || 3124),
    corsOrigins: parseList(process.env.CORS_ORIGINS, ['http://localhost:3125']),
    db: {
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT || 5432),
        database: process.env.DB_NAME || 'baalvion_db',
        user: process.env.DB_USER || 'baalvion',
        password: isProd ? requireEnv('DB_PASSWORD') : process.env.DB_PASSWORD || '',
        schema,
    },
    jwt: {
        publicKey: requireEnv('JWT_PUBLIC_KEY').replace(/\\n/g, '\n'),
        issuer: process.env.JWT_ISSUER || 'baalvion-auth',
        audience: process.env.JWT_AUDIENCE || 'baalvion-platform',
        jwksUri: process.env.BAALVION_JWKS_URI || process.env.JWKS_URI || undefined,
    },
    // Platform staff are always SEO admins. Exact match: `owner` is handed to everyone who signs up.
    operatorRoles: ['super_admin', 'platform_admin'],
    engine: {
        python: process.env.SEO_PYTHON || 'python3',
        runner: path.join(__dirname, '..', 'engine', 'runner.py'),
        timeoutMs: Number(process.env.AUDIT_TIMEOUT_MS || 15 * 60_000),
        maxOutputBytes: 20 * 1024 * 1024,
        pollMs: Number(process.env.AUDIT_POLL_MS || 5000),
    },
    google: {
        // A service account: add its email as a user in Search Console and Analytics.
        keyJson: process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '',
        keyFile: process.env.GOOGLE_SERVICE_ACCOUNT_FILE || '',
        pageSpeedKey: process.env.PAGESPEED_API_KEY || '',
    },
    inviteDays: 7,
    requestsPerMinute: Number(process.env.RATE_LIMIT_MAX || 240),
};
