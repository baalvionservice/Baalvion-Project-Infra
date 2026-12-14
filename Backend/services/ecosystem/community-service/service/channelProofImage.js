'use strict';
// Checks the file's first bytes, so something renamed to .png is not stored as an image.
const SIGNATURES = new Map(Object.entries({
    'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
    'image/png': (b) => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    'image/webp': (b) => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP',
}));

function parseImage(value, maxBytes) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value);
    if (!m) return null;
    const bytes = Buffer.from(m[2], 'base64');
    if (!bytes.length || bytes.length > maxBytes) return null;
    const matches = SIGNATURES.get(m[1]);
    return matches && matches(bytes) ? { mime: m[1], bytes } : null;
}

module.exports = { parseImage };
