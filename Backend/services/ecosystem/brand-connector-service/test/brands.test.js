'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const brands = require('../controller/mediaBrandController');
const legacy = require('../service/brandConnectorService');

const run = (fn, req) => new Promise((resolve) => {
    const res = { status() { return this; }, json(body) { resolve({ body }); } };
    Promise.resolve(fn({ method: 'GET', auth: { userId: '1' }, query: {}, params: {}, ...req }, res, (error) => resolve({ error })))
        .catch((error) => resolve({ error }));
});

test('an unverified company cannot search creators', async () => {
    db.MediaBrand.findOne = async () => ({ id: 1, status: 'pending' });
    assert.strictEqual((await run(brands.discover, {})).error.statusCode, 403);
});

test('search returns only listed, active creators and no private fields', async () => {
    let where;
    db.MediaBrand.findOne = async () => ({ id: 1, status: 'verified' });
    db.MediaCreator.findAll = async (query) => {
        where = query.where;
        return [{ id: 2, display_name: 'A', channel_url: 'https://example.com', email: 'private@example.com', user_id: '9', manager_user_id: '3' }];
    };
    const { body } = await run(brands.discover, {});
    assert.deepStrictEqual(where, { status: 'active', listed_consent: true });
    for (const key of ['email', 'user_id', 'manager_user_id']) assert.ok(!(key in body.data[0]), key);
});

test('a brand cannot use another brand’s brief', async () => {
    let where;
    db.MediaBrand.findOne = async () => ({ id: 1, status: 'verified' });
    db.MediaBrief.findOne = async (query) => { where = query.where; return null; };
    const { error } = await run(brands.invite, { method: 'POST', params: { id: '7' }, body: { creator_id: 2, fee: 10 } });
    assert.strictEqual(error.statusCode, 404);
    assert.deepStrictEqual(where, { id: 7, brand_id: 1 });
});

test('a creator cannot answer someone else’s invitation', async () => {
    db.MediaCreator.findOne = async () => ({ id: 2 });
    db.MediaInvite.findOne = async () => null;
    const { error } = await run(brands.respond, { method: 'PATCH', params: { id: '5' }, body: { status: 'accepted' } });
    assert.strictEqual(error.statusCode, 404);
});

test('the public campaign list ignores a request for drafts', async () => {
    let where;
    db.Campaign.findAndCountAll = async (query) => { where = query.where; return { count: 0, rows: [] }; };
    await legacy.listCampaigns({ page: 1, limit: 10, status: 'draft' });
    assert.deepStrictEqual(where, { status: 'open' });
});
