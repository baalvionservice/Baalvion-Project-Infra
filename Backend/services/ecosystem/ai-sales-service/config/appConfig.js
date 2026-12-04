'use strict';
require('dotenv').config();
const { requireEnv } = require('@baalvion/auth-node');

const parseList = (value, fallback) => (value ? value.split(',').map((s) => s.trim()).filter(Boolean) : fallback);
const isProd = process.env.NODE_ENV === 'production';
const schema = process.env.DB_SCHEMA || 'ai_sales';

// The schema name is interpolated into DDL and search_path, so it is checked here once.
if (!/^[a-z][a-z0-9_]{0,62}$/.test(schema)) throw new Error('DB_SCHEMA must be a plain lowercase identifier');

module.exports = {
    env: process.env.NODE_ENV || 'development',
    isProd,
    port: Number(process.env.PORT || 3120),
    corsOrigins: parseList(process.env.CORS_ORIGINS, ['http://localhost:3121']),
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
    // 64 hex characters. Encrypts sensitive company numbers; losing it makes them unreadable.
    dataKey: isProd ? requireEnv('AI_SALES_DATA_KEY') : process.env.AI_SALES_DATA_KEY || '',
    // Platform staff who may open a new customer workspace. Deliberately an exact match:
    // `owner` is handed to everyone who signs up.
    operatorRoles: ['super_admin', 'platform_admin'],
    limits: {
        // Each row costs several database round trips; this keeps an upload well inside a web request.
        importMaxRows: Number(process.env.IMPORT_MAX_ROWS || 2000),
        importMaxBytes: Number(process.env.IMPORT_MAX_BYTES || 2 * 1024 * 1024),
        pageSize: 25,
        maxPageSize: 100,
        requestsPerMinute: Number(process.env.RATE_LIMIT_MAX || 240),
    },
};
