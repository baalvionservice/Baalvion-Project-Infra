'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const stub = (rel, exports) => {
    const file = require.resolve(path.join(__dirname, '..', rel));
    require.cache[file] = { id: file, filename: file, loaded: true, exports };
};
stub('utils/jwtVerify', { verifyToken: () => ({}) });
stub('config/redis', { getClient: () => null, isAvailable: () => false });

const { requireAdmin } = require('../middleware/authMiddleware');

const status = (auth) => {
    let error;
    requireAdmin({ auth }, {}, (e) => { error = e; });
    return error ? error.statusCode : 200;
};

test('a fresh sign-up cannot see or end other people’s sessions', () => {
    assert.strictEqual(status({ role: 'owner', roles: ['owner'] }), 403);
});

test('an invited organization admin cannot either', () => {
    assert.strictEqual(status({ role: 'admin', roles: ['admin'] }), 403);
});

test('platform staff can', () => {
    assert.strictEqual(status({ role: 'super_admin', roles: ['super_admin'] }), 200);
    assert.strictEqual(status({ role: 'owner', roles: ['platform_admin', 'owner'] }), 200);
});
