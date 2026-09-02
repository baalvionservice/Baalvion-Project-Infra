'use strict';

const crypto = require('node:crypto');
const config = require('../../../config/directoryConfig');

// Provider-agnostic image storage.
//
// Business logic calls THIS module, never a driver directly. Every driver implements the same
// small surface, so adding Vercel Blob or GCS later is a new file plus a registry entry — not
// a change to the upload path, the moderation path, or anything that reads an image.
//
//   put(key, buffer, { visibility, contentType })
//   get(key, { visibility })
//   exists(key, { visibility })
//   remove(key, { visibility })
//   promote(quarantineKey, publicKey, { contentType })
//   publicUrl(key)
//   signedUrl(key, { visibility, ttlSeconds })
//
// `visibility` is 'quarantine' or 'public'. It is a first-class argument rather than something
// encoded in the key, so no caller can accidentally write an unmoderated file into the public
// subtree by constructing a string.

const DRIVERS = {
    local: () => require('./localProvider'),
    s3: () => require('./s3Provider'),
};

let _driver = null;

/** The configured driver. Fails loudly on an unknown name rather than falling back. */
function driver() {
    if (_driver) return _driver;
    const configured = config.storage.provider;
    const factory = DRIVERS[configured];
    if (!factory) {
        throw new Error(
            `Unknown DIRECTORY_STORAGE_PROVIDER "${configured}". Known drivers: ${Object.keys(DRIVERS).join(', ')}`,
        );
    }
    _driver = factory();
    return _driver;
}

/** Test seam — lets a suite substitute an in-memory driver without touching the environment. */
function setDriver(next) {
    _driver = next;
}
function resetDriver() {
    _driver = null;
}

/**
 * Builds the storage key for one image.
 *
 * The key is GENERATED, never derived from anything the user supplied. A user-controlled
 * filename in a storage path is a traversal (`../../`) or an overwrite of someone else's
 * object; a random id has neither property. The business id is included so an operator can
 * see what an object belongs to, and so a whole listing's media can be located or removed.
 *
 *   business/{businessId}/images/{imageId}/original
 *   business/{businessId}/images/{imageId}/public.jpg
 *   business/{businessId}/images/{imageId}/thumb.jpg
 */
function keyFor(businessId, imageId, variant) {
    const safeVariant = { original: 'original', public: 'public.jpg', thumbnail: 'thumb.jpg' }[variant];
    if (!safeVariant) throw new Error(`Unknown image variant "${variant}"`);
    return `business/${businessId}/images/${imageId}/${safeVariant}`;
}

/** Opaque id for a new image. Used in the storage key and as the database primary key. */
function newImageId() {
    return crypto.randomUUID();
}

const put = (key, buffer, opts) => driver().put(key, buffer, opts);
const get = (key, opts) => driver().get(key, opts);
const exists = (key, opts) => driver().exists(key, opts);
const remove = (key, opts) => driver().remove(key, opts);
const promote = (quarantineKey, publicKey, opts) => driver().promote(quarantineKey, publicKey, opts);
const publicUrl = (key) => driver().publicUrl(key);
const signedUrl = (key, opts) => driver().signedUrl(key, opts);
const providerName = () => driver().name;

module.exports = {
    DRIVERS, driver, setDriver, resetDriver, providerName,
    keyFor, newImageId,
    put, get, exists, remove, promote, publicUrl, signedUrl,
};
