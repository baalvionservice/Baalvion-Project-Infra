'use strict';
require('dotenv').config({ quiet: true });

const list = (v, f = []) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : f);
const bool = (v, f = false) => (v === undefined || v === '' ? f : /^(1|true|yes|on)$/i.test(String(v)));
const num = (v, f) => (v === undefined || v === '' ? f : Number(v));

const env = process.env.NODE_ENV || 'development';
const isProd = env === 'production';

const schema = process.env.DB_SCHEMA || 'ai';
if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error(`DB_SCHEMA "${schema}" is not a safe identifier`);

const config = {
    env,
    isProd,
    isTest: env === 'test',
    port: num(process.env.PORT, 3112),
    // Number of reverse proxies in front, which decides whose address the IP limit counts.
    trustProxy: num(process.env.TRUST_PROXY_HOPS, 1),
    publicUrl: process.env.PUBLIC_URL || 'http://localhost:3112',
    siteUrl: process.env.SITE_URL || 'http://localhost:3113',
    corsOrigins: list(process.env.CORS_ORIGINS, ['http://localhost:3113']),
    db: {
        connectionString: process.env.DATABASE_URL || null,
        host: process.env.DB_HOST || 'localhost',
        port: num(process.env.DB_PORT, 5432),
        name: process.env.DB_NAME || 'baalvion_db',
        user: process.env.DB_USER || 'baalvion',
        password: process.env.DB_PASSWORD || '',
        ssl: bool(process.env.DB_SSL, false),
        // PEM of the server's certificate authority. Verification is on unless switched off by name.
        sslCa: (process.env.DB_SSL_CA || '').replace(/\\n/g, '\n') || null,
        sslInsecure: bool(process.env.DB_SSL_INSECURE, false),
        poolMax: num(process.env.DB_POOL_MAX, 15),
        schema,
    },
    jwt: {
        publicKey: require('@baalvion/auth-node').requireEnv('JWT_PUBLIC_KEY').replace(/\\n/g, '\n'),
        issuer: process.env.JWT_ISSUER || 'baalvion-auth',
        audience: process.env.JWT_AUDIENCE || 'baalvion-platform',
        jwksUri: process.env.BAALVION_JWKS_URI || process.env.JWKS_URI || null,
    },
    // 32-byte hex key for AES-256-GCM (developer webhook secrets). Required in production.
    secretsKey: process.env.SECRETS_KEY || '',
    requireEmailVerification: bool(process.env.REQUIRE_EMAIL_VERIFICATION, true),
    fal: {
        key: process.env.FAL_KEY || '',
        // Read-only BILLING-preset key: balance and the real cost of each request.
        billingKey: process.env.FAL_BILLING_KEY || '',
        apiBase: process.env.FAL_API_BASE || 'https://api.fal.ai',
        // fal's public copy of each output is deleted after this; ours is the lasting copy.
        outputTtlSec: num(process.env.FAL_OUTPUT_TTL_SEC, 21600),
        lowBalanceUsd: num(process.env.FAL_LOW_BALANCE_USD, 20),
        queueBase: process.env.FAL_QUEUE_BASE || 'https://queue.fal.run',
        jwksUrl: process.env.FAL_JWKS_URL || 'https://rest.fal.ai/.well-known/jwks.json',
        requestTimeoutMs: num(process.env.FAL_REQUEST_TIMEOUT_MS, 20000),
    },
    replicate: { base: process.env.REPLICATE_API_BASE || 'https://api.replicate.com' },
    runware: { base: process.env.RUNWARE_API_BASE || 'https://api.runware.ai' },
    openai: { base: process.env.OPENAI_API_BASE || 'https://api.openai.com' },
    google: { base: process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com' },
    runway: {
        base: process.env.RUNWAY_API_BASE || 'https://api.dev.runwayml.com',
        outputHosts: list(process.env.RUNWAY_OUTPUT_HOSTS, ['dnznrvs05pmza.cloudfront.net']),
    },
    stability: { base: process.env.STABILITY_API_BASE || 'https://api.stability.ai' },
    bfl: { base: process.env.BFL_API_BASE || 'https://api.bfl.ai' },
    elevenlabs: { base: process.env.ELEVENLABS_API_BASE || 'https://api.elevenlabs.io' },
    meshy: { base: process.env.MESHY_API_BASE || 'https://api.meshy.ai', outputHosts: list(process.env.MESHY_OUTPUT_HOSTS, ['assets.meshy.ai']) },
    deepgram: { base: process.env.DEEPGRAM_API_BASE || 'https://api.deepgram.com' },
    anthropic: { base: process.env.ANTHROPIC_API_BASE || 'https://api.anthropic.com' },
    social: { linkedinVersion: process.env.LINKEDIN_VERSION || '202611' },
    // Public HTTPS address providers can call back on. FAL_WEBHOOK_BASE is the older name.
    webhookBase: (process.env.WEBHOOK_BASE || process.env.FAL_WEBHOOK_BASE || '').replace(/\/$/, ''),
    redisUrl: process.env.REDIS_URL || '',
    razorpay: {
        keyId: process.env.RAZORPAY_KEY_ID || '',
        keySecret: process.env.RAZORPAY_KEY_SECRET || '',
        webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
        apiBase: process.env.RAZORPAY_API_BASE || 'https://api.razorpay.com/v1',
    },
    paypal: {
        clientId: process.env.PAYPAL_CLIENT_ID || '',
        clientSecret: process.env.PAYPAL_CLIENT_SECRET || '',
        webhookId: process.env.PAYPAL_WEBHOOK_ID || '',
        mode: process.env.PAYPAL_MODE === 'live' ? 'live' : 'sandbox',
        apiBase: process.env.PAYPAL_API_BASE || '',
    },
    storage: {
        driver: process.env.STORAGE_DRIVER || 'local',
        localDir: process.env.STORAGE_LOCAL_DIR || './.storage',
        // One server with its own disk and no object storage. Has to be asked for by name.
        allowLocalInProduction: bool(process.env.STORAGE_LOCAL_IN_PRODUCTION),
        bucket: process.env.S3_BUCKET || '',
        region: process.env.S3_REGION || 'auto',
        endpoint: process.env.S3_ENDPOINT || '',
        accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
        forcePathStyle: bool(process.env.S3_FORCE_PATH_STYLE, true),
        signedUrlTtlSec: num(process.env.STORAGE_SIGNED_URL_TTL_SEC, 900),
        maxBytes: {
            image: num(process.env.MAX_UPLOAD_BYTES, 25 * 1024 * 1024),
            audio: num(process.env.MAX_AUDIO_UPLOAD_BYTES, 50 * 1024 * 1024),
            video: num(process.env.MAX_VIDEO_UPLOAD_BYTES, 200 * 1024 * 1024),
        },
        maxOutputBytes: num(process.env.MAX_OUTPUT_BYTES, 500 * 1024 * 1024),
    },
    worker: {
        pollIntervalMs: num(process.env.WORKER_POLL_INTERVAL_MS, 2000),
        batchSize: num(process.env.WORKER_BATCH_SIZE, 10),
        // Hard stop for a job the provider never finishes. Credits are released at this point.
        jobTimeoutMin: num(process.env.JOB_TIMEOUT_MIN, 30),
        maxSubmitAttempts: num(process.env.MAX_SUBMIT_ATTEMPTS, 4),
    },
    limits: {
        ipPerMin: num(process.env.RATE_LIMIT_IP_PER_MIN, 300),
        generatePerMin: num(process.env.RATE_LIMIT_GENERATE_PER_MIN, 20),
        maxActiveJobsPerUser: num(process.env.MAX_ACTIVE_JOBS_PER_USER, 5),
        uploadPerMin: num(process.env.RATE_LIMIT_UPLOAD_PER_MIN, 30),
        // Per account over any 30 days, so one account cannot fill the bucket.
        uploadBytesPer30Days: num(process.env.UPLOAD_QUOTA_BYTES, 2 * 1024 * 1024 * 1024),
        storedBytesPerUser: num(process.env.STORED_BYTES_PER_USER, 5 * 1024 * 1024 * 1024),
        apiUploadTtlSec: num(process.env.API_UPLOAD_TTL_SEC, 7 * 86_400),
        couponPerMin: num(process.env.RATE_LIMIT_COUPON_PER_MIN, 5),
        pageSize: 24,
        maxPageSize: 100,
    },
};

if (isProd) {
    if (!/^[0-9a-f]{64}$/i.test(config.secretsKey)) throw new Error('SECRETS_KEY must be 64 hex chars in production');
    const { driver, localDir, allowLocalInProduction } = config.storage;
    // A relative folder would sit inside the container and be lost at the next release.
    const keptDisk = driver === 'local' && allowLocalInProduction && localDir.startsWith('/');
    if (driver !== 's3' && !keptDisk) {
        throw new Error('STORAGE_DRIVER must be s3 in production, or local with STORAGE_LOCAL_IN_PRODUCTION=true and an absolute STORAGE_LOCAL_DIR on a kept volume');
    }
}

module.exports = config;
