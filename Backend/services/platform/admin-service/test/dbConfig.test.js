'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { dbCredentials } = require('../utils/dbCredentials');
const { selfProvisionEnabled } = require('../utils/selfProvision');

test('database login: shared account unless admin-service has its own; half a setting is refused', () => {
    assert.equal(dbCredentials({ DB_USER: 'shared' }), null);
    assert.deepEqual(dbCredentials({ ADMIN_DB_USER: 'admin_svc', ADMIN_DB_PASSWORD: 'p' }), { user: 'admin_svc', password: 'p' });
    assert.throws(() => dbCredentials({ ADMIN_DB_USER: 'admin_svc' }), /both/);
    assert.throws(() => dbCredentials({ ADMIN_DB_PASSWORD: 'p' }), /both/);
});

test('self-provisioning stays on unless explicitly switched off', () => {
    for (const v of [undefined, '', 'true', '1', 'yes']) assert.equal(selfProvisionEnabled({ DB_SELF_PROVISION: v }), true, String(v));
    for (const v of ['false', 'FALSE', '0', 'off', 'no']) assert.equal(selfProvisionEnabled({ DB_SELF_PROVISION: v }), false, v);
});
