'use strict';
const crypto = require('node:crypto');
const config = require('../config/appConfig');

const key = () => {
    if (!/^[0-9a-f]{64}$/i.test(config.secretsKey)) throw new Error('SECRETS_KEY must be 64 hex chars');
    return Buffer.from(config.secretsKey, 'hex');
};

function encrypt(plain) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
    const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

function decrypt(token) {
    const [v, iv, tag, body] = token.split('.');
    if (v !== 'v1') throw new Error('unknown secret format');
    // Without a fixed tag length GCM would accept a shortened, far easier to forge, tag.
    const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'), { authTagLength: 16 });
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(body, 'base64url')), d.final()]).toString('utf8');
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// Same input, same output, but useless without the server key.
const fingerprint = (value) => crypto.createHmac('sha256', `grant:${config.secretsKey || 'dev-only-key'}`).update(String(value)).digest('hex');

module.exports = { encrypt, decrypt, sha256, fingerprint };
