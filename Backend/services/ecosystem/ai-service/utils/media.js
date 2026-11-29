'use strict';
// Identify a file from its bytes. The declared Content-Type is never trusted.

function sniff(buf) {
    if (buf.length < 12) return null;
    const ascii = (start, end) => buf.toString('latin1', start, end);
    if (buf[0] === 0x89 && ascii(1, 4) === 'PNG') return { kind: 'image', type: 'image/png', ext: 'png' };
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { kind: 'image', type: 'image/jpeg', ext: 'jpg' };
    if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { kind: 'image', type: 'image/webp', ext: 'webp' };
    if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return { kind: 'audio', type: 'audio/wav', ext: 'wav' };
    if (ascii(0, 4) === 'OggS') return { kind: 'audio', type: 'audio/ogg', ext: 'ogg' };
    if (ascii(0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return { kind: 'audio', type: 'audio/mpeg', ext: 'mp3' };
    // EBML header naming a WebM document.
    if (buf.readUInt32BE(0) === 0x1a45dfa3 && buf.includes('webm', 0, 'latin1')) return { kind: 'video', type: 'video/webm', ext: 'webm' };
    if (ascii(4, 8) === 'ftyp') {
        const brand = ascii(8, 12);
        if (/^M4A /.test(brand)) return { kind: 'audio', type: 'audio/mp4', ext: 'm4a' };
        if (brand === 'qt  ') return { kind: 'video', type: 'video/quicktime', ext: 'mov' };
        return { kind: 'video', type: 'video/mp4', ext: 'mp4' };
    }
    if (ascii(0, 4) === 'glTF') return { kind: 'model3d', type: 'model/gltf-binary', ext: 'glb' };
    return null;
}

function pngSize(b) {
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

function jpegSize(b) {
    let i = 2;
    while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i += 1; continue; }
        const marker = b[i + 1];
        const len = b.readUInt16BE(i + 2);
        // SOF0..SOF15 except DHT(C4), JPG(C8), DAC(CC)
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
            return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
        }
        i += 2 + len;
    }
    return null;
}

function webpSize(b) {
    const chunk = b.toString('latin1', 12, 16);
    if (chunk === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (chunk === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') {
        const bits = b.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    return null;
}

function imageSize(buf, type) {
    try {
        if (type === 'image/png') return pngSize(buf);
        if (type === 'image/jpeg') return jpegSize(buf);
        if (type === 'image/webp') return webpSize(buf);
    } catch {
        return null;
    }
    return null;
}

module.exports = { sniff, imageSize };
