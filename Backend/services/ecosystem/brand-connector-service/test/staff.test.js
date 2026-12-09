'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const { ASSIGNABLE_ROLES, permissionsFor, readableTypes } = require('../service/staffPolicy');
const { loadStaff, requireStaff } = require('../middleware/staffMiddleware');
const enquiries = require('../controller/enquiryController');
const admin = require('../controller/adminController');

const run = (fn, req) => new Promise((resolve) => {
    const res = { status() { return this; }, json(body) { resolve({ body }); } };
    Promise.resolve(fn(req, res, (error) => resolve({ error }))).catch((error) => resolve({ error }));
});

test('super_admin cannot be handed out and only it manages staff', () => {
    assert.ok(!ASSIGNABLE_ROLES.includes('super_admin'));
    for (const role of ASSIGNABLE_ROLES) assert.ok(!permissionsFor(role).includes('staff.manage'), role);
});

test('each role sees only its own kind of record', () => {
    assert.deepStrictEqual(readableTypes(permissionsFor('creator_manager')), ['membership']);
    assert.deepStrictEqual(readableTypes(permissionsFor('brand_partnerships')), ['service']);
    assert.deepStrictEqual(readableTypes(permissionsFor('finance_maker')), []);
    assert.ok(!permissionsFor('auditor').some((p) => p.endsWith('.decide')));
});

test('owner and admin token roles are not staff', async () => {
    db.StaffMember.findOne = async () => null;
    for (const role of ['owner', 'admin']) {
        const req = { auth: { userId: '1', roles: [role] } };
        await run(loadStaff, req);
        assert.strictEqual(req.staff, null, role);
        const { error } = await run(admin.listUsers, { auth: req.auth, query: {} });
        assert.strictEqual(error.statusCode, 403, role);
    }
});

test('a stored super_admin row grants nothing', async () => {
    db.StaffMember.findOne = async () => ({ role: 'super_admin' });
    const req = { auth: { userId: '2', roles: [] } };
    await run(loadStaff, req);
    assert.strictEqual(req.staff, null);
});

test('impersonation cannot make changes', async () => {
    const req = { method: 'PATCH', auth: { isImpersonation: true }, staff: { role: 'super_admin', permissions: permissionsFor('super_admin') } };
    const { error } = await run(requireStaff(), req);
    assert.strictEqual(error.statusCode, 403);
});

test('a role cannot decide, or even discover, another team’s record', async () => {
    db.Enquiry.findByPk = async () => ({ type: 'membership', status: 'new' });
    const as = (role) => ({ params: { id: '1' }, body: { status: 'approved' }, auth: { userId: '3' }, staff: { role, permissions: permissionsFor(role) } });
    assert.strictEqual((await run(enquiries.review, as('brand_partnerships'))).error.statusCode, 404);
    assert.strictEqual((await run(enquiries.review, as('auditor'))).error.statusCode, 403);
});
