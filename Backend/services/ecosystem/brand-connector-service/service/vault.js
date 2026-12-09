'use strict';
// Uploaded documents are encrypted before they reach the disk. Uploads stay off until
// MEDIA_UPLOAD_DIR and a 32-byte MEDIA_UPLOAD_KEY (64 hex characters) are configured.
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');

const config = () => {
    const dir = process.env.MEDIA_UPLOAD_DIR;
    const key = process.env.MEDIA_UPLOAD_KEY || '';
    return dir && /^[0-9a-f]{64}$/i.test(key) ? { dir, key: Buffer.from(key, 'hex') } : null;
};

// The file's own first bytes decide its type, not what the sender claims.
const SIGNATURES = [
    ['application/pdf', [0x25, 0x50, 0x44, 0x46]],
    ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
    ['image/jpeg', [0xff, 0xd8, 0xff]],
];
const detectType = (buffer) => (SIGNATURES.find(([, bytes]) => bytes.every((b, i) => buffer[i] === b)) || [null])[0];

const save = async (buffer) => {
    const { dir, key } = config();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const data = Buffer.concat([cipher.update(buffer), cipher.final()]);
    const name = crypto.randomUUID();
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    await fs.writeFile(path.join(dir, name), Buffer.concat([iv, cipher.getAuthTag(), data]), { mode: 0o600 });
    return name;
};

const read = async (name) => {
    const { dir, key } = config();
    const file = await fs.readFile(path.join(dir, path.basename(name)));
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, file.subarray(0, 12));
    decipher.setAuthTag(file.subarray(12, 28));
    return Buffer.concat([decipher.update(file.subarray(28)), decipher.final()]);
};

module.exports = { enabled: () => config() !== null, detectType, save, read };
