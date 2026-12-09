'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const creators = require('../controller/mediaCreatorController');
const { permissionsFor } = require('../service/staffPolicy');

const run = (fn, req) => new Promise((resolve) => {
    const res = { status() { return this; }, json(body) { resolve({ body }); } };
    Promise.resolve(fn(req, res, (error) => resolve({ error }))).catch((error) => resolve({ error }));
});
const row = (data) => ({ ...data, toJSON() { return { ...data }; } });

test('a creator cannot choose their own status, manager or account', async () => {
    let saved;
    db.MediaCreator.findOne = async () => null;
    db.MediaCreator.create = async (data) => { saved = data; return row(data); };
    const body = { display_name: 'Test', email: 't@example.com', channel_url: 'https://example.com', status: 'active', relationship: 'managed', manager_user_id: '9', user_id: 'someone-else' };
    await run(creators.saveMine, { auth: { userId: '5' }, body });
    assert.strictEqual(saved.user_id, '5');
    for (const key of ['status', 'relationship', 'manager_user_id']) assert.ok(!(key in saved), key);
});

test('a creator never sees the internal manager account', async () => {
    db.MediaCreator.findOne = async () => row({ manager_user_id: '9', display_name: 'Test' });
    const { body } = await run(creators.getMine, { auth: { userId: '5' } });
    assert.strictEqual(body.data.profile.has_manager, true);
    assert.ok(!('manager_user_id' in body.data.profile));
});

test('status cannot skip steps', async () => {
    db.MediaCreator.findByPk = async () => row({ status: 'applied' });
    const { error } = await run(creators.update, { params: { id: '1' }, body: { status: 'active' }, auth: { userId: '1' } });
    assert.strictEqual(error.statusCode, 409);
});

test('support and auditors can look but not change creators', () => {
    for (const role of ['creator_support', 'auditor', 'legal_compliance']) {
        assert.ok(permissionsFor(role).includes('creator.read'), role);
        assert.ok(!permissionsFor(role).includes('creator.manage'), role);
    }
    assert.ok(!permissionsFor('finance_maker').includes('creator.read'));
});
