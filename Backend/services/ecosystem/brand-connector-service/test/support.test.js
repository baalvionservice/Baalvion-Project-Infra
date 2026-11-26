'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const work = require('../controller/mediaDeliverableController');
const tickets = require('../controller/mediaTicketController');

const run = (fn, req) => new Promise((resolve) => {
    const res = { status() { return this; }, json(body) { resolve({ body }); } };
    Promise.resolve(fn({ method: 'POST', auth: { userId: '1' }, params: { id: '4' }, body: {}, ...req }, res, (error) => resolve({ error })))
        .catch((error) => resolve({ error }));
});

test('work needs an https link and a disclosure confirmation', async () => {
    db.MediaCreator.findOne = async () => ({ id: 2 });
    db.MediaInvite.findOne = async () => ({ id: 4, status: 'accepted' });
    for (const body of [{ link: 'https://example.com/v' }, { link: 'javascript:alert(1)', disclosure_confirmed: true }]) {
        assert.strictEqual((await run(work.submit, { body })).error.statusCode, 400);
    }
});

test('a brand cannot review work on another brand’s campaign', async () => {
    db.MediaDeliverable.findByPk = async () => ({ invite_id: 4, status: 'submitted' });
    db.MediaBrand.findOne = async () => ({ id: 1 });
    db.MediaInvite.findByPk = async () => ({ brief_id: 9 });
    db.MediaBrief.findOne = async () => null;
    assert.strictEqual((await run(work.review, { body: { status: 'approved' } })).error.statusCode, 404);
});

test('a requester sees neither internal notes nor staff accounts', async () => {
    let where;
    db.MediaTicket.findAll = async () => [{ id: 1, subject: 's', category: 'other', status: 'open', assignee_id: '9', email: 'x@example.com' }];
    db.MediaTicketMessage.findAll = async (query) => { where = query.where; return [{ id: 1, from_staff: true, author_id: '9', body: 'hello' }]; };
    const { body } = await run(tickets.mine, { method: 'GET' });
    assert.strictEqual(where.internal, false);
    assert.ok(!('assignee_id' in body.data[0]));
    assert.ok(!('author_id' in body.data[0].messages[0]));
});
