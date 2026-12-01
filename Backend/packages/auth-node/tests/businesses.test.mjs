import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createAuthMiddleware, sanitizeBusinesses } = require('../index.js');
const jwt = require('jsonwebtoken');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const sign = (claims) => jwt.sign(
  { sub: '42', org_id: 'o1', sid: 's1', roles: ['member'], jti: crypto.randomUUID(), ...claims },
  privateKey, { algorithm: 'RS256', issuer: 'baalvion-auth', audience: 'baalvion-platform', expiresIn: '15m' },
);
const mw = createAuthMiddleware({ staticPublicKey: publicKey, issuer: 'baalvion-auth', audience: 'baalvion-platform', logger: { warn() {}, error() {} } });
const run = (tok) => new Promise((resolve) => {
  const req = { headers: { authorization: 'Bearer ' + tok } };
  mw(req, { setHeader() {} }, (e) => resolve({ e, auth: req.auth }));
});

test('business grants in the token reach req.auth.businesses', async () => {
  const { e, auth } = await run(sign({ businesses: { ai: 'finance', trade: 'ops' } }));
  assert.ok(!e);
  assert.deepEqual(auth.businesses, { ai: 'finance', trade: 'ops' });
});

test('a token without grants yields an empty object, never undefined', async () => {
  const { auth } = await run(sign({}));
  assert.deepEqual(auth.businesses, {});
});

test('malformed grants are dropped rather than trusted', () => {
  assert.deepEqual(sanitizeBusinesses(['ai']), {});
  assert.deepEqual(sanitizeBusinesses('ai:admin'), {});
  assert.deepEqual(sanitizeBusinesses({ ai: ['admin'], 'AI': 'admin', 'x y': 'admin', ok: 'ADMIN', trade: 'ops' }), { trade: 'ops' });
  assert.deepEqual(sanitizeBusinesses({ ['a'.repeat(41)]: 'admin' }), {});
});
