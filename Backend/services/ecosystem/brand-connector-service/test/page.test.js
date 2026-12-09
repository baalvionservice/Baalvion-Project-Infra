'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Op } = require('sequelize');
const { findPage } = require('../utils/page');

const probe = async (query) => {
    let args;
    await findPage({ query }, {}, { findAll: async (a) => { args = a; return []; } }, { search: ['name'] });
    return args;
};

test('page size is capped and bad values fall back', async () => {
    assert.strictEqual((await probe({ limit: '100000' })).limit, 100);
    assert.strictEqual((await probe({ page: '-3' })).offset, 0);
    assert.strictEqual((await probe({ page: '3', limit: '20' })).offset, 40);
});

test('search wildcards typed by a user are treated as text', async () => {
    const { where } = await probe({ q: '100%_' });
    assert.strictEqual(where[Op.or][0].name[Op.iLike], '%100\\%\\_%');
});

test('absurd page numbers and null characters never reach the database', async () => {
    const args = await probe({ page: '1e99', limit: '2.5', q: 'a\u0000b', status: 'x\u0000' });
    assert.ok(args.offset <= 100_000_000);
    assert.strictEqual(args.limit, 2);
    assert.strictEqual(args.where.status, 'x');
    assert.strictEqual(args.where[Op.or][0].name[Op.iLike], '%ab%');
});

test('only named columns can be sorted on', async () => {
    const order = async (sort) => {
        let args;
        await findPage({ query: { sort } }, {}, { findAll: async (a) => { args = a; return []; } }, { sortable: ['name'] });
        return args.order;
    };
    assert.deepStrictEqual(await order('name'), [['name', 'ASC NULLS LAST'], ['id', 'DESC']]);
    assert.deepStrictEqual(await order('-name'), [['name', 'DESC NULLS LAST'], ['id', 'DESC']]);
    for (const bad of ['password', 'name; drop table x', '--name', '']) assert.deepStrictEqual(await order(bad), [['id', 'DESC']], bad);
});
