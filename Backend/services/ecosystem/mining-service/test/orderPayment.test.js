'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const Module = require('module');

// The controller only needs Op from sequelize, which this unit test never touches.
const load = Module._load;
Module._load = function (request, ...rest) { return request === 'sequelize' ? { Op: {} } : load.call(this, request, ...rest); };

const stub = (rel, exports) => { const id = path.resolve(__dirname, rel); require.cache[id] = { id, filename: id, loaded: true, exports }; };
let order;
stub('../models/index.js', { Order: { findByPk: async () => order }, LogisticsShipment: {} });
stub('../utils/response.js', { sendSuccess: (req, res, data) => { res.sent = data; }, sendPaginated: () => {} });
stub('../utils/errors.js', { AppError: class extends Error { constructor(code, message, status) { super(message); this.status = status; } } });

const { updatePayment } = require('../controller/ordersController');

const run = async (userId, roles, payment_status = 'paid') => {
    order = { buyer_id: 1, seller_id: 2, payment_status: 'unpaid', update: async function (v) { Object.assign(this, v); } };
    let error;
    await updatePayment({ params: { id: 1 }, body: { payment_status }, user: { id: userId }, auth: { roles } }, {}, (e) => { error = e; });
    return { status: error ? error.status : 200, saved: order.payment_status };
};

test('seller and admin can record payment', async () => {
    assert.deepEqual(await run(2, []), { status: 200, saved: 'paid' });
    assert.deepEqual(await run(9, ['admin']), { status: 200, saved: 'paid' });
});

test('buyer and strangers cannot', async () => {
    assert.deepEqual(await run(1, ['buyer']), { status: 403, saved: 'unpaid' });
    assert.deepEqual(await run(7, []), { status: 403, saved: 'unpaid' });
});

test('unknown status is rejected', async () => {
    assert.deepEqual(await run(2, [], 'free'), { status: 422, saved: 'unpaid' });
});
