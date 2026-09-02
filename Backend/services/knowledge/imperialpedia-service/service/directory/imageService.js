'use strict';

const crypto = require('crypto');

// Image URL safety and gallery ordering.
//
// A business image URL arrives from a third party — a provider feed today, an owner upload
// later — and is rendered into a page as an <img src>. That makes it an injection surface and
// a privacy surface at once, so nothing reaches the database unvalidated.
//
// The host allow-list is not paranoia about "bad images"; it is a hard requirement of the
// deployment. The frontend ships a strict Content-Security-Policy whose `img-src` names a
// small set of origins, so an image on any other host is BLOCKED BY THE BROWSER and renders
// as a broken box. Storing such a URL would produce a page that is broken in a way no backend
// test would ever catch.

// Origins the site's CSP `img-src` actually permits. Kept in step with next.config.ts —
// adding a host here without adding it there stores URLs that will not render.
const DEFAULT_ALLOWED_HOSTS = [
    'imperialpedia.com',
    'directory.imperialpedia.com',
    'api.baalvion.com',
];

function allowedHosts() {
    const configured = (process.env.DIRECTORY_IMAGE_ALLOWED_HOSTS || '')
        .split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
    return configured.length ? configured : DEFAULT_ALLOWED_HOSTS;
}

// Raster formats only. SVG is deliberately excluded: it is an executable document, and an
// SVG rendered from a third-party host is a script-injection vector regardless of how the
// <img> tag is written.
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']);

class ImageValidationError extends Error {
    constructor(message, code = 'INVALID_IMAGE') {
        super(message);
        this.status = 422;
        this.code = code;
    }
}

/**
 * Validates an image URL for storage and rendering.
 *
 * https only — an http image on an https page is mixed content and is blocked. `javascript:`
 * and `data:` are rejected outright rather than sanitised, because there is no legitimate
 * reason for either to arrive as a business photograph.
 */
function validateUrl(rawUrl, { hosts = allowedHosts() } = {}) {
    if (!rawUrl || typeof rawUrl !== 'string') {
        throw new ImageValidationError('Image URL is required');
    }
    let parsed;
    try {
        parsed = new URL(rawUrl.trim());
    } catch {
        throw new ImageValidationError('Image URL is not a valid URL');
    }
    if (parsed.protocol !== 'https:') {
        throw new ImageValidationError('Image URL must use https', 'INSECURE_IMAGE_URL');
    }
    const host = parsed.hostname.toLowerCase();
    // Exact host or subdomain of an allowed host. Compared on labels, not by `endsWith`,
    // so "evil-imperialpedia.com" cannot pass as a subdomain of "imperialpedia.com".
    const permitted = hosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
    if (!permitted) {
        throw new ImageValidationError(
            `Image host "${host}" is not allow-listed; the site CSP would block it`,
            'IMAGE_HOST_NOT_ALLOWED',
        );
    }
    // Credentials in a URL would be stored in plain text and sent to the browser.
    if (parsed.username || parsed.password) {
        throw new ImageValidationError('Image URL must not contain credentials');
    }
    return parsed.toString();
}

/**
 * Validates a declared MIME type.
 *
 * The caller must not trust this alone — a declared type is a claim by whoever supplied the
 * file, not a fact about its bytes. When real uploads are enabled, the file's magic number
 * must be checked as well; this function is the cheap first gate, and says so.
 */
function validateMimeType(mimeType, { required = false } = {}) {
    if (!mimeType) {
        if (required) throw new ImageValidationError('Image MIME type is required');
        return null;
    }
    const normalized = String(mimeType).toLowerCase().split(';')[0].trim();
    if (!ALLOWED_MIME_TYPES.has(normalized)) {
        throw new ImageValidationError(`Unsupported image type "${normalized}"`, 'UNSUPPORTED_IMAGE_TYPE');
    }
    return normalized;
}

/** Stable identity for an image, so a re-import does not duplicate the same picture. */
function contentHashFor(url) {
    return crypto.createHash('sha256').update(String(url)).digest('hex').slice(0, 64);
}

/**
 * Who may modify an image row.
 *
 * A claimed owner may curate THEIR OWN uploads but must not delete or overwrite a provider's
 * licensed media — the provider granted us a right to display it, not a right to hand editorial
 * control of it to a third party. Admins may act on anything.
 */
function canMutate(image, { isAdmin = false, isOwner = false } = {}) {
    if (isAdmin) return true;
    if (!isOwner) return false;
    return image.source_layer === 'owner';
}

/**
 * Public gallery for a business: active images, primary first, then explicit ordering.
 *
 * `position` ties are broken by id so the gallery order is stable between requests — an
 * unstable order would make the LCP image change from one render to the next.
 */
function orderForDisplay(images = []) {
    return [...images]
        .filter((i) => i.status === 'active')
        .sort((a, b) => {
            if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
            if (a.position !== b.position) return a.position - b.position;
            return String(a.id).localeCompare(String(b.id));
        });
}

module.exports = {
    DEFAULT_ALLOWED_HOSTS,
    ALLOWED_MIME_TYPES,
    ImageValidationError,
    allowedHosts,
    validateUrl,
    validateMimeType,
    contentHashFor,
    canMutate,
    orderForDisplay,
};
