'use strict';

const config = require('../../../config/directoryConfig');

// S3-compatible storage driver: AWS S3, Cloudflare R2, MinIO, DigitalOcean Spaces — anything
// speaking the S3 API. There is deliberately no separate R2 or Spaces driver; they differ only
// by endpoint, and a driver per vendor is exactly the vendor lock-in this abstraction exists
// to avoid.
//
// The AWS SDK is LAZY-REQUIRED, following the pattern in trade-service/lib/storage/s3Provider.js:
// a deployment running the local driver must not need the SDK installed at all. The error when
// it is missing names the fix rather than surfacing a bare MODULE_NOT_FOUND.

const name = 's3';

let _sdk = null;
let _client = null;

function sdk() {
    if (_sdk) return _sdk;
    try {
        // eslint-disable-next-line global-require
        const clientS3 = require('@aws-sdk/client-s3');
        // eslint-disable-next-line global-require
        const presigner = require('@aws-sdk/s3-request-presigner');
        _sdk = { ...clientS3, getSignedUrl: presigner.getSignedUrl };
        return _sdk;
    } catch (err) {
        throw new Error(
            'The S3 storage driver requires @aws-sdk/client-s3 and @aws-sdk/s3-request-presigner. '
            + 'Install them, or set DIRECTORY_STORAGE_PROVIDER=local. Original error: ' + err.message,
        );
    }
}

function client() {
    if (_client) return _client;
    const { S3Client } = sdk();
    const { region, endpoint, forcePathStyle, accessKeyId, secretAccessKey } = config.storage.s3;
    _client = new S3Client({
        region,
        endpoint: endpoint || undefined,
        forcePathStyle: Boolean(forcePathStyle),
        // Only passed when explicitly configured; otherwise the SDK resolves them from the
        // ambient credential chain (instance/task role), which is the preferred production
        // posture — no long-lived keys in the environment at all.
        credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
    });
    return _client;
}

/**
 * Quarantine and public may be separate buckets, or one bucket with separate prefixes.
 *
 * Separate buckets are strongly preferred in production: it lets the public bucket carry a
 * public-read policy while the quarantine bucket stays entirely private, which is a boundary
 * enforced by the storage service rather than by this code being correct.
 */
function bucketFor(visibility) {
    const { bucket, quarantineBucket } = config.storage.s3;
    if (!bucket) throw new Error('DIRECTORY_S3_BUCKET is not configured');
    if (visibility === 'quarantine' && quarantineBucket) return quarantineBucket;
    return bucket;
}

// When one bucket serves both, the prefix is what separates them. Applied unconditionally so
// the layout is identical in both deployments and a key means the same thing either way.
const prefixed = (visibility, key) => `${visibility}/${key}`;

async function put(key, buffer, { visibility = 'quarantine', contentType = 'application/octet-stream' } = {}) {
    const { PutObjectCommand } = sdk();
    await client().send(new PutObjectCommand({
        Bucket: bucketFor(visibility),
        Key: prefixed(visibility, key),
        Body: buffer,
        ContentType: contentType,
        // No ACL is set. Object-level public-read ACLs are disabled by default on modern S3
        // and are the wrong mechanism regardless — public access belongs to the bucket policy
        // or the CDN in front of it, so a bug here cannot make a quarantined object readable.
    }));
    return { key, visibility, bytes: buffer.length };
}

async function get(key, { visibility = 'quarantine' } = {}) {
    const { GetObjectCommand } = sdk();
    const response = await client().send(new GetObjectCommand({
        Bucket: bucketFor(visibility), Key: prefixed(visibility, key),
    }));
    const chunks = [];
    for await (const chunk of response.Body) chunks.push(chunk);
    return Buffer.concat(chunks);
}

async function exists(key, { visibility = 'quarantine' } = {}) {
    const { HeadObjectCommand } = sdk();
    try {
        await client().send(new HeadObjectCommand({
            Bucket: bucketFor(visibility), Key: prefixed(visibility, key),
        }));
        return true;
    } catch {
        return false;
    }
}

async function remove(key, { visibility = 'quarantine' } = {}) {
    const { DeleteObjectCommand } = sdk();
    await client().send(new DeleteObjectCommand({
        Bucket: bucketFor(visibility), Key: prefixed(visibility, key),
    }));
    return true;
}

/** Server-side copy from quarantine to public — the bytes never transit this process. */
async function promote(quarantineKey, publicKey, { contentType = 'image/jpeg' } = {}) {
    const { CopyObjectCommand } = sdk();
    await client().send(new CopyObjectCommand({
        Bucket: bucketFor('public'),
        Key: prefixed('public', publicKey),
        CopySource: `${bucketFor('quarantine')}/${encodeURIComponent(prefixed('quarantine', quarantineKey))}`,
        ContentType: contentType,
        MetadataDirective: 'REPLACE',
    }));
    return { key: publicKey, visibility: 'public' };
}

function publicUrl(key) {
    const base = String(config.storage.publicBaseUrl).replace(/\/+$/, '');
    return `${base}/${key}`;
}

/**
 * Short-lived credentialed URL for a QUARANTINED object, so a moderator can view an image that
 * is not public. Expiry is deliberately short: this is for one person looking at one image,
 * not a distribution channel.
 */
async function signedUrl(key, { visibility = 'quarantine', ttlSeconds } = {}) {
    const { GetObjectCommand, getSignedUrl } = sdk();
    return getSignedUrl(
        client(),
        new GetObjectCommand({ Bucket: bucketFor(visibility), Key: prefixed(visibility, key) }),
        { expiresIn: ttlSeconds || config.storage.signedUrlTtlSeconds },
    );
}

module.exports = { name, put, get, exists, remove, promote, publicUrl, signedUrl, bucketFor, prefixed };
