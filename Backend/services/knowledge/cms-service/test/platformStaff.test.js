'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const stub = (rel, exports) => {
    const file = require.resolve(path.join(__dirname, '..', rel));
    require.cache[file] = { id: file, filename: file, loaded: true, exports };
};
const memberships = { 25: { role: 'cms_editor' } };
stub('models', {
    CmsWebsiteMember: { findOne: async ({ where }) => memberships[where.userId] || null },
    CmsWebsite: { findOne: async () => null },
});
stub('service/cacheService', { get: async () => null, set: async () => {} });

const { loadCmsRole } = require('../middleware/cmsAccess');

const WEBSITE = '11111111-1111-1111-1111-111111111111';
const run = async (userId, roles) => {
    const req = { auth: { userId, orgId: 'o', roles }, user: { orgId: 'o' }, params: { websiteId: WEBSITE }, body: {}, query: {} };
    let error;
    await loadCmsRole(req, {}, (e) => { error = e; });
    return error ? error.statusCode : req.cmsRole;
};

test('a fresh sign-up has no role on a website it was never added to', async () => {
    assert.strictEqual(await run(500, ['owner']), 403);
});

test('being invited as admin of some organization gives no website access either', async () => {
    assert.strictEqual(await run(501, ['admin']), 403);
});

test('platform staff manage every website', async () => {
    assert.strictEqual(await run(1, ['super_admin']), 'cms_admin');
});

test('a website member keeps the role they were given', async () => {
    assert.strictEqual(await run(25, ['owner']), 'cms_editor');
});
