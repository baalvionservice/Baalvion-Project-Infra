'use strict';
const { generateKeyPairSync } = require('node:crypto');

// A throwaway key pair per test file, so tests go through real token verification.
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

process.env.NODE_ENV = 'test';
process.env.JWT_PRIVATE_KEY = privateKey;
process.env.JWT_PUBLIC_KEY = publicKey;
process.env.JWT_ISSUER = 'baalvion-auth';
process.env.JWT_AUDIENCE = 'baalvion-platform';
delete process.env.BAALVION_JWKS_URI;
delete process.env.JWKS_URI;
process.env.DB_SCHEMA = 'seo_test';
// No test may reach a paid service with a real credential.
for (const name of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'DATAFORSEO_LOGIN', 'DATAFORSEO_PASSWORD', 'BING_WEBMASTER_API_KEY', 'GOOGLE_SERVICE_ACCOUNT_JSON', 'GOOGLE_SERVICE_ACCOUNT_FILE']) process.env[name] = '';
// Integration suites run against the local compose Postgres in that schema only.
process.env.DB_PASSWORD = process.env.TEST_DB_PASSWORD || process.env.DB_PASSWORD || 'baalvion_dev_pass';
process.env.RATE_LIMIT_MAX = '10000';
process.env.SEO_PUBLIC_KEY = 'test-public-key';
process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
process.env.SEO_PAYMENT_PROVIDERS = 'razorpay,cashfree';
process.env.PAYMENT_SPINE = 'false';
process.env.NOTIFICATION_SERVICE_URL = '';
process.env.SEO_APP_URL = '';
