'use strict';
// Pairing the browser extension with an account. A signed-in person asks the site for a short single-use code, types it into the extension,
// and the extension swaps it for a device token. The token is an opaque random string (not a JWT, so this is not a second identity issuer):
// only its hash is stored, it can reach only the small /media/ext/research API, it expires, and it can be revoked from the site at any time.
const crypto = require('crypto');

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L: easy to read out and type
const CODE_LENGTH = 8;
const CODE_MINUTES = 10;
const TOKEN_PREFIX = 'bvx_';
const TOKEN_DAYS = 90;
const MAX_DEVICES = 5;
const MAX_LIVE_CODES = 3;

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const newCode = () => Array.from(crypto.randomBytes(CODE_LENGTH), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
const newToken = () => TOKEN_PREFIX + crypto.randomBytes(32).toString('base64url');
/** What a person typed, made comparable: capitals, no spaces or dashes. Returns '' unless it is a well-formed code. */
const cleanCode = (raw) => {
    const c = String(raw ?? '').toUpperCase().replace(/[\s-]/g, '');
    return c.length === CODE_LENGTH && [...c].every((ch) => CODE_ALPHABET.includes(ch)) ? c : '';
};
/** The token from "Authorization: Bearer ...", or '' when it is absent or not shaped like ours. */
const bearer = (header) => {
    const m = /^Bearer (bvx_[A-Za-z0-9_-]{43})$/.exec(String(header ?? ''));
    return m ? m[1] : '';
};
const display = (code) => `${code.slice(0, 4)}-${code.slice(4)}`;

module.exports = { CODE_MINUTES, TOKEN_DAYS, MAX_DEVICES, MAX_LIVE_CODES, sha256, newCode, newToken, cleanCode, bearer, display, TOKEN_PREFIX, CODE_LENGTH };
