'use strict';
// Files people give us: received to disk, identified from their bytes, scrubbed, scanned, stored
// privately, and removed on request or when they expire.
const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const db = require('../db/pool');
const config = require('../config/appConfig');
const storage = require('./storage');
const scanner = require('./scanner');
const deletions = require('./deletions');
const moderation = require('./moderation');
const { sniff, imageSize } = require('../utils/media');
const { stripMetadata } = require('../utils/stripMetadata');
const { badRequest, notFound, AppError } = require('../utils/errors');

const UPLOADABLE = new Set(['image', 'audio', 'video']);
const MB = 1024 * 1024;
const tooBig = (limit) => new AppError('TOO_LARGE', `That file is over the ${Math.floor(limit / MB)} MB limit.`, 413);

// The request body goes straight to a temporary file, counted as it arrives.
async function receive(req) {
    const limit = Math.max(...Object.values(config.storage.maxBytes));
    if (Number(req.headers['content-length'] || 0) > limit) throw tooBig(limit);
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ai-upload-'));
    const file = path.join(dir, 'body');
    const hash = crypto.createHash('sha256');
    let size = 0;
    const meter = new Transform({
        transform(chunk, _enc, done) {
            size += chunk.length;
            if (size > limit) return done(tooBig(limit));
            hash.update(chunk);
            return done(null, chunk);
        },
    });
    try {
        await pipeline(req, meter, fs.createWriteStream(file));
    } catch (err) {
        await fsp.rm(dir, { recursive: true, force: true });
        throw err;
    }
    return { dir, file, size, sha256: hash.digest('hex') };
}

async function head(file, bytes = 4096) {
    const handle = await fsp.open(file, 'r');
    try {
        const buf = Buffer.alloc(bytes);
        const { bytesRead } = await handle.read(buf, 0, bytes, 0);
        return buf.subarray(0, bytesRead);
    } finally {
        await handle.close();
    }
}

const cleanName = (raw) => {
    if (!raw) return null;
    let name = String(raw);
    try { name = decodeURIComponent(name); } catch { /* keep as sent */ }
    return name.replace(/[^\w .()-]/g, '').slice(0, 120) || null;
};

const present = async (r) => ({
    id: r.id, kind: r.kind, contentType: r.content_type, bytes: r.bytes, width: r.width, height: r.height,
    name: r.original_name, title: r.title || null, source: r.source, scanStatus: r.scan_status,
    metadataStripped: r.metadata_stripped, expiresAt: r.expires_at, createdAt: r.created_at,
    url: await storage.signedUrl(r.storage_key),
});

// Serialised per user, so parallel uploads cannot all pass the same allowance check.
async function insertWithinAllowance(userId, row) {
    return db.tx(async (c) => {
        await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`upload:${userId}`]);
        const { rows: [u] } = await c.query(
            `SELECT COALESCE(SUM(bytes) FILTER (WHERE created_at > now() - interval '30 days'), 0)::bigint AS recent,
                    COALESCE(SUM(bytes) FILTER (WHERE deleted_at IS NULL), 0)::bigint AS stored
             FROM uploads WHERE user_id = $1`,
            [userId],
        );
        if (u.recent + row.bytes > config.limits.uploadBytesPer30Days) {
            throw new AppError('STORAGE_QUOTA', 'You have reached your upload allowance for the last 30 days.', 413);
        }
        if (u.stored + row.bytes > config.limits.storedBytesPerUser) {
            throw new AppError('STORAGE_FULL', 'Your file storage is full. Delete some files and try again.', 413);
        }
        const keys = Object.keys(row);
        const { rows: [saved] } = await c.query(
            `INSERT INTO uploads (user_id, ${keys.join(', ')}) VALUES ($1, ${keys.map((_, i) => `$${i + 2}`).join(', ')}) RETURNING *`,
            [userId, ...keys.map((k) => row[k])],
        );
        return saved;
    });
}

