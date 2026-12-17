'use strict';
process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'dummy';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

let newest = null;
let cartRow;
const queries = [];
let answers = [];
const modelsPath = path.join(__dirname, '..', 'models', 'index.js');
require.cache[modelsPath] = {
    id: modelsPath, filename: modelsPath, loaded: true,
    exports: {
        OrdersCart: { findOne: async () => newest },
        sequelize: {
            query: async (sql) => { queries.push(sql); return answers.shift() ?? []; },
            transaction: async (fn) => fn({ LOCK: {} }),
        },
    },
};
const cartService = require('../service/cartService');
const listingStock = require('../service/listingStock');

const row = (data) => ({ updatedAt: data.updatedAt, toJSON: () => ({ ...data }) });
const me = { userId: 7, roles: [] };

test('a guest has no saved cart to fetch', async () => {
    assert.equal(await cartService.findMyCart('s', { userId: null }), null);
});

test('the newest cart is returned even when the buyer emptied it, without the session id', async () => {
    newest = row({ id: 'c1', items: [], sessionId: 'secret', updatedAt: new Date() });
    cartRow = await cartService.findMyCart('s', me);
    assert.equal(cartRow.id, 'c1');
    assert.equal(cartRow.sessionId, undefined);
});

test('a cart untouched for more than 30 days is not brought back', async () => {
    newest = row({ id: 'old', items: [{}], updatedAt: new Date(Date.now() - 31 * 24 * 3600 * 1000) });
    assert.equal(await cartService.findMyCart('s', me), null);
});

const line = { productId: 'p', variantId: 'v', quantity: 2, name: 'Tee', variantName: 'M / Red' };

test('the last items of an option cannot be sold twice', async () => {
    answers = [[{ stock: '1' }], []]; // option row, then the conditional update matches nothing
    await assert.rejects(listingStock.take({}, 's', [line]), (e) => e.code === 'OUT_OF_STOCK' && e.statusCode === 409 && e.message.includes('M / Red'));
});

test('a sale lowers both the option and the product', async () => {
    queries.length = 0;
    answers = [[{ stock: '5' }], [{ id: 'v' }], [{ track_inventory: true }], [{ id: 'p' }]];
    await listingStock.take({}, 's', [line]);
    assert.equal(queries.filter((q) => q.startsWith('UPDATE')).length, 2);
});

test('a product that does not track stock is left alone', async () => {
    queries.length = 0;
    answers = [[{ stock: null }], [{ track_inventory: false }]];
    await listingStock.take({}, 's', [line]);
    assert.equal(queries.filter((q) => q.startsWith('UPDATE')).length, 0);
});
