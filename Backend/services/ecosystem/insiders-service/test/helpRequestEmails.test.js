'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

// Record what would be emailed, without SES or a database.
const sent = [];
const emailPath = require.resolve('@baalvion/email');
require.cache[emailPath] = {
    id: emailPath, filename: emailPath, loaded: true,
    exports: {
        loadConfig: () => ({}),
        isSesConfigured: () => true,
        createEmailService: () => ({ sendRaw: async (m) => { sent.push(m); return { status: 'sent' }; } }),
    },
};
const fakeDb = {
    HelpRequest: { count: async () => 0, create: async (row) => ({ id: 'req-1', status: 'new', ...row }) },
    Investor: { findByPk: async (id) => (id === 'inv-1' ? { id, name: 'Example Capital', is_hidden: false } : null) },
};
const modelsPath = require.resolve(path.join(__dirname, '..', 'models'));
require.cache[modelsPath] = { id: modelsPath, filename: modelsPath, loaded: true, exports: fakeDb };
process.env.HELP_REQUESTS_NOTIFY_TO = 'team@example.com, owner@example.com';
const help = require('../controller/helpRequestController');

const call = (body) => new Promise((resolve) => {
    const res = { status(c) { this.code = c; return this; }, json(p) { resolve({ code: this.code, payload: p }); } };
    help.createHelpRequest({ body, headers: { 'cf-connecting-ip': '198.51.100.30' }, ip: '10.0.0.1' }, res, (e) => resolve({ code: e.statusCode, error: e }));
});

test('a request alerts every team address and sends the requester a confirmation', async () => {
    sent.length = 0;
    const spam = 'Click http://evil.example to claim your prize';
    const r = await call({ name: spam, email: 'Visitor@Example.org', company: spam, message: `${spam}. Raising a seed round.` });
    assert.equal(r.code, 201);
    assert.equal(sent.length, 3);   // two team copies + one confirmation

    // One copy per team address, so no recipient sees another's address.
    const alerts = sent.filter((m) => m.template === 'insiders-help-request');
    assert.deepEqual(alerts.map((m) => m.to).sort(), ['owner@example.com', 'team@example.com']);
    for (const m of alerts) assert.equal(typeof m.to, 'string');
    for (const m of alerts) assert.equal(m.replyTo, 'visitor@example.org');   // the team replies straight to the requester

    const ack = sent.find((m) => m.template === 'insiders-help-request-ack');
    assert.equal(ack.to, 'visitor@example.org');
    // Nothing the visitor typed reaches the confirmation: it cannot be used to mail strangers spam.
    assert.ok(!ack.html.includes('evil.example') && !ack.subject.includes('evil'));
});

test('an intro confirmation names the investor from the directory', async () => {
    sent.length = 0;
    await call({ kind: 'intro', investor_id: 'inv-1', name: 'Asha', email: 'asha@example.org' });
    const ack = sent.find((m) => m.template === 'insiders-help-request-ack');
    assert.match(ack.html, /introduction to Example Capital/);
    assert.equal(ack.subject, 'We received your introduction request');
});
