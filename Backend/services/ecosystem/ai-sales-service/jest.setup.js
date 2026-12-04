'use strict';
const { generateKeyPairSync } = require('node:crypto');

// A throwaway key pair per test file, so tests go through real token verification.
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

process.env.NODE_ENV = 'test';
process.env.AI_SALES_DATA_KEY = require('node:crypto').randomBytes(32).toString('hex');
process.env.JWT_PRIVATE_KEY = privateKey;
process.env.JWT_PUBLIC_KEY = publicKey;
process.env.JWT_ISSUER = 'baalvion-auth';
process.env.JWT_AUDIENCE = 'baalvion-platform';
delete process.env.BAALVION_JWKS_URI;
delete process.env.JWKS_URI;
process.env.DB_SCHEMA = 'ai_sales_test';
// Integration suites run against the local compose Postgres in that schema only.
process.env.DB_PASSWORD = process.env.TEST_DB_PASSWORD || process.env.DB_PASSWORD || 'baalvion_dev_pass';
process.env.RATE_LIMIT_MAX = '10000';
