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
