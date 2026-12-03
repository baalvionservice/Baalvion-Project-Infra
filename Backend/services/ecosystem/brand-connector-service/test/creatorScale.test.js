'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const creators = require('../controller/mediaCreatorController');
const { findPage } = require('../utils/page');
const { isCountry, isTimeZone, canonicalLanguage } = require('../service/regions');

const run = (fn, req) => new Promise((resolve) => {
    const headers = {};
    const res = { set(k, v) { headers[k] = v; }, status() { return this; }, json(body) { resolve({ body, headers }); } };
    Promise.resolve(fn(req, res, (error) => resolve({ error }))).catch((error) => resolve({ error }));
});
const row = (data) => ({ ...data, toJSON() { return { ...data }; }, update(changes) { Object.assign(this, changes); data.updated = changes; } });
const base = { display_name: 'Test', email: 't@example.com', channel_url: 'https://example.com' };

test('only real countries, time zones and languages are accepted', () => {
    assert.ok(isCountry('in') && isCountry('BR') && !isCountry('ZZ') && !isCountry('X'));
    assert.ok(isTimeZone('Asia/Kolkata') && isTimeZone('Asia/Calcutta') && isTimeZone('UTC'));
    assert.ok(!isTimeZone('Mars/Base') && !isTimeZone("x'; drop") && !isTimeZone(''));
    assert.strictEqual(canonicalLanguage('pt-br'), 'pt-BR');
    assert.strictEqual(canonicalLanguage('no such language!'), null);
});

test('a creator saves country, time zone, language and payout currency', async () => {
    let saved;
    db.MediaCreator.findOne = async () => null;
    db.MediaCreator.findAll = async () => [];
    db.MediaCreator.create = async (data) => { saved = data; return row(data); };
    const body = { ...base, country: 'br', timezone: 'America/Sao_Paulo', language: 'pt-br', payout_currency: 'usd' };
    const { error } = await run(creators.saveMine, { auth: { userId: '5' }, body });
    assert.ifError(error);
    assert.deepStrictEqual([saved.country, saved.timezone, saved.language, saved.payout_currency], ['BR', 'America/Sao_Paulo', 'pt-BR', 'USD']);
});

test('made-up country, zone, language or currency is refused', async () => {
    for (const bad of [{ country: 'ZZ' }, { timezone: 'Mars/Base' }, { language: '!!' }, { payout_currency: 'XYZ' }]) {
        const { error } = await run(creators.saveMine, { auth: { userId: '5' }, body: { ...base, ...bad } });
        assert.strictEqual(error && error.statusCode, 400, JSON.stringify(bad));
    }
});

test('saving from an older page does not wipe settings it did not send', async () => {
    const existing = row({ ...base, status: 'active', timezone: 'Asia/Kolkata', language: 'hi', user_id: '5' });
    db.MediaCreator.findOne = async () => existing;
    await run(creators.saveMine, { auth: { userId: '5' }, body: { ...base } });
    assert.strictEqual(existing.timezone, 'Asia/Kolkata');
    assert.strictEqual(existing.language, 'hi');
});

test('staff filters become exact conditions, and manager=me means the signed-in staff member', async () => {
    let where;
    db.MediaCreator.findAll = async (opts) => { where = opts.where; return []; };
    await run(creators.list, { auth: { userId: '77' }, query: { country: 'in', relationship: 'managed', manager: 'me', niche: 'Finance' } });
    assert.strictEqual(where.country, 'IN');
    assert.strictEqual(where.relationship, 'managed');
    assert.strictEqual(where.manager_user_id, '77');
    assert.strictEqual(where.niche, 'Finance');
    await run(creators.list, { auth: { userId: '77' }, query: { country: 'nowhere', relationship: 'boss', manager: 'none' } });
    assert.ok(!('country' in where) && !('relationship' in where));
    assert.strictEqual(where.manager_user_id, null);
});

test('a capped count says when there are more matches than it counted', async () => {
    const model = { rawAttributes: {}, findAll: async (opts) => (opts.attributes ? Array.from({ length: Math.min(opts.limit, 12) }, (_, i) => ({ id: i })) : []) };
    const headers = {};
    await findPage({ query: {} }, { set(k, v) { headers[k] = v; } }, model, { countCap: 10 });
    assert.strictEqual(headers['X-Total-Count'], '10');
    assert.strictEqual(headers['X-Total-Capped'], 'true');
    const exact = {};
    await findPage({ query: {} }, { set(k, v) { exact[k] = v; } }, { ...model, findAll: async (o) => (o.attributes ? [{ id: 1 }, { id: 2 }] : []) }, { countCap: 10 });
    assert.strictEqual(exact['X-Total-Count'], '2');
    assert.ok(!('X-Total-Capped' in exact));
});

test('the summary only groups by known columns', async () => {
    const { error } = await run(creators.summary, { auth: { userId: '1' }, query: { by: 'email; drop table' } });
    assert.strictEqual(error.statusCode, 400);
    db.MediaCreator.findAll = async () => [{ key: 'IN', count: '1200' }, { key: 'US', count: '40' }];
    const { body } = await run(creators.summary, { auth: { userId: '1' }, query: { by: 'country' } });
    assert.deepStrictEqual(body.data, [{ key: 'IN', count: 1200 }, { key: 'US', count: 40 }]);
});
