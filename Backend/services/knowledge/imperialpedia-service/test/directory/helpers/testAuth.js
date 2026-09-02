'use strict';

// Real RS256 tokens for integration tests.
//
// The alternative — stubbing `req.auth` — would test the controllers while skipping the
// middleware that decides who the caller is, which is exactly the layer an authorization test
// most needs to exercise. Instead a throwaway RSA keypair is generated here and installed as
// JWT_PUBLIC_KEY *before* any service module loads, so requests go through the genuine
// verifier with genuinely signed tokens.
//
// This module must be required BEFORE ../../../models or middleware/authMiddleware: the
// verifier reads the public key once, at require time.

const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const ISSUER = 'baalvion-auth';
const AUDIENCE = 'baalvion-platform';

// Installed before anything reads config. Test-only key material, generated per run.
process.env.JWT_PUBLIC_KEY = publicKey;
process.env.JWT_ISSUER = ISSUER;
process.env.JWT_AUDIENCE = AUDIENCE;
// A JWKS URI would be preferred over the static key and would try to reach the network.
delete process.env.BAALVION_JWKS_URI;
delete process.env.JWKS_URI;

/**
 * Signs a canonical access token.
 * Claim shape matches the platform contract: sub / org_id / sid / roles[] / permissions[] / jti.
 */
function tokenFor(userId, roles = []) {
    return jwt.sign({
        sub: String(userId),
        org_id: 'test-org',
        sid: `test-session-${userId}`,
        roles,
        role: roles[0] ?? null,
        permissions: [],
        jti: crypto.randomUUID(),
    }, privateKey, {
        algorithm: 'RS256',
        issuer: ISSUER,
        audience: AUDIENCE,
        expiresIn: '10m',
    });
}

const authHeader = (userId, roles = []) => ({ Authorization: `Bearer ${tokenFor(userId, roles)}` });

module.exports = { publicKey, privateKey, ISSUER, AUDIENCE, tokenFor, authHeader };
