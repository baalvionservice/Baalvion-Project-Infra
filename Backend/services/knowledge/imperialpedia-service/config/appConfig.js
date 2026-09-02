const dotenv = require('dotenv');
dotenv.config();
const parseList = (v, f = []) => v ? v.split(',').map(s => s.trim()).filter(Boolean) : f;
module.exports = {
    env: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT || 3004),
    apiVersion: 'v1',
    corsOrigins: parseList(process.env.CORS_ORIGINS, ['http://localhost:3000']),
    jwt: {
        publicKey: require('@baalvion/auth-node').requireEnv('JWT_PUBLIC_KEY').replace(/\\n/g, '\n'),
        issuer:    process.env.JWT_ISSUER   || 'baalvion-auth',
        audience:  process.env.JWT_AUDIENCE || 'baalvion-platform',
        jwksUri:   process.env.BAALVION_JWKS_URI || process.env.JWKS_URI || null,
    },
    db: {
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT || 5432),
        name: process.env.DB_NAME || 'baalvion_db',
        user: process.env.DB_USER || 'baalvion',
        password: process.env.DB_PASSWORD || '',
    },
    security: { ipRateLimit: Number(process.env.RATE_LIMIT_IP_MAX || 120) },
    internalSecret: require('@baalvion/auth-node').requireEnv('INTERNAL_SERVICE_SECRET'),
    cms: { baseUrl: process.env.CMS_BASE_URL || 'http://localhost:3018/api/v1' },
    eventBus: {
        consumerGroup: 'imperialpedia-service',
        allowedWebsiteSlugs: parseList(process.env.GLOSSARY_SYNC_WEBSITE_SLUGS, ['imperialpedia']),
    },
    glossarySync: { maxWords: Number(process.env.GLOSSARY_SYNC_MAX_WORDS || 2) },
    redis: {
        url: process.env.REDIS_URL || null,
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT || 6379),
        password: process.env.REDIS_PASSWORD || '',
    },
    directoryImport: {
        queueName: process.env.DIRECTORY_IMPORT_QUEUE || 'directory-import',
        // Records held in memory at once. The importer streams, so this bounds RAM
        // independently of source file size.
        chunkSize: Number(process.env.DIRECTORY_IMPORT_CHUNK_SIZE || 500),
        // One batch job = one dataset. Concurrency here is how many DATASETS run at once,
        // not how many rows — rows are chunked inside a single job.
        concurrency: Number(process.env.DIRECTORY_IMPORT_CONCURRENCY || 2),
        maxAttempts: Number(process.env.DIRECTORY_IMPORT_MAX_ATTEMPTS || 3),
        backoffMs: Number(process.env.DIRECTORY_IMPORT_BACKOFF_MS || 5000),
        // Directory that uploaded/licensed source files must live under. Anything resolving
        // outside it is rejected — see importSourceService.resolveSourcePath.
        sourceDir: process.env.DIRECTORY_IMPORT_SOURCE_DIR || '/var/lib/imperialpedia/imports',
    },
    // Directory canonical/indexability settings. Defined in their own module so the pure
    // SEO rules stay loadable without this file's JWT/internal-secret guard.
    directory: require('./directoryConfig'),
    entityLinking: {
        // First-occurrence-only / one link per entity is a hard anti-spam rule
        // (see service/entityMentionDetectionService.js), not a tunable — only
        // the overall per-article cap is configurable.
        maxLinksPerArticle: Number(process.env.ENTITY_LINK_MAX_PER_ARTICLE || 15),
    },
};
