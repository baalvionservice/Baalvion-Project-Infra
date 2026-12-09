'use strict';
const crypto = require('node:crypto');
const config = require('../config/appConfig');
const { AppError } = require('./errors');

function key() {
    if (!/^[0-9a-f]{64}$/i.test(config.dataKey)) {
        throw new AppError('NOT_CONFIGURED', 'AI_SALES_DATA_KEY is not set, so sensitive numbers cannot be stored.', 503);
    }
    return Buffer.from(config.dataKey, 'hex');
}

// `context` binds a value to its owner: ciphertext copied onto another row will not open.
function encrypt(plain, context) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
    cipher.setAAD(Buffer.from(context));
    const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

function decrypt(token, context) {
    const [version, iv, tag, body] = token.split('.');
    if (version !== 'v1') throw new Error('unknown secret format');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(context));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
}

module.exports = { encrypt, decrypt };
