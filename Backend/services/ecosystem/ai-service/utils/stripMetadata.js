'use strict';
// Removes the metadata a camera writes into a photo (above all GPS position) before the file is
// kept or sent to a provider. Pixels are not re-encoded. JPEG orientation is kept, or sideways
// phone photos would be shown sideways. Anything we cannot parse is returned untouched and
// reported as not stripped.

function jpegOrientation(exif) {
    try {
        const tiff = exif.subarray(6);
        const le = tiff.toString('latin1', 0, 2) === 'II';
        const u16 = (o) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
        const u32 = (o) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
        const ifd = u32(4);
        for (let i = 0; i < u16(ifd); i += 1) {
            const entry = ifd + 2 + i * 12;
            if (u16(entry) === 0x0112) return u16(entry + 8);
        }
    } catch { /* malformed EXIF carries no orientation we can trust */ }
    return null;
}

// A complete APP1 segment holding only the orientation tag.
function orientationSegment(value) {
    const tiff = Buffer.alloc(26);
    tiff.write('II', 0, 'latin1');
    tiff.writeUInt16LE(42, 2);
    tiff.writeUInt32LE(8, 4);
    tiff.writeUInt16LE(1, 8);
    tiff.writeUInt16LE(0x0112, 10);
    tiff.writeUInt16LE(3, 12);
    tiff.writeUInt32LE(1, 14);
    tiff.writeUInt16LE(value, 18);
    const payload = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
    const head = Buffer.from([0xff, 0xe1, 0, 0]);
    head.writeUInt16BE(payload.length + 2, 2);
    return Buffer.concat([head, payload]);
}

function jpeg(buf) {
    const keep = [buf.subarray(0, 2)];
    let orientation = null;
    let i = 2;
    while (i + 4 <= buf.length) {
        if (buf[i] !== 0xff) return null;
        const marker = buf[i + 1];
        // Fill bytes and markers without a length.
        if (marker === 0xff) { i += 1; continue; }
        // Start of scan: the rest is image data.
        if (marker === 0xda) {
            if (orientation && orientation !== 1) keep.splice(1, 0, orientationSegment(orientation));
            keep.push(buf.subarray(i));
            return Buffer.concat(keep);
        }
        const length = buf.readUInt16BE(i + 2);
        if (length < 2 || i + 2 + length > buf.length) return null;
        const segment = buf.subarray(i, i + 2 + length);
        // APP1 (EXIF, XMP), APP13 (IPTC) and comments are dropped.
        if (marker === 0xe1 && segment.toString('latin1', 4, 10) === 'Exif\0\0') orientation = jpegOrientation(segment.subarray(4));
        if (![0xe1, 0xed, 0xfe].includes(marker)) keep.push(segment);
        i += 2 + length;
    }
    return null;
}

const PNG_DROP = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

function png(buf) {
    const keep = [buf.subarray(0, 8)];
    let i = 8;
    while (i + 12 <= buf.length) {
        const length = buf.readUInt32BE(i);
        const type = buf.toString('latin1', i + 4, i + 8);
        const end = i + 12 + length;
        if (end > buf.length) return null;
        if (!PNG_DROP.has(type)) keep.push(buf.subarray(i, end));
        i = end;
        if (type === 'IEND') return Buffer.concat(keep);
    }
    return null;
}

function webp(buf) {
    const chunks = [];
    let i = 12;
    while (i + 8 <= buf.length) {
        const type = buf.toString('latin1', i, i + 4);
        const length = buf.readUInt32LE(i + 4);
        const end = i + 8 + length + (length % 2);
        if (i + 8 + length > buf.length) return null;
        if (type !== 'EXIF' && type !== 'XMP ') {
            const chunk = Buffer.from(buf.subarray(i, Math.min(end, buf.length)));
            // VP8X flags: bit 3 says EXIF is present, bit 2 XMP.
            if (type === 'VP8X') chunk[8] &= ~0x0c;
            chunks.push(chunk);
        }
        i = end;
    }
    const body = Buffer.concat([Buffer.from('WEBP', 'latin1'), ...chunks]);
    const head = Buffer.alloc(8);
    head.write('RIFF', 0, 'latin1');
    head.writeUInt32LE(body.length, 4);
    return Buffer.concat([head, body]);
}

const BY_TYPE = { 'image/jpeg': jpeg, 'image/png': png, 'image/webp': webp };

function stripMetadata(buf, type) {
    const fn = BY_TYPE[type];
    if (!fn) return { buffer: buf, stripped: false };
    try {
        const out = fn(buf);
        return out ? { buffer: out, stripped: true } : { buffer: buf, stripped: false };
    } catch {
        return { buffer: buf, stripped: false };
    }
}

module.exports = { stripMetadata };
