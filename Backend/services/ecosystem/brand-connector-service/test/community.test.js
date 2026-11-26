'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const community = require('../controller/mediaCommunityController');
const brands = require('../controller/mediaBrandController');
const retention = require('../service/retention');

const run = (fn, req) => new Promise((resolve) => {
    const res = { status() { return this; }, json(body) { resolve({ body }); } };
    Promise.resolve(fn({ method: 'POST', auth: { userId: '7' }, params: { id: '3' }, query: {}, body: {}, ...req }, res, (error) => resolve({ error })))
        .catch((error) => resolve({ error }));
});
const asMember = (role) => {
    db.MediaBrand.findOne = async () => null;
    db.MediaBrandMember.findOne = async () => ({ brand_id: 1, role });
    db.MediaBrand.findByPk = async () => ({ id: 1, status: 'verified', user_id: '1' });
};

test('a viewer can neither create briefs nor change company details', async () => {
    asMember('viewer');
    assert.strictEqual((await run(brands.createBrief, {})).error.statusCode, 403);
    asMember('manager');
    const body = { company_name: 'Other', website: 'https://example.com', contact_name: 'Xx', email: 'x@example.com' };
    assert.strictEqual((await run(brands.saveMine, { method: 'PUT', body })).error.statusCode, 403);
    assert.strictEqual((await run(community.inviteMember, { body: { label: 'Colleague', role: 'viewer' } })).error.statusCode, 403);
});

test('messages are visible only to the two sides of the invitation', async () => {
    db.MediaInvite.findByPk = async () => ({ id: 3, brief_id: 9, creator_id: 5, status: 'accepted' });
    db.MediaBrief.findByPk = async () => ({ brand_id: 1 });
    db.MediaCreator.findOne = async () => ({ id: 6 });
    db.MediaBrand.findOne = async () => ({ id: 2, status: 'verified' });
    for (const side of [community.creatorMessages, community.brandMessages]) {
        assert.strictEqual((await run(side.read, { method: 'GET' })).error.statusCode, 404);
        assert.strictEqual((await run(side.send, { body: { body: 'hello' } })).error.statusCode, 404);
    }
});

test('a creator cannot refer themselves or forge a code', async () => {
    db.MediaCreator.findOne = async () => ({ id: 5, status: 'applied' });
    db.MediaLesson.findAll = async () => [];
    db.MediaReferral.findOne = async () => null;
    db.MediaReferral.count = async () => 0;
    const mine = (await run(community.myReferrals, { method: 'GET' })).body.data.code;
    for (const code of [mine, '1-000000', 'nonsense']) assert.strictEqual((await run(community.useReferral, { body: { code } })).error.statusCode, 404, code);
});

test('nothing is deleted until a retention period is set, and tiny periods are ignored', async () => {
    db.MediaOutbox.destroy = async () => assert.fail('must not delete');
    db.Enquiry.destroy = db.MediaOutbox.destroy;
    db.MediaMessage.destroy = db.MediaOutbox.destroy;
    assert.ok((await retention.apply({ dryRun: false, env: {} })).every((r) => r.count === 0));
    assert.ok((await retention.apply({ dryRun: false, env: { RETAIN_NOTICES_DAYS: '1' } })).every((r) => r.days === null));
});
