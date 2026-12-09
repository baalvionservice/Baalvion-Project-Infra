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
        quickRunner: path.join(__dirname, '..', 'engine', 'quickcheck.py'),
        // Running a page's scripts needs the optional browser (engine/requirements-render.txt).
        render: process.env.SEO_RENDER === 'true',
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
    // Beta: only admins get in, whatever the member list says.
    adminOnly: process.env.SEO_ADMIN_ONLY === 'true',
    // Letting strangers create a workspace is a launch decision, so it is off until switched on.
    signup: {
        open: process.env.SEO_SIGNUP_OPEN === 'true',
        perPerson: 1,
        sites: Number(process.env.SEO_FREE_SITES || 1),
        pages: Number(process.env.SEO_FREE_PAGES || 50),
        leadsPerMonth: Number(process.env.SEO_FREE_LEADS_MONTHLY || 10),
        auditsPerDay: Number(process.env.SEO_FREE_AUDITS_DAILY || 3),
    },
    // false when audits run in their own process (worker.js).
    runWorker: process.env.SEO_RUN_WORKER !== 'false',
    // Plans are paid through the central payment service. Off until the secret is set and at least
    // one provider is named here.
    billing: {
        serviceUrl: process.env.PAYMENT_SERVICE_URL || 'http://app-payments:3015',
        siteSlug: process.env.PAYMENT_SITE_SLUG || 'rankdesk',
        secret: process.env.INTERNAL_SERVICE_SECRET || '',
        providers: parseList(process.env.SEO_PAYMENT_PROVIDERS, []).filter((p) => ['razorpay', 'payu', 'cashfree', 'paypal'].includes(p)),
        // Providers that may only charge rupees, and the rate used for them. No rate, not offered.
        inrProviders: parseList(process.env.SEO_INR_PROVIDERS, ['cashfree']),
        usdInrRate: Number(process.env.SEO_USD_INR_RATE || 0),
    },
    // Emails are handed to the central notification service. Off until both addresses are set (it
    // shares INTERNAL_SERVICE_SECRET with the payment connection).
    email: {
        serviceUrl: process.env.NOTIFICATION_SERVICE_URL || '',
        // The web app's address, used in the links.
        appUrl: (process.env.SEO_APP_URL || '').replace(/\/$/, ''),
    },
    // The free check for visitors. Off until a key shared with the web app is set.
    publicCheck: {
        key: process.env.SEO_PUBLIC_KEY || '',
        perVisitor: Number(process.env.SEO_CHECKS_PER_VISITOR || 10),
        perDay: Number(process.env.SEO_CHECKS_PER_DAY || 500),
        concurrent: Number(process.env.SEO_CHECKS_AT_ONCE || 4),
        reuseSeconds: Number(process.env.SEO_CHECK_REUSE_SECONDS || 600),
        timeoutMs: 90_000,
        keepDays: 90,
    },
    // Paid services. Each stays off until its credentials are set, and has a daily ceiling.
    dataforseo: {
        login: process.env.DATAFORSEO_LOGIN || '',
        password: process.env.DATAFORSEO_PASSWORD || '',
        locationCode: Number(process.env.DATAFORSEO_LOCATION_CODE || 2356),
        languageCode: process.env.DATAFORSEO_LANGUAGE_CODE || 'en',
        dailyLimit: Number(process.env.DATAFORSEO_DAILY_LIMIT || 20),
    },
    ai: { apiKey: process.env.ANTHROPIC_API_KEY || '', dailyLimit: Number(process.env.AI_DAILY_LIMIT || 30) },
    bingKey: process.env.BING_WEBMASTER_API_KEY || '',
    inviteDays: 7,
    apiPerMinute: Number(process.env.API_RATE_LIMIT || 60),
    requestsPerMinute: Number(process.env.RATE_LIMIT_MAX || 240),
};
