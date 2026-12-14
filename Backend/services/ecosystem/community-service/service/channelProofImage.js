'use strict';
// Checks the file's first bytes, so something renamed to .png is not stored as an image.
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// The type comes from the file itself; the type the sender claimed only has to agree with it.
function detect(b) {
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b.subarray(0, 8).equals(PNG)) return 'image/png';
    if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
    return null;
}

function parseImage(value, maxBytes) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value);
    if (!m) return null;
    const bytes = Buffer.from(m[2], 'base64');
    if (!bytes.length || bytes.length > maxBytes) return null;
    const mime = detect(bytes);
    return mime === m[1] ? { mime, bytes } : null;
}

module.exports = { parseImage };
