'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const { teamNotice } = require('../service/teamNotice');
const exportsController = require('../controller/mediaExportController');
const consent = require('../controller/mediaConsentController');
const { accountEmail } = require('../service/accountEmail');

const run = (fn, req) => new Promise((resolve) => {
    const res = { status() { return this; }, json(body) { resolve({ body }); }, set() {}, send(text) { resolve({ text }); } };
    Promise.resolve(fn({ method: 'GET', auth: { userId: '1' }, params: {}, body: {}, ...req }, res, (error) => resolve({ error }))).catch((error) => resolve({ error }));
});

test('team notices are throttled per kind and carry no personal details', async () => {
    const sent = [];
    db.MediaOutbox.create = async (row) => sent.push(row);
    delete process.env.MEDIA_TEAM_EMAIL;
    assert.strictEqual(await teamNotice('message', 0), false);
    process.env.MEDIA_TEAM_EMAIL = 'team@example.com';
    assert.strictEqual(await teamNotice('message', 1_000_000), true);
    assert.strictEqual(await teamNotice('message', 1_000_001), false);
    assert.strictEqual(await teamNotice('support request', 1_000_001), true);
    assert.strictEqual(await teamNotice('message', 2_000_000), true);
    assert.strictEqual(sent.length, 3);
    delete process.env.MEDIA_TEAM_EMAIL;
});

test('an export needs the right role, is recorded, and cannot run spreadsheet formulas', async () => {
    let recorded;
    db.AuditEvent.create = async (row) => { recorded = row; };
    db.MediaCreator.findAll = async () => [{ id: 1, display_name: '=HYPERLINK("x")', email: 'a@example.com' }];
    const as = (permissions) => ({ params: { kind: 'creators' }, staff: { role: 'x', permissions } });
    assert.strictEqual((await run(exportsController.download, as(['creator.read']))).error.statusCode, 403);
    const { text } = await run(exportsController.download, as(['creator.manage']));
    assert.ok(text.includes(`"'=HYPERLINK(""x"")"`));
    assert.strictEqual(recorded.action, 'export.downloaded');
    assert.strictEqual((await run(exportsController.download, { params: { kind: '__proto__' }, staff: { permissions: [] } })).error.statusCode, 404);
});

test('only the version shown can be accepted', async () => {
    db.MediaConsent.findOrCreate = async () => assert.fail('must not record');
    assert.strictEqual((await run(consent.accept, { method: 'POST', body: { version: 'old' } })).error.statusCode, 409);
});

test('an unverified email is refused only when that rule is switched on', async () => {
    process.env.AUTH_API_URL = 'http://auth.test';
    const fetcher = async () => ({ ok: true, json: async () => ({ data: { email: 'me@example.com', emailVerified: false } }) });
    const req = { headers: {} };
    assert.strictEqual(await accountEmail(req, 'x@example.com', fetcher), 'me@example.com');
    process.env.MEDIA_REQUIRE_VERIFIED_EMAIL = 'true';
    await assert.rejects(accountEmail(req, 'x@example.com', fetcher), { statusCode: 403 });
    delete process.env.MEDIA_REQUIRE_VERIFIED_EMAIL;
    delete process.env.AUTH_API_URL;
});
