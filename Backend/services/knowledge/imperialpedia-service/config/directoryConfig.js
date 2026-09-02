'use strict';

// Directory-specific configuration, deliberately separate from config/appConfig.js.
//
// appConfig refuses to load without JWT and internal-secret env vars — a guard that protects
// the running service and must stay. But the canonical-URL and indexability rules are pure
// functions that the sitemap generator, unit tests and any offline tool need to reach without
// standing up service credentials. Keeping their configuration here means those rules can be
// exercised in isolation without weakening that guard.

const stripTrailingSlash = (value) => String(value).replace(/\/+$/, '');

module.exports = {
    // Public identity of the directory. The backend is the single authority for canonical
    // URLs, so it has to know the origin the directory is actually served from. Defaults to
    // the subdomain the directory ships on; set these to move it without touching code.
    siteUrl: stripTrailingSlash(process.env.DIRECTORY_SITE_URL || 'https://directory.imperialpedia.com'),
    // '' when the origin serves the directory at its root.
    basePath: process.env.DIRECTORY_BASE_PATH === undefined
        ? '/directory'
        : stripTrailingSlash(process.env.DIRECTORY_BASE_PATH),

    // Quality thresholds for indexing. Configurable rather than baked in: what counts as
    // "enough to be worth a page" is an editorial decision, not a constant.
    minBusinessesForIndex: Number(process.env.DIRECTORY_MIN_BUSINESSES_FOR_INDEX || 3),
    minBusinessesWithoutCopy: Number(process.env.DIRECTORY_MIN_BUSINESSES_WITHOUT_COPY || 10),
    minBusinessCompleteness: Number(process.env.DIRECTORY_MIN_BUSINESS_COMPLETENESS || 40),

    // --- owner image uploads ---------------------------------------------------------
    //
    // Conservative production-safe defaults. Every one of these is a real cost: bytes in
    // object storage, decode time in the request path, and rows on a public page. They live
    // here rather than as constants scattered through the upload path so an operator can tune
    // them without a deploy — and so there is one place to look when an upload is refused.
    uploads: {
        // 8 MB. A modern phone photo is 2-5 MB; anything far beyond that is either a
        // misconfigured export or someone probing the limit.
        maxBytes: Number(process.env.DIRECTORY_UPLOAD_MAX_BYTES || 8 * 1024 * 1024),
        // Total images a single business may hold, across every state. Bounds storage per
        // listing and keeps a gallery a gallery.
        maxImagesPerBusiness: Number(process.env.DIRECTORY_UPLOAD_MAX_PER_BUSINESS || 20),
        // Files accepted in one request. Keeps a single request's decode work bounded —
        // decoding is CPU-bound and happens before the response.
        maxImagesPerRequest: Number(process.env.DIRECTORY_UPLOAD_MAX_PER_REQUEST || 5),
        // Pixel bounds. The lower bound rejects tracking-pixel-sized junk; the upper bound is
        // the decompression-bomb guard — a 100-megapixel PNG is small on disk and enormous in
        // memory once decoded.
        minDimension: Number(process.env.DIRECTORY_UPLOAD_MIN_DIMENSION || 200),
        maxDimension: Number(process.env.DIRECTORY_UPLOAD_MAX_DIMENSION || 8000),
        maxPixels: Number(process.env.DIRECTORY_UPLOAD_MAX_PIXELS || 40_000_000),
        // Longest edge of the published derivative, and its thumbnail.
        publicMaxDimension: Number(process.env.DIRECTORY_UPLOAD_PUBLIC_MAX_DIMENSION || 1600),
        publicQuality: Number(process.env.DIRECTORY_UPLOAD_PUBLIC_QUALITY || 82),
    },

    // --- storage ----------------------------------------------------------------------
    storage: {
        // 'local' | 's3'. Local is for development and tests; S3 covers AWS S3, Cloudflare R2,
        // MinIO and any S3-compatible endpoint, which is why there is no separate R2 driver.
        provider: process.env.DIRECTORY_STORAGE_PROVIDER || 'local',
        // Filesystem root for the local driver. Two subtrees live under it: quarantine/ and
        // public/ — see service/directory/storage/.
        localRoot: process.env.DIRECTORY_STORAGE_LOCAL_ROOT || '/var/lib/imperialpedia/directory-images',
        s3: {
            bucket: process.env.DIRECTORY_S3_BUCKET || null,
            // Separate bucket for quarantine when configured. Falls back to the same bucket
            // under a quarantine/ prefix, which is why the prefix separation is not optional.
            quarantineBucket: process.env.DIRECTORY_S3_QUARANTINE_BUCKET || null,
            region: process.env.DIRECTORY_S3_REGION || process.env.AWS_REGION || 'us-east-1',
            endpoint: process.env.DIRECTORY_S3_ENDPOINT || null,
            forcePathStyle: process.env.DIRECTORY_S3_FORCE_PATH_STYLE === 'true',
            // Credentials are read from the environment only, never from a request or a file
            // in the repo. Unset means "use the ambient AWS credential chain" (instance role).
            accessKeyId: process.env.DIRECTORY_S3_ACCESS_KEY_ID || null,
            secretAccessKey: process.env.DIRECTORY_S3_SECRET_ACCESS_KEY || null,
        },
        // Public origin that serves approved images. MUST be a host the frontend CSP's
        // `img-src` allows, or the browser blocks every image it emits.
        publicBaseUrl: process.env.DIRECTORY_IMAGE_PUBLIC_BASE_URL || 'https://api.baalvion.com/directory-images',
        // Lifetime of a signed URL for a quarantined object. Short: these are for a moderator
        // looking at one image, not for distribution.
        signedUrlTtlSeconds: Number(process.env.DIRECTORY_SIGNED_URL_TTL_SECONDS || 300),
    },

    // --- claim verification delivery ---------------------------------------------------
    verification: {
        // 'fake' | 'email' | 'sms'. 'fake' records what WOULD have been sent and is the only
        // safe default — a missing configuration must never silently become a real send, and
        // must never claim a message was delivered when it was not.
        provider: process.env.DIRECTORY_VERIFICATION_PROVIDER || 'fake',
        // Numeric code length. Six digits with the attempt and rate limits below is the
        // standard trade-off; length alone is not what makes this safe.
        codeLength: Number(process.env.DIRECTORY_VERIFICATION_CODE_LENGTH || 6),
        ttlSeconds: Number(process.env.DIRECTORY_VERIFICATION_TTL_SECONDS || 15 * 60),
        // Wrong guesses before the challenge is burned. Low, because the code space is small.
        maxAttempts: Number(process.env.DIRECTORY_VERIFICATION_MAX_ATTEMPTS || 5),
        // Seconds between sends on one claim — stops a retrying frontend becoming a message
        // flood, and stops a resend button becoming an SMS bill.
        resendCooldownSeconds: Number(process.env.DIRECTORY_VERIFICATION_RESEND_COOLDOWN || 60),
        maxSendsPerClaim: Number(process.env.DIRECTORY_VERIFICATION_MAX_SENDS || 5),
        maxSendsWindowSeconds: Number(process.env.DIRECTORY_VERIFICATION_SEND_WINDOW || 60 * 60),
        // From address for verification email. No credentials here — @baalvion/email resolves
        // those from the platform's own SES configuration.
        emailFrom: process.env.DIRECTORY_VERIFICATION_EMAIL_FROM || null,
    },

    // How long a generated sitemap shard/index may be reused. Sitemaps are the one surface
    // that must never run a full table scan per request.
    sitemapCacheSeconds: Number(process.env.DIRECTORY_SITEMAP_CACHE_SECONDS || 900),
};
