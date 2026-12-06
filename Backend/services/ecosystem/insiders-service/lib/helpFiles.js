'use strict';
/**
 * Private pitch material sent with a help request: what may be uploaded, where it lives, and how
 * a team member gets to it.
 *
 * Anyone can upload, so nothing about a file is trusted:
 *   - the type is read from the file's own bytes, never from its name or the browser's claim;
 *   - only PDF, modern Office files (no macros) and MP4/MOV/WebM video are accepted;
 *   - files sit on a volume outside any web root and are only served through a link signed by
 *     the server that expires within minutes, always as a download, never rendered inline.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MB = 1024 * 1024;
const LIMITS = {
    document: { maxBytes: 20 * MB, perRequest: 5 },
    // Cloudflare refuses request bodies over 100 MB on this plan, so a video upload must stay
    // below that; anything longer is shared as a link instead.
    video: { maxBytes: 90 * MB, perRequest: 1 },
};
const STAGED_TTL_MS = 24 * 3600 * 1000;
const LINK_TTL_S = 300;

const root = () => process.env.HELP_FILES_DIR || path.join(process.cwd(), 'private-uploads', 'help-requests');
const tmpDir = () => path.join(root(), 'tmp');
const TMP_NAME_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Path of an upload's temporary file: only our own UUID names, only inside the tmp folder. */
function tmpPath(name) {
    if (!TMP_NAME_RE.test(String(name))) throw new Error('unexpected temporary file name');
    const dir = path.resolve(tmpDir());
    const full = path.resolve(dir, String(name));
    if (!full.startsWith(dir + path.sep)) throw new Error('temporary file outside its folder');
    return full;
}

const TYPES = {
    pdf: { kind: 'document', ext: 'pdf', mime: 'application/pdf' },
    docx: { kind: 'document', ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
    pptx: { kind: 'document', ext: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
    xlsx: { kind: 'document', ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    mp4: { kind: 'video', ext: 'mp4', mime: 'video/mp4' },
    mov: { kind: 'video', ext: 'mov', mime: 'video/quicktime' },
    webm: { kind: 'video', ext: 'webm', mime: 'video/webm' },
};

function readEdges(file) {
    const fd = fs.openSync(file, 'r');
    try {
        const size = fs.fstatSync(fd).size;
        const head = Buffer.alloc(Math.min(4096, size));
        fs.readSync(fd, head, 0, head.length, 0);
        // A zip's directory of file names sits at its end; 256 KB covers any real Office file.
        const tailLen = Math.min(256 * 1024, size);
        const tail = Buffer.alloc(tailLen);
        fs.readSync(fd, tail, 0, tailLen, size - tailLen);
        return { head, tail, size };
    } finally {
        fs.closeSync(fd);
    }
}

/**
 * What the file really is, from its bytes: a TYPES entry, or { reason } when refused.
 * Office files are zips; their part names say which application made them, and a vbaProject
 * part means macros, which are refused outright.
 */
function sniff(file) {
    const { head, tail } = readEdges(file);
    if (head.length >= 5 && head.subarray(0, 5).toString('latin1') === '%PDF-') return TYPES.pdf;
    if (head.length >= 4 && head.readUInt32BE(0) === 0x504b0304) {
        const names = tail.toString('latin1');
        if (/vbaProject\.bin/i.test(names)) return { reason: 'Files with macros are not accepted. Please save it as a normal .pptx, .docx or .xlsx, or as PDF.' };
        if (names.includes('ppt/')) return TYPES.pptx;
        if (names.includes('word/')) return TYPES.docx;
        if (names.includes('xl/')) return TYPES.xlsx;
        return { reason: 'This zip file is not a PowerPoint, Word or Excel document.' };
    }
    if (head.length >= 12 && head.subarray(4, 8).toString('latin1') === 'ftyp') {
        return head.subarray(8, 12).toString('latin1') === 'qt  ' ? TYPES.mov : TYPES.mp4;
    }
    if (head.length >= 4 && head.readUInt32BE(0) === 0x1a45dfa3) return TYPES.webm;
    if (head.length >= 8 && head.readUInt32BE(0) === 0xd0cf11e0) {
        return { reason: 'Old Office formats (.ppt, .doc, .xls) are not accepted. Please save as .pptx, .docx, .xlsx or PDF.' };
    }
    return { reason: 'Only PDF, PowerPoint (.pptx), Word (.docx), Excel (.xlsx) and MP4, MOV or WebM video are accepted.' };
}

// A name for display and for the download header: no path, no control or quote characters.
function safeName(name, ext) {
    const base = path.basename(String(name || 'file')).replace(/[\u0000-\u001f\u007f"\\/<>:*?|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'file';
    return base.toLowerCase().endsWith(`.${ext}`) ? base : `${base}.${ext}`;
}

// Signing key derived from the service's existing secret, kept separate by purpose.
const key = () => crypto.createHmac('sha256', process.env.JWT_ACCESS_SECRET || 'insiders-dev-only').update('help-request-files').digest();
const hmac = (data) => crypto.createHmac('sha256', key()).update(data).digest('base64url');
const sameSig = (a, b) => {
    const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Proof that the visitor who staged an upload may attach it. */
const uploadToken = (fileId) => hmac(`upload:${fileId}`);
const validUploadToken = (fileId, token) => sameSig(uploadToken(fileId), token);

/** A download link for one file, valid for LINK_TTL_S seconds. */
function signedLink(fileId, now = Date.now()) {
    const exp = Math.floor(now / 1000) + LINK_TTL_S;
    return `/insiders-api/v1/public/help-files/${fileId}?exp=${exp}&sig=${hmac(`download:${fileId}:${exp}`)}`;
}
function validLink(fileId, exp, sig, now = Date.now()) {
    const e = Number(exp);
    if (!Number.isInteger(e) || e < Math.floor(now / 1000)) return false;
    return sameSig(hmac(`download:${fileId}:${e}`), sig);
}

function sha256File(file) {
    return new Promise((resolve, reject) => {
        const h = crypto.createHash('sha256');
        fs.createReadStream(file).on('data', (d) => h.update(d)).on('error', reject).on('end', () => resolve(h.digest('hex')));
    });
}

// Space guard: never let uploads fill the server's disk.
function freeBytes(dir) {
    try { const s = fs.statfsSync(dir); return s.bavail * s.bsize; } catch { return Infinity; }
}

module.exports = { LIMITS, STAGED_TTL_MS, LINK_TTL_S, TYPES, root, tmpDir, tmpPath, sniff, safeName, uploadToken, validUploadToken, signedLink, validLink, sha256File, freeBytes, MB };
