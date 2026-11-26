'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const ops = require('../controller/mediaOpsController');
const finance = require('../controller/mediaFinanceController');
const account = require('../controller/mediaAccountController');
const youtube = require('../service/youtube');

const run = (fn, req) => new Promise((resolve) => {
    const res = { status() { return this; }, json(body) { resolve({ body }); } };
    Promise.resolve(fn({ method: 'PATCH', auth: { userId: '1' }, params: { id: '1' }, body: {}, ...req }, res, (error) => resolve({ error })))
        .catch((error) => resolve({ error }));
});
db.sequelize.transaction = async (work) => work({ LOCK: { UPDATE: 'UPDATE' } });

test('an eleventh YouTube invitation inside 30 days is refused', async () => {
    db.MediaChannel.findByPk = async () => ({ platform: 'youtube', verified_at: new Date(), network_status: 'none' });
    db.MediaChannel.count = async () => 10;
    const { error } = await run(ops.updateChannel, { body: { network_status: 'invited' } });
    assert.strictEqual(error.statusCode, 409);
});

test('brand money cannot be confirmed by whoever recorded the entry', async () => {
    db.MediaEarning.findByPk = async () => ({ source: 'campaign', created_by: '1' });
    const { error } = await run(finance.confirmFunds, { method: 'POST', body: { bank_reference: 'REF-1' } });
    assert.strictEqual(error.statusCode, 403);
});

test('an export is built only from the signed-in account', async () => {
    const asked = [];
    db.MediaCreator.findOne = async ({ where }) => { asked.push(where.user_id); return null; };
    db.MediaBrand.findOne = async ({ where }) => { asked.push(where.user_id); return null; };
    db.MediaTicket.findAll = async ({ where }) => { asked.push(where.user_id); return []; };
    db.MediaDocument.findAll = async ({ where }) => { asked.push(where.owner_user_id); return []; };
    db.MediaTicketMessage.findAll = async () => [];
    db.MediaMessage.findAll = async ({ where }) => { asked.push(where.author_id); return []; };
    const { body } = await run(account.exportMine, { method: 'GET', query: { user_id: '999' }, body: { user_id: '999' } });
    assert.deepStrictEqual([...new Set(asked)], ['1']);
    assert.deepStrictEqual(body.data.earnings, []);
});

test('the Google token is revoked straight after the channel check', async () => {
    Object.assign(process.env, { GOOGLE_CLIENT_ID: 'i', GOOGLE_CLIENT_SECRET: 's', GOOGLE_REDIRECT_URI: 'http://localhost', MEDIA_STATE_SECRET: 'x'.repeat(32) });
    const calls = [];
    const fetcher = async (url, options) => {
        calls.push(url.split('?')[0]);
        if (url.includes('/revoke')) assert.strictEqual(options.body.get('token'), 'T');
        return { ok: true, json: async () => (url.includes('/token') ? { access_token: 'T' } : { items: [{ id: 'UC1' }] }) };
    };
    assert.deepStrictEqual(await youtube.fetchOwnChannels('code', fetcher), ['UC1']);
    assert.strictEqual(calls.at(-1), 'https://oauth2.googleapis.com/revoke');
});