// `extra` lets a caller place the file (workspace, folder, brand) in the same insert.
async function store(userId, received, { name = null, source = 'web', expiresInSec = null, extra = {} } = {}) {
    try {
        if (!received.size) throw badRequest('The file is empty.');
        const kind = sniff(await head(received.file));
        if (!kind || !UPLOADABLE.has(kind.kind)) {
            throw badRequest('Upload a PNG, JPEG or WebP image; an MP4, MOV or WebM video; or an MP3, WAV, OGG or M4A audio file.');
        }
        const limit = config.storage.maxBytes[kind.kind];
        if (received.size > limit) throw tooBig(limit);
        await moderation.assertNotBlocked(received.sha256);

        let { size, sha256 } = received;
        let stripped = false;
        let dims = null;
        if (kind.kind === 'image') {
            const original = await fsp.readFile(received.file);
            dims = imageSize(original, kind.type);
            if (!dims || dims.width < 64 || dims.height < 64 || dims.width > 8192 || dims.height > 8192) {
                throw badRequest('Images must be between 64 and 8192 pixels on each side.');
            }
            const clean = stripMetadata(original, kind.type);
            stripped = clean.stripped;
            if (stripped) {
                await fsp.writeFile(received.file, clean.buffer);
                size = clean.buffer.length;
                sha256 = crypto.createHash('sha256').update(clean.buffer).digest('hex');
                await moderation.assertNotBlocked(sha256);
            }
        }

        if (kind.kind === 'image') await require('./classifier').image(await fsp.readFile(received.file), kind.type);

        const verdict = await scanner.scan(received.file);
        if (verdict.status === 'infected') {
            console.warn(JSON.stringify({ evt: 'upload.malware_refused', userId, signature: verdict.detail }));
            throw new AppError('MALWARE_DETECTED', 'That file was refused by the malware scanner.', 400);
        }
        if (verdict.status === 'error') console.error(JSON.stringify({ evt: 'upload.scan_failed', detail: verdict.detail }));
        if (scanner.settings().required && verdict.status !== 'clean') {
            throw new AppError('SCAN_UNAVAILABLE', 'Files cannot be checked right now. Please try again shortly.', 503);
        }

        const key = `uploads/${userId}/${crypto.randomUUID()}.${kind.ext}`;
        await storage.putFile(key, received.file, kind.type, size);
        try {
            const row = await insertWithinAllowance(userId, {
                storage_key: key, content_type: kind.type, bytes: size, sha256, kind: kind.kind,
                width: dims?.width || null, height: dims?.height || null, original_name: cleanName(name), source,
                expires_at: expiresInSec ? new Date(Date.now() + expiresInSec * 1000) : null,
                scan_status: verdict.status === 'clean' ? 'clean' : verdict.status === 'error' ? 'error' : 'not_scanned',
                metadata_stripped: stripped, ...extra,
            });
            return present(row);
        } catch (err) {
            await storage.remove(key).catch(() => {});
            throw err;
        }
    } finally {
        await fsp.rm(received.dir, { recursive: true, force: true });
    }
}

const upload = async (userId, req, options) => store(userId, await receive(req), { name: req.get('X-Filename'), ...options });

const LIVE = 'deleted_at IS NULL AND (expires_at IS NULL OR expires_at > now())';

async function list(userId, { kind = null, limit = 50, before = null } = {}) {
    const { rows } = await db.query(
        `SELECT * FROM uploads WHERE user_id = $1 AND workspace_id IS NULL AND ${LIVE} AND ($2::text IS NULL OR kind = $2) AND ($4::timestamptz IS NULL OR created_at < $4)
         ORDER BY created_at DESC LIMIT $3`,
        [userId, kind, limit, before],
    );
    return Promise.all(rows.map(present));
}

async function owned(userId, id) {
    const { rows: [row] } = await db.query(`SELECT * FROM uploads WHERE id = $1 AND user_id = $2 AND workspace_id IS NULL AND ${LIVE}`, [id, userId]);
    if (!row) throw notFound('File not found.');
    return row;
}

const get = async (userId, id) => present(await owned(userId, id));

// Marks the row gone and queues the bytes. Returns the key, for the caller to remove once its
// transaction has committed.
async function discard(client, id) {
    const { rows: [row] } = await client.query('UPDATE uploads SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING storage_key', [id]);
    if (row) await deletions.queue(client, row.storage_key);
    return row?.storage_key || null;
}

async function remove(userId, id) {
    await owned(userId, id);
    await deletions.now([await db.tx((c) => discard(c, id))]);
}

async function expireDue(limit = 200) {
    const keys = await db.tx(async (c) => {
        const { rows } = await c.query('SELECT id FROM uploads WHERE expires_at <= now() AND deleted_at IS NULL LIMIT $1 FOR UPDATE SKIP LOCKED', [limit]);
        const gone = [];
        for (const r of rows) gone.push(await discard(c, r.id));
        return gone;
    });
    await deletions.now(keys);
    return keys.length;
}

async function usage(userId) {
    const { rows: [u] } = await db.query(
        `SELECT COALESCE(SUM(bytes) FILTER (WHERE deleted_at IS NULL), 0)::bigint AS stored,
                COALESCE(SUM(bytes) FILTER (WHERE created_at > now() - interval '30 days'), 0)::bigint AS recent
         FROM uploads WHERE user_id = $1`,
        [userId],
    );
    return { storedBytes: u.stored, storedLimitBytes: config.limits.storedBytesPerUser, last30DaysBytes: u.recent, last30DaysLimitBytes: config.limits.uploadBytesPer30Days };
}

module.exports = { receive, store, upload, list, get, remove, discard, expireDue, usage, present };
