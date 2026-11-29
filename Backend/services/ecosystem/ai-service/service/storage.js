'use strict';
const crypto = require('node:crypto');
const { createReadStream } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const config = require('../config/appConfig');

const cfg = config.storage;
let s3 = null;

function client() {
    if (s3) return s3;
    const { S3Client } = require('@aws-sdk/client-s3');
    s3 = new S3Client({
        region: cfg.region,
        endpoint: cfg.endpoint || undefined,
        forcePathStyle: cfg.forcePathStyle,
        credentials: cfg.accessKeyId ? { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } : undefined,
    });
    return s3;
}

const localPath = (key) => {
    const root = path.resolve(cfg.localDir);
    const p = path.resolve(root, key);
    if (!p.startsWith(root + path.sep)) throw new Error('storage key escapes root');
    return p;
};

async function put(key, body, contentType) {
    if (cfg.driver === 's3') {
        const { PutObjectCommand } = require('@aws-sdk/client-s3');
        await client().send(new PutObjectCommand({ Bucket: cfg.bucket, Key: key, Body: body, ContentType: contentType }));
        return;
    }
    const p = localPath(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, body);
}

// For files already on disk, so a large video never has to fit in memory.
async function putFile(key, file, contentType, size) {
    if (cfg.driver === 's3') {
        const { PutObjectCommand } = require('@aws-sdk/client-s3');
        await client().send(new PutObjectCommand({ Bucket: cfg.bucket, Key: key, Body: createReadStream(file), ContentType: contentType, ContentLength: size }));
        return;
    }
    const p = localPath(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.copyFile(file, p);
}

async function copy(fromKey, toKey) {
    if (cfg.driver === 's3') {
        const { CopyObjectCommand } = require('@aws-sdk/client-s3');
        await client().send(new CopyObjectCommand({ Bucket: cfg.bucket, CopySource: `${cfg.bucket}/${fromKey}`, Key: toKey }));
        return;
    }
    const p = localPath(toKey);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.copyFile(localPath(fromKey), p);
}

// Missing objects are not an error: erasure is retried, and a second pass must succeed.
async function remove(key) {
    if (cfg.driver === 's3') {
        const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
        await client().send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key }));
        return;
    }
    await fs.unlink(localPath(key)).catch((err) => { if (err.code !== 'ENOENT') throw err; });
}

async function read(key) {
    if (cfg.driver === 's3') {
        const { GetObjectCommand } = require('@aws-sdk/client-s3');
        const out = await client().send(new GetObjectCommand({ Bucket: cfg.bucket, Key: key }));
        return Buffer.from(await out.Body.transformToByteArray());
    }
    return fs.readFile(localPath(key));
}

// Local driver: links are HMAC-signed tokens served by GET /v1/files/:token.
const signingKey = () => crypto.createHash('sha256').update(`storage:${config.secretsKey || 'dev-only-key'}`).digest();

function signLocal(key, ttlSec, filename) {
    const payload = Buffer.from(JSON.stringify({ k: key, e: Math.floor(Date.now() / 1000) + ttlSec, f: filename || null })).toString('base64url');
    const sig = crypto.createHmac('sha256', signingKey()).update(payload).digest('base64url');
    return `${payload}.${sig}`;
}

function verifyLocal(token) {
    const [payload, sig] = String(token).split('.');
    if (!payload || !sig) return null;
    const expected = crypto.createHmac('sha256', signingKey()).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (data.e < Date.now() / 1000) return null;
    return { key: data.k, filename: data.f };
}

async function signedUrl(key, { ttlSec = cfg.signedUrlTtlSec, filename } = {}) {
    if (cfg.driver === 's3') {
        const { GetObjectCommand } = require('@aws-sdk/client-s3');
        const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
        return getSignedUrl(client(), new GetObjectCommand({
            Bucket: cfg.bucket,
            Key: key,
            ...(filename ? { ResponseContentDisposition: `attachment; filename="${filename.replace(/[^\w.-]/g, '_')}"` } : {}),
        }), { expiresIn: ttlSec });
    }
    return `${config.publicUrl}/v1/files/${signLocal(key, ttlSec, filename)}`;
}

// A URL the provider can fetch the input from. S3 presigns; a local disk is invisible to fal,
// so small inputs travel inline as a data URI.
async function providerUrl(key, contentType) {
    if (cfg.driver === 's3') return signedUrl(key, { ttlSec: 3600 });
    const buf = await read(key);
    return `data:${contentType};base64,${buf.toString('base64')}`;
}

// Copy a provider output into our storage. Provider URLs expire, so nothing is served from them
// after the job completes. Only the hosts that provider's adapter lists are ever fetched, and
// any credential header goes to those hosts alone (redirects are refused).
async function fetchToFile(url, file, { allowHost, headers = {}, maxBytes = cfg.maxOutputBytes } = {}) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !allowHost || !allowHost(u.hostname)) throw new Error(`refusing to fetch output from ${u.hostname}`);
    const res = await fetch(u, { headers, redirect: 'error', signal: AbortSignal.timeout(120_000) });
    if (!res.ok) throw new Error(`output fetch ${res.status}`);
    const declared = Number(res.headers.get('content-length') || 0);
    if (declared > maxBytes) throw new Error('output too large');
    const handle = await fs.open(file, 'w');
    let total = 0;
    try {
        for await (const chunk of res.body) {
            total += chunk.length;
            if (total > maxBytes) throw new Error('output too large');
            await handle.write(chunk);
        }
    } finally {
        await handle.close();
    }
    return total;
}

module.exports = { put, putFile, copy, localPath, read, remove, signedUrl, providerUrl, verifyLocal, fetchToFile, driver: cfg.driver };
