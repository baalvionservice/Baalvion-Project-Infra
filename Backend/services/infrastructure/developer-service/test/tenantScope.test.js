'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

// Stand in for the database so the real services and controllers run without one.
const rows = {
    mine:     { id: 'mine', org_id: 'org-a', status: 'active' },
    theirs:   { id: 'theirs', org_id: 'org-b', status: 'active' },
    platform: { id: 'platform', org_id: null, status: 'active' },
};
const created = [];
const orgKeys = [];
const model = {
    findAll: async ({ where }) => orgKeys.filter((k) => k.org_id === where.org_id && k.status === 'active' && (!where.key_prefix)),
    findByPk: async (id) => (rows[id] ? { ...rows[id], toJSON() { return { ...rows[id] }; } } : null),
    create: async (data) => { created.push(data); return { toJSON: () => ({ ...data }) }; },
};
const stub = (rel, exports) => {
    const file = require.resolve(path.join(__dirname, '..', rel));
    require.cache[file] = { id: file, filename: file, loaded: true, exports };
};
stub('models', { ApiKey: model, WebhookEndpoint: model, WebhookDelivery: model });
stub('config/appConfig', { apiKeys: { secretBytes: 24 }, webhooks: {} });

const { orgScope, requirePlatform } = require('../middleware/guards');
const apiKeyService = require('../services/apiKeyService');
const keys = require('../controllers/keyController');

// Exactly what a fresh self-service registration carries.
const signup = { auth: { userId: '7', orgId: 'org-a', roles: ['owner'], permissions: ['users:read', 'billing:manage'] } };
const staff = { auth: { userId: '1', orgId: 'org-hq', roles: ['super_admin'], permissions: [] } };

const issue = async (req, body) => {
    created.length = 0;
    const res = { status() { return this; }, json() { return this; } };
    await keys.issue({ ...req, body, headers: {} }, res);
    return created[0];
};

test('a sign-up is limited to its own organization; staff and services are not', () => {
    assert.strictEqual(orgScope(signup), 'org-a');
    assert.strictEqual(orgScope(staff), null);
    assert.strictEqual(orgScope({ internal: true }), null);
    assert.throws(() => orgScope({ auth: { roles: ['owner'], orgId: null } }), /no organization/);
});

test('a sign-up cannot read keys of another organization or of the platform', async () => {
    await assert.doesNotReject(apiKeyService.get('mine', orgScope(signup)));
    await assert.rejects(apiKeyService.get('theirs', orgScope(signup)), /another organization/);
    await assert.rejects(apiKeyService.get('platform', orgScope(signup)), /another organization/);
    await assert.doesNotReject(apiKeyService.get('theirs', orgScope(staff)));
});

test('a sign-up cannot choose its own quota, rate limit or organization', async () => {
    const row = await issue(signup, { name: 'k', orgId: 'org-b', scopes: ['quota:1000000', 'news:read'], rateLimitPerMin: 999999 });
    assert.strictEqual(row.org_id, 'org-a');
    assert.deepStrictEqual(row.scopes, ['news:read']);
    assert.strictEqual(row.rate_limit_per_min, 600);
});

test('staff can still set quota and organization', async () => {
    const row = await issue(staff, { name: 'k', orgId: 'org-b', scopes: ['quota:5000'] });
    assert.strictEqual(row.org_id, 'org-b');
    assert.deepStrictEqual(row.scopes, ['quota:5000']);
});

test('platform-only routes refuse a sign-up', () => {
    let error;
    requirePlatform(signup, {}, (e) => { error = e; });
    assert.strictEqual(error.statusCode, 403);
    requirePlatform(staff, {}, (e) => { error = e; });
    assert.strictEqual(error, undefined);
});

test('the platform-only routes are the ones guarded', () => {
    const source = require('node:fs').readFileSync(path.join(__dirname, '..', 'routes', 'developerRoutes.js'), 'utf8');
    for (const route of ["patch('/keys/:id/scopes'", "post('/events/dispatch'", "post('/specs'", "delete('/specs/:service'", "post('/event-types'"]) {
        const line = source.split('\n').find((l) => l.includes(`router.${route}`));
        assert.ok(line && line.includes('requirePlatform'), `${route} is not guarded`);
    }
});

test('a key created after an upgrade gets the organization quota', async () => {
    const { sha256 } = require('../services/signing');
    const token = 'bk_live_' + 'n'.repeat(40);
    const fresh = { id: 'new', org_id: 'org-q', status: 'active', scopes: [], key_hash: sha256(token), update: async () => {} };
    orgKeys.push({ org_id: 'org-q', status: 'active', scopes: ['quota:333'] }, { ...fresh });
    const findAll = model.findAll;
    model.findAll = async (query) => (query.where.key_prefix ? [fresh] : findAll(query));
    const result = await apiKeyService.verify(token);
    model.findAll = findAll;
    assert.strictEqual(result.valid, true);
    assert.deepStrictEqual(result.scopes, ['quota:333']);
});
