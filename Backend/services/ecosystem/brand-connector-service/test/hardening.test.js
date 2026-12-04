'use strict';
const test = require('node:test');
const assert = require('node:assert');
const net = require('net');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const { scan, EICAR } = require('../service/scan');
const mfa = require('../service/staffMfa');
const mailer = require('../service/mailer');
const creators = require('../controller/mediaCreatorController');
const { errorHandler } = require('../middleware/errorMiddleware');

const run = (fn, req) => new Promise((resolve) => {
    const res = { status() { return this; }, json(body) { resolve({ body }); } };
    Promise.resolve(fn({ method: 'POST', auth: { userId: '1' }, ...req }, res, (error) => resolve({ error }))).catch((error) => resolve({ error }));
});
db.sequelize.transaction = async (work) => work({});

test('the test virus is refused, and production refuses to store unscanned files', async () => {
    assert.strictEqual(await scan(Buffer.from(`%PDF-1.4 ${EICAR}`), {}), 'infected');
    assert.strictEqual(await scan(Buffer.from('%PDF'), { NODE_ENV: 'production' }), 'unavailable');
    assert.strictEqual(await scan(Buffer.from('%PDF'), { NODE_ENV: 'development' }), 'not_scanned');
    assert.strictEqual(await scan(Buffer.from('%PDF'), { CLAMAV_HOST: '127.0.0.1', CLAMAV_PORT: '1' }), 'unavailable');
});

test('the scanner reply decides the verdict', async () => {
    for (const [reply, verdict] of [['stream: OK\0', 'clean'], ['stream: Bad.Thing FOUND\0', 'infected'], ['nonsense', 'unavailable']]) {
        const server = net.createServer((socket) => socket.once('data', () => setTimeout(() => socket.end(reply), 20)));
        await new Promise((resolve) => server.listen(0, resolve));
        assert.strictEqual(await scan(Buffer.from('file'), { CLAMAV_HOST: '127.0.0.1', CLAMAV_PORT: String(server.address().port) }), verdict);
        server.close();
    }
});

test('two-factor is checked with the login service and fails closed', async () => {
    const req = (session) => ({ auth: { userId: '9', sessionId: session }, headers: { authorization: 'Bearer x' } });
    const reply = (data) => async () => ({ ok: true, json: async () => ({ data }) });
    assert.strictEqual(await mfa.hasMfa(req('a'), reply({ mfaEnabled: false })), false);
    assert.strictEqual(await mfa.hasMfa(req('b'), async () => { throw new Error('down'); }), false);
    assert.strictEqual(await mfa.hasMfa(req('c'), async () => ({ ok: false })), false);
    assert.strictEqual(await mfa.hasMfa(req('d'), reply({ mfaEnabled: true })), true);
});

test('internal error details never reach the caller', () => {
    let sent;
    const res = { headersSent: false, status() { return this; }, json(body) { sent = body; } };
    const log = console.error;
    console.error = () => {};
    errorHandler(new Error('relation "brand.secret" does not exist'), {}, res, () => {});
    console.error = log;
    assert.ok(!JSON.stringify(sent).includes('brand.secret'));
});

test('bulk approval skips anyone for whom the step is not allowed', async () => {
    const moved = [];
    db.MediaCreator.findAll = async () => [{ id: 1, status: 'applied' }, { id: 2, status: 'active' }].map((r) => ({ ...r, update: async () => moved.push(r.id) }));
    db.AuditEvent.create = async () => {};
    const { body } = await run(creators.bulk, { body: { ids: [1, 2, 3], status: 'screening' }, staff: { role: 'creator_manager' } });
    assert.deepStrictEqual(moved, [1]);
    assert.deepStrictEqual(body.data, { changed: 1, skipped: 2 });
});

test('changing the channel sends an approved creator back for review', async () => {
    let saved;
    db.MediaCreator.findOne = async () => ({ status: 'active', channel_url: 'https://example.com/old', update: async (d) => { saved = d; }, toJSON: () => ({}) });
    await run(creators.saveMine, { body: { display_name: 'Test', email: 't@example.com', channel_url: 'https://example.com/new' } });
    assert.strictEqual(saved.status, 'screening');
});

test('SES sending escapes the text and reports a failed send', async () => {
    let sent;
    const ok = mailer.sesTransport({ sendRaw: async (m) => { sent = m; return { status: 'sent' }; } });
    await ok.sendMail({ to: 'a@example.com', subject: 's', text: '<script>' });
    assert.strictEqual(sent.html, '<p>&lt;script&gt;</p>');
    await assert.rejects(mailer.sesTransport({ sendRaw: async () => ({ status: 'skipped' }) }).sendMail({ to: 'a', subject: 's', text: 't' }));
});

test('two-factor can be waived for chosen roles only', () => {
    const before = { req: process.env.STAFF_REQUIRE_MFA, exempt: process.env.STAFF_MFA_EXEMPT_ROLES };
    try {
        process.env.STAFF_REQUIRE_MFA = 'true';
        delete process.env.STAFF_MFA_EXEMPT_ROLES;
        assert.strictEqual(mfa.required('super_admin'), true, 'required of everyone by default');
        process.env.STAFF_MFA_EXEMPT_ROLES = ' super_admin ,';
        assert.strictEqual(mfa.required('super_admin'), false, 'the owner may skip it');
        for (const role of ['operations_head', 'creator_manager', 'creator_support', 'legal_compliance', 'auditor', undefined]) {
            assert.strictEqual(mfa.required(role), true, `${role} still needs it`);
        }
        process.env.STAFF_REQUIRE_MFA = 'false';
        assert.strictEqual(mfa.required('creator_manager'), false, 'the main switch still turns it off for all');
    } finally {
        if (before.req === undefined) delete process.env.STAFF_REQUIRE_MFA; else process.env.STAFF_REQUIRE_MFA = before.req;
        if (before.exempt === undefined) delete process.env.STAFF_MFA_EXEMPT_ROLES; else process.env.STAFF_MFA_EXEMPT_ROLES = before.exempt;
    }
});
