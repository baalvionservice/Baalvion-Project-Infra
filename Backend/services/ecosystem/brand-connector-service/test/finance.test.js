'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const finance = require('../controller/mediaFinanceController');
const ops = require('../controller/mediaOpsController');
const { toMinor, split } = require('../service/money');
const { permissionsFor, ASSIGNABLE_ROLES } = require('../service/staffPolicy');

const run = (fn, req) => new Promise((resolve) => {
    const res = { status() { return this; }, json(body) { resolve({ body }); } };
    Promise.resolve(fn({ method: 'PATCH', auth: { userId: '1' }, params: { id: '1' }, body: {}, ...req }, res, (error) => resolve({ error })))
        .catch((error) => resolve({ error }));
});
db.sequelize.transaction = async (work) => work({ LOCK: { UPDATE: 'UPDATE' } });

test('amounts convert exactly and splits add back to the gross', () => {
    assert.strictEqual(toMinor('0.29'), 29);
    assert.strictEqual(toMinor('1234.5'), 123450);
    for (const value of ['1.234', '1e5', '', 'abc', '1,000']) assert.strictEqual(toMinor(value), null, value);
    for (const gross of [1, 99, 100001, -333]) {
        const { commission_minor: c, net_minor: n } = split(gross, 3333);
        assert.strictEqual(c + n, gross);
    }
});

test('nobody can approve a batch they prepared', async () => {
    db.MediaPayoutBatch.findByPk = async () => ({ status: 'prepared', prepared_by: '1' });
    const { error } = await run(finance.decideBatch, { body: { status: 'approved' }, staff: { role: 'super_admin' } });
    assert.strictEqual(error.statusCode, 403);
});

test('no staff role other than super admin can both prepare and approve payouts', () => {
    for (const role of ASSIGNABLE_ROLES) {
        const p = permissionsFor(role);
        assert.ok(!(p.includes('finance.prepare') && p.includes('finance.approve')), role);
    }
});

test('a contract answer must match the text that was shown', async () => {
    db.MediaCreator.findOne = async () => ({ id: 2 });
    db.MediaContract.findOne = async () => ({ status: 'sent', content_hash: 'a'.repeat(64) });
    const { error } = await run(ops.answerContract, { body: { status: 'accepted', name: 'Test', content_hash: 'b'.repeat(64) } });
    assert.strictEqual(error.statusCode, 409);
});

test('an unverified channel cannot be linked to the network', async () => {
    db.MediaChannel.findByPk = async () => ({ verified_at: null });
    const { error } = await run(ops.updateChannel, { body: { network_status: 'linked' } });
    assert.strictEqual(error.statusCode, 409);
});

test('a revenue file with any bad line imports nothing', async () => {
    db.MediaChannel.findAll = async () => [{ external_id: 'UC1', creator_id: 2, revenue_share_bps: 3000 }];
    db.MediaEarning.create = async () => assert.fail('nothing may be written');
    const { body } = await run(finance.importRevenue, { method: 'POST', body: { period: '2026-10', currency: 'USD', csv: 'UC1,100.00\nUNKNOWN,5', dry_run: false } });
    assert.strictEqual(body.data.imported, 0);
    assert.strictEqual(body.data.ready, 1);
    assert.strictEqual(body.data.net_minor, 7000);
    assert.strictEqual(body.data.problems.length, 1);
});

test('platform earnings are not payable until the month’s money has fully arrived', async () => {
    const earning = { id: 1, creator_id: 2, source: 'platform', reference: '2026-10:UC1', gross_minor: 10000, net_minor: 7000 };
    db.MediaEarning.findAll = async () => [earning];
    db.MediaEarning.update = async () => {};
    db.MediaPayoutBatch.create = async (data) => ({ id: 9, ...data, toJSON() { return { id: 9, ...data }; } });
    db.AuditEvent.create = async () => {};
    // Creator 2 has no checked payout details, so the batch carries a warning.
    db.MediaPayoutAccount.findAll = async () => [];
    db.MediaCreator.findAll = async () => [{ id: 2, display_name: 'Asha' }];
    const prepare = () => run(finance.prepareBatch, { method: 'POST', body: { currency: 'USD' }, staff: { role: 'finance_maker' } });
    for (const received of [[], [{ period: '2026-10', amount_minor: 9999 }], [{ period: '2026-09', amount_minor: 50000 }]]) {
        db.MediaReceipt.findAll = async () => received;
        assert.strictEqual((await prepare()).error.statusCode, 409, JSON.stringify(received));
    }
    db.MediaReceipt.findAll = async () => [{ period: '2026-10', amount_minor: 4000 }, { period: '2026-10', amount_minor: 6000 }];
    const { data } = (await prepare()).body;
    assert.strictEqual(data.total_minor, 7000);
    assert.deepStrictEqual(data.unchecked_creators, [{ id: 2, name: 'Asha' }]);
});
