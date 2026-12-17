'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'migrations', '0038_newsletter_subscriptions.sql'), 'utf8');

test('newsletter table is created idempotently and starts empty of members', () => {
    assert.match(sql, /CREATE TABLE IF NOT EXISTS legal\.newsletter_subscriptions/);
    assert.match(sql, /unsubscribe_token\s+VARCHAR\(64\) NOT NULL UNIQUE/);
    assert.doesNotMatch(sql, /INSERT/i);
});

test('the newsletter job is off unless switched on', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'service', 'newsletter.js'), 'utf8');
    assert.match(src, /NEWSLETTER_ENABLED \|\| 'false'/);
    assert.match(src, /if \(!ENABLED \|\| timer\) return;/);
});

test('unsubscribe link only accepts a 48-character hex token', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'controller', 'newsletterController.js'), 'utf8');
    const token = require('node:crypto').randomBytes(24).toString('hex');
    assert.match(token, /^[a-f0-9]{48}$/);
    assert.match(src, /TOKEN = \/\^\[a-f0-9\]\{48\}\$\//);
});
