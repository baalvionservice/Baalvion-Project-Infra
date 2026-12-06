'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const vault = require('../service/payoutDetails');
const ctrl = require('../controller/mediaPayoutAccountController');

const KEY = 'a1'.repeat(32);
const run = (fn, req) => new Promise((resolve) => {
    const headers = {};
    const res = { set(k, v) { headers[k] = v; return this; }, status() { return this; }, json(body) { resolve({ body, headers }); } };
    Promise.resolve(fn({ method: 'PUT', auth: { userId: '7' }, params: { id: '1' }, body: {}, staff: { role: 'finance_approver' }, ...req }, res, (error) => resolve({ error })))
        .catch((error) => resolve({ error }));
});
db.sequelize.transaction = async (work) => work({ LOCK: { UPDATE: 'UPDATE' } });
const audits = [];
db.AuditEvent.create = async (row) => { audits.push(row); return row; };
db.MediaOutbox.create = async () => ({});

const bank = { method: 'bank_in', holder_name: 'Asha Rao', country: 'IN', currency: 'INR', details: { account_number: '123456789012', ifsc: 'hdfc0001234', bank_name: 'HDFC Bank' }, tax_id: 'ABCDE1234F' };

test('sealed details open only with the same key and the same creator', () => {
    process.env.MEDIA_PAYOUT_KEY = KEY;
    const sealed = vault.seal({ a: 1 }, 'creator:5');
    assert.deepStrictEqual(vault.unseal(sealed, 'creator:5'), { a: 1 });
    assert.throws(() => vault.unseal(sealed, 'creator:6'));
    assert.ok(!sealed.includes('"a"'));
});

test('saving is refused while no key is configured', async () => {
    delete process.env.MEDIA_PAYOUT_KEY;
    const { error } = await run(ctrl.saveMine, { body: bank });
    assert.strictEqual(error.statusCode, 503);
});

test('saving stores only sealed text and a masked summary, and asks for a fresh check', async () => {
    process.env.MEDIA_PAYOUT_KEY = KEY;
    let stored;
    db.MediaCreator.findOne = async () => ({ id: 5, email: 'asha@example.test' });
    db.MediaPayoutAccount.findOne = async () => ({ method: 'upi', summary: 'old', update: async (f) => { stored = f; return { id: 1, ...f }; } });
    const { body, error } = await run(ctrl.saveMine, { body: bank });
    assert.ifError(error);
    assert.strictEqual(stored.status, 'to_check');
    assert.strictEqual(stored.checked_by, null);
    assert.ok(!stored.details_sealed.includes('123456789012'));
    assert.strictEqual(stored.summary, 'HDFC Bank •••• 9012 (IFSC HDFC0001234)');
    assert.strictEqual(body.data.details_sealed, undefined);
    assert.strictEqual(body.data.tax_id_summary, '•••• 234F');
    assert.strictEqual(audits.at(-1).action, 'payout_account.changed');
    assert.ok(!JSON.stringify(audits.at(-1)).includes('123456789012'));
});

test('bad bank details are named field by field', async () => {
    process.env.MEDIA_PAYOUT_KEY = KEY;
    const { error } = await run(ctrl.saveMine, { body: { ...bank, details: { account_number: '12', ifsc: 'XX', bank_name: 'B' } } });
    assert.strictEqual(error.statusCode, 400);
    assert.ok(error.details.account_number && error.details.ifsc);
    const extra = await run(ctrl.saveMine, { body: { ...bank, details: { ...bank.details, upi_id: 'x@y' } } });
    assert.strictEqual(extra.error.statusCode, 400);
});

test('revealing needs a reason and is audited with it', async () => {
    process.env.MEDIA_PAYOUT_KEY = KEY;
    const none = await run(ctrl.reveal, { method: 'POST', body: {} });
    assert.strictEqual(none.error.statusCode, 400);
    db.MediaPayoutAccount.scope = () => ({ findByPk: async () => ({ id: 1, creator_id: 5, method: 'upi', details_sealed: vault.seal({ upi_id: 'asha@okhdfc' }, 'creator:5'), tax_id_sealed: null }) });
    const { body, headers } = await run(ctrl.reveal, { method: 'POST', body: { reason: 'Sending October payout' } });
    assert.strictEqual(body.data.details.upi_id, 'asha@okhdfc');
    assert.strictEqual(headers['Cache-Control'], 'no-store');
    assert.strictEqual(audits.at(-1).action, 'payout_account.revealed');
    assert.strictEqual(audits.at(-1).note, 'Sending October payout');
});

test('a rejection must say what is wrong, and a check of changed details is refused', async () => {
    const bare = await run(ctrl.decide, { method: 'PATCH', body: { status: 'rejected', updated_at: '2026-12-04T10:00:00Z' } });
    const unseen = await run(ctrl.decide, { method: 'PATCH', body: { status: 'verified' } });
    assert.strictEqual(unseen.error.statusCode, 400);
    assert.strictEqual(bare.error.statusCode, 400);
    db.MediaPayoutAccount.findByPk = async () => ({ id: 1, status: 'to_check', updatedAt: new Date('2026-12-04T10:00:00Z'), update: async () => assert.fail('must not save') });
    const stale = await run(ctrl.decide, { method: 'PATCH', body: { status: 'verified', updated_at: '2026-12-04T09:00:00Z' } });
    assert.strictEqual(stale.error.statusCode, 409);
});

test('the default query never loads the sealed columns', () => {
    assert.deepStrictEqual(db.MediaPayoutAccount.options.defaultScope.attributes.exclude, ['details_sealed', 'tax_id_sealed']);
});

test('creators without checked details are listed for the payout warning', async () => {
    db.MediaPayoutAccount.findAll = async () => [{ creator_id: 1 }];
    db.MediaCreator.findAll = async ({ where }) => where.id.map((id) => ({ id, display_name: `C${id}` }));
    assert.deepStrictEqual(await ctrl.unchecked([1, 2, 2, 3]), [{ id: 2, name: 'C2' }, { id: 3, name: 'C3' }]);
    assert.deepStrictEqual(await ctrl.unchecked([]), []);
});
