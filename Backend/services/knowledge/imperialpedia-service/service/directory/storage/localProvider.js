'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const config = require('../../../config/directoryConfig');

// Filesystem storage driver — development, tests, and single-node deployments.
//
// The quarantine/public split is a DIRECTORY split here, mirroring the bucket/prefix split the
// S3 driver uses. That is what lets the same service code work on both without knowing which
// it is talking to.
//
// Path safety is the whole risk surface of a filesystem driver: a key containing `..` would
// escape the root and let an upload write anywhere the process can. Every key is therefore
// resolved and checked against the root before any file operation, and a key that escapes is
// refused rather than sanitised — silently rewriting a malicious path hides the attempt.

const name = 'local';

const ROOTS = {
    quarantine: () => path.join(config.storage.localRoot, 'quarantine'),
    public: () => path.join(config.storage.localRoot, 'public'),
};

class StorageError extends Error {
    constructor(message, code = 'STORAGE_ERROR', status = 500) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

/**
 * Resolves a key inside its visibility root, refusing anything that escapes.
 *
 * `path.resolve` collapses `..` first, so the containment check is made against the real
 * target rather than the literal string — which is what makes it a check and not a guess.
 */
function resolveKey(visibility, key) {
    const root = (ROOTS[visibility] || ROOTS.quarantine)();
    const target = path.resolve(root, key);
    const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep;
    if (target !== root && !target.startsWith(rootWithSep)) {
        throw new StorageError(`Storage key escapes its root: ${key}`, 'UNSAFE_STORAGE_KEY', 400);
    }
    return target;
}

async function put(key, buffer, { visibility = 'quarantine' } = {}) {
    const target = resolveKey(visibility, key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
    return { key, visibility, bytes: buffer.length };
}

async function get(key, { visibility = 'quarantine' } = {}) {
    return fs.readFile(resolveKey(visibility, key));
}

async function exists(key, { visibility = 'quarantine' } = {}) {
    try {
        await fs.access(resolveKey(visibility, key));
        return true;
    } catch {
        return false;
    }
}

async function remove(key, { visibility = 'quarantine' } = {}) {
    try {
        await fs.unlink(resolveKey(visibility, key));
        return true;
    } catch (err) {
        // Already gone is the desired end state, so it is a success, not an error.
        if (err.code === 'ENOENT') return false;
        throw err;
    }
}

/**
 * Promotes an object from quarantine to public.
 *
 * A COPY, never a move: the original must survive approval as the provenance record, and a
 * move would also make the operation unrepeatable if the database write that follows it fails.
 */
async function promote(quarantineKey, publicKey) {
    const buffer = await get(quarantineKey, { visibility: 'quarantine' });
    await put(publicKey, buffer, { visibility: 'public' });
    return { key: publicKey, visibility: 'public', bytes: buffer.length };
}

/** Public URL for an approved object. Must be a host the frontend CSP allows. */
function publicUrl(key) {
    const base = String(config.storage.publicBaseUrl).replace(/\/+$/, '');
    return `${base}/${key}`;
}

/**
 * The local driver cannot mint a credentialed URL, so quarantined bytes are served only
 * through the authenticated moderation endpoint. Returning null is the honest answer — a URL
 * that looked signed but was not would be worse than none.
 */
function signedUrl() {
    return null;
}

module.exports = { name, put, get, exists, remove, promote, publicUrl, signedUrl, resolveKey, StorageError };
