'use strict';
// Signs tokens the service will accept. Call before requiring anything that reads config.
const crypto = require('node:crypto');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.JWT_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' });

function token(sub, { businesses } = {}) {
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const head = enc({ alg: 'RS256', typ: 'JWT' });
    const body = enc({ sub, iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 900, jti: crypto.randomUUID(), sid: 's', org_id: 'o', email_verified: true, roles: [], permissions: [], ...(businesses ? { businesses } : {}) });
    return `Bearer ${head}.${body}.${crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
}

module.exports = { token };
