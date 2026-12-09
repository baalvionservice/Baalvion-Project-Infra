'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

// The controller is exercised with a stand-in for the models, so these run without a database.
const created = [];
let recentCount = 0;
const investors = { 'inv-1': { id: 'inv-1', name: 'Example Capital', is_hidden: false }, 'inv-hidden': { id: 'inv-hidden', name: 'Hidden', is_hidden: true } };
const fakeDb = {
    HelpRequest: {
        count: async () => recentCount,
        create: async (row) => { const r = { id: `req-${created.length + 1}`, status: 'new', ...row }; created.push(r); return r; },
    },
    Investor: { findByPk: async (id) => investors[id] || null },
};
const modelsPath = require.resolve(path.join(__dirname, '..', 'models'));
require.cache[modelsPath] = { id: modelsPath, filename: modelsPath, loaded: true, exports: fakeDb };
delete process.env.HELP_REQUESTS_NOTIFY_TO;
delete process.env.SUPERADMIN_EMAIL;   // no recipient: the alert is skipped, the request still saved
const help = require('../controller/helpRequestController');

const call = (body, headers = { 'x-forwarded-for': '203.0.113.7' }) => new Promise((resolve) => {
    const req = { body, headers, ip: '172.18.0.5' };
    const res = { status(code) { this.code = code; return this; }, json(payload) { resolve({ code: this.code, payload }); } };
    help.createHelpRequest(req, res, (err) => resolve({ code: err.statusCode, error: err }));
});

const valid = { name: 'Asha Rao', email: 'Asha@Example.org', message: 'Raising a $2M seed round for a logistics software company in Pune.' };

test('a valid request is saved as new, with the email lower-cased and the IP stored only as a hash', async () => {
    created.length = 0; recentCount = 0;
    const r = await call({ ...valid, amount_usd: '2,000,000', company: 'Shipwise' });
    assert.equal(r.code, 201);
    assert.equal(created.length, 1);
    assert.equal(created[0].kind, 'find_investors');
    assert.equal(created[0].email, 'asha@example.org');
    assert.equal(created[0].amount_usd, 2000000);
    assert.match(created[0].ip_hash, /^[0-9a-f]{32}$/);
    assert.ok(!JSON.stringify(created[0]).includes('203.0.113.7'));
});

test('missing name, bad email or a too-short description is refused', async () => {
    created.length = 0; recentCount = 0;
    assert.equal((await call({ ...valid, name: '' })).code, 400);
    assert.equal((await call({ ...valid, email: 'not-an-email' })).code, 400);
    assert.equal((await call({ ...valid, message: 'need money' })).code, 400);
    assert.equal((await call({ ...valid, amount_usd: 'lots' })).code, 400);
    assert.equal(created.length, 0);
});

test('an intro must name a visible investor and records which one', async () => {
    created.length = 0; recentCount = 0;
    assert.equal((await call({ ...valid, kind: 'intro', investor_id: 'nope' })).code, 404);
    assert.equal((await call({ ...valid, kind: 'intro', investor_id: 'inv-hidden' })).code, 404);
    const ok = await call({ name: 'Asha Rao', email: 'asha@example.org', kind: 'intro', investor_id: 'inv-1' });
    assert.equal(ok.code, 201);
    assert.equal(created[0].investor_name, 'Example Capital');
});

test('the honeypot answers like success and stores nothing', async () => {
    created.length = 0; recentCount = 0;
    const r = await call({ ...valid, website_confirm: 'http://spam.example' });
    assert.equal(r.code, 201);
    assert.equal(created.length, 0);
});

test('a sixth request from one IP in a day is refused', async () => {
    created.length = 0; recentCount = 5;
    const r = await call(valid);
    assert.equal(r.code, 429);
    assert.equal(created.length, 0);
});

test('values are length-capped and control characters removed; alert HTML is escaped', () => {
    const { clean, escapeHtml } = help._test;
    assert.equal(clean('a\u0000b\u0007c', 10), 'abc');
    assert.equal(clean('x'.repeat(50), 10), 'x'.repeat(10));
    assert.equal(clean('   ', 10), null);
    assert.equal(escapeHtml('<script>"x" & \'y\'</script>'), '&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;');
});

test("behind Cloudflare each visitor's own IP is used, not the shared edge address", async () => {
    created.length = 0; recentCount = 0;
    await call(valid, { 'cf-connecting-ip': '198.51.100.20', 'x-forwarded-for': '162.158.1.1' });
    await call(valid, { 'cf-connecting-ip': '198.51.100.21', 'x-forwarded-for': '162.158.1.1' });
    await call(valid, { 'x-forwarded-for': '198.51.100.22, 162.158.1.1' });
    assert.equal(created.length, 3);
    assert.equal(new Set(created.map((r) => r.ip_hash)).size, 3);   // three visitors, three hashes
});

test('a phone number must be a real one: 7 to 15 digits, + only in front', async () => {
    const { normalizePhone } = help._test;
    assert.equal(normalizePhone(''), null);
    assert.equal(normalizePhone('+91 89512 84770'), '+91 89512 84770');
    assert.equal(normalizePhone('(212) 390-9420'), '(212) 390-9420');
    assert.equal(normalizePhone('8951284770000000000000000000000000000000'), false);   // 40 digits
    assert.equal(normalizePhone('12345'), false);
    assert.equal(normalizePhone('call me'), false);
    assert.equal(normalizePhone('91+8951284770'), false);
    created.length = 0; recentCount = 0;
    const r = await call({ ...valid, phone: '8951284770000000000000000000000000000000' });
    assert.equal(r.code, 400);
    assert.equal(created.length, 0);
    const ok = await call({ ...valid, phone: '+91 89512 84770' });
    assert.equal(ok.code, 201);
    assert.equal(created[0].phone, '+91 89512 84770');
});

test('team alerts go to every listed address, else to the superadmin', () => {
    const { teamRecipients } = help._test;
    assert.deepEqual(teamRecipients({ SUPERADMIN_EMAIL: 'boss@example.com' }), ['boss@example.com']);
    assert.deepEqual(teamRecipients({ HELP_REQUESTS_NOTIFY_TO: 'boss@example.com, Me@Gmail.com,boss@example.com, junk', SUPERADMIN_EMAIL: 'x@example.com' }),
        ['boss@example.com', 'me@gmail.com']);
    assert.deepEqual(teamRecipients({}), []);
});
