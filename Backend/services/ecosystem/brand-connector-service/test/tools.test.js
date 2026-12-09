'use strict';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const vault = require('../service/vault');
const youtube = require('../service/youtube');
const mailer = require('../service/mailer');
const { notify } = require('../service/notify');

test('documents are encrypted on disk and come back unchanged', async () => {
    assert.strictEqual(vault.enabled(), false);
    process.env.MEDIA_UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-'));
    process.env.MEDIA_UPLOAD_KEY = 'ab'.repeat(32);
    const original = Buffer.from('%PDF-1.4 secret identity number');
    const name = await vault.save(original);
    const stored = fs.readFileSync(path.join(process.env.MEDIA_UPLOAD_DIR, name));
    assert.ok(!stored.includes('secret identity'));
    assert.deepStrictEqual(await vault.read(name), original);
    assert.strictEqual(vault.detectType(original), 'application/pdf');
    assert.strictEqual(vault.detectType(Buffer.from('<html><script>')), null);
    fs.rmSync(process.env.MEDIA_UPLOAD_DIR, { recursive: true });
});

test('a YouTube answer is accepted only for the account that asked, in time', () => {
    process.env.MEDIA_STATE_SECRET = 'x'.repeat(32);
    process.env.GOOGLE_CLIENT_ID = 'id';
    process.env.GOOGLE_CLIENT_SECRET = 'secret';
    process.env.GOOGLE_REDIRECT_URI = 'http://localhost/cb';
    const state = youtube.makeState('7', 1000);
    assert.ok(youtube.checkState(state, '7', 2000));
    assert.ok(!youtube.checkState(state, '8', 2000));
    assert.ok(!youtube.checkState(state, '7', 10_000_000));
    assert.ok(!youtube.checkState(state.replace(/.$/, state.endsWith('a') ? 'b' : 'a'), '7', 2000));
});

test('email is off by default, so notices are only recorded', async () => {
    delete process.env.MEDIA_EMAIL_SENDING;
    let saved;
    db.MediaOutbox.create = async (row) => { saved = row; };
    await notify('a@example.com', 's', 'b');
    assert.strictEqual(saved.status, 'recorded');
    assert.strictEqual(mailer.startMailer(), null);
});

test('a notice already claimed elsewhere is not sent twice', async () => {
    db.MediaOutbox.findAll = async () => [{ id: 1, to_email: 'a@example.com' }];
    db.MediaOutbox.update = async () => [0];
    await mailer.sendQueued({ sendMail: () => assert.fail('must not send') });
});
