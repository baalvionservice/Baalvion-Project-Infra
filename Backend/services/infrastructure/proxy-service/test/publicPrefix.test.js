'use strict';

// Signed-in requests at the address the web app really uses, through the real routes and
// real sign-in checks. Only the database report is stubbed.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
process.env.JWT_ACCESS_SECRET = crypto.randomBytes(32).toString('hex');
process.env.JWT_REFRESH_SECRET = crypto.randomBytes(32).toString('hex');
process.env.BILLING_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');
process.env.JWT_PUBLIC_KEY = publicKey;
process.env.JWT_ISSUER = 'baalvion-auth';
process.env.JWT_AUDIENCE = 'baalvion-platform';

const reportPath = require.resolve('../service/salesReport');
require.cache[reportPath] = { id: reportPath, filename: reportPath, loaded: true, exports: { getSalesReport: async () => ({ stub: true }) } };

const express = require('express');
const jwt = require('jsonwebtoken');
const publicPrefix = require('../middleware/publicPrefix');
const v1Routes = require('../routes/v1');
const { errorHandler, notFoundHandler } = require('../middleware/errorMiddleware');

const app = express();
app.use(publicPrefix);
app.use(express.json());
app.use('/v1', v1Routes);
app.use('/api/v1', v1Routes);
app.use(notFoundHandler);
app.use(errorHandler);

let server;
let base;
before(async () => {
    await new Promise((done) => { server = app.listen(0, '127.0.0.1', done); });
    base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); });

const tokenFor = (role) => jwt.sign(
    { sub: '1', org_id: 'lab-org', roles: [role], role, email: 'lab@example.com' },
    privateKey,
    { algorithm: 'RS256', keyid: 'lab', expiresIn: '5m', issuer: 'baalvion-auth', audience: 'baalvion-platform' },
);
const get = async (url, token) => {
    const res = await fetch(base + url, { headers: token ? { authorization: `Bearer ${token}` } : {} });
    return { status: res.status, body: await res.json() };
};

const PUBLIC_SALES = '/api/v1/infrastructure/proxy/v1/admin/sales';

test('a signed-in admin gets the sales report at the public address', async () => {
    const res = await get(PUBLIC_SALES, tokenFor('super_admin'));
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    assert.strictEqual(res.body.data.stub, true);
});

test('the short address keeps working', async () => {
    assert.strictEqual((await get('/v1/admin/sales', tokenFor('super_admin'))).status, 200);
});

test('the public address still needs a sign-in and the admin role', async () => {
    assert.strictEqual((await get(PUBLIC_SALES)).status, 401);
    assert.notStrictEqual((await get(PUBLIC_SALES, tokenFor('viewer'))).status, 200);
});

test('routes that need no sign-in are reachable at the public address', async () => {
    const res = await get('/api/v1/infrastructure/proxy/v1/auth/validate-invite');
    assert.strictEqual(res.body.error.code, 'MISSING_TOKEN');
});

test('the prefix is removed before anything else handles the request', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
    const first = source.indexOf('app.use(publicPrefix)');
    assert.ok(first > 0);
    assert.ok(first < source.indexOf('app.use(helmet())'));
    assert.ok(first < source.indexOf('/v1/webhooks/kyc'));
});
