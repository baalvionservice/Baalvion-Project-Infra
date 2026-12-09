import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createEmailHub } = require('../src/hub/EmailHub');
const { createMemoryStore } = require('../src/hub/memoryStore');
const { SAMPLES } = require('../src/hub/samples');
const { TEMPLATE_NAMES } = require('../src/templates');
const { loadConfig } = require('../src/config');

const quiet = { info() {}, warn() {}, error() {}, log() {} };
const config = loadConfig({});
const ok = (name = 'fake') => { const sent = []; return { name, isConfigured: () => true, sent, async send(m) { sent.push(m); return { messageId: `${name}-${sent.length}` }; } }; };
const failing = (err, name = 'bad') => ({ name, isConfigured: () => true, async send() { throw err; } });
const transient = () => Object.assign(new Error('throttled'), { name: 'ThrottlingException' });
const permanent = () => Object.assign(new Error('rejected'), { name: 'MessageRejected' });

function make(providers, extra = {}) {
    let t = 1_000_000;
    const store = createMemoryStore({ now: () => t });
    const hub = createEmailHub({ config, logger: quiet, store, providers, now: () => t, ...extra });
    return { hub, store, advance: (ms) => { t += ms; } };
}

test('every template renders and sends through the hub', async () => {
    const p = ok(); const { hub, store } = make([p]);
    assert.ok(TEMPLATE_NAMES.length >= 21);
    for (const name of TEMPLATE_NAMES) {
        assert.ok(SAMPLES[name], `sample data missing for ${name}`);
        const r = await hub.send({ template: name, to: 'user@example.com', data: SAMPLES[name], idempotencyKey: `t-${name}` });
        assert.equal(r.status, 'sent', `${name}: ${JSON.stringify(r)}`);
    }
    assert.equal(p.sent.length, TEMPLATE_NAMES.length);
    for (const m of p.sent) { assert.ok(m.subject && m.html.includes('<') && m.text.length > 10); assert.ok(!/undefined|\[object/.test(m.html), `bad value in ${m.subject}`); }
    assert.equal(store.rows.every((r) => r.status === 'sent'), true);
});

test('same idempotency key delivers once', async () => {
    const p = ok(); const { hub } = make([p]);
    const a = await hub.send({ template: 'welcome', to: 'a@b.co', data: {}, idempotencyKey: 'signup-1' });
    const b = await hub.send({ template: 'welcome', to: 'a@b.co', data: {}, idempotencyKey: 'signup-1' });
    assert.equal(a.status, 'sent'); assert.equal(b.status, 'duplicate'); assert.equal(p.sent.length, 1);
});

test('double click with identical data is de-duplicated, different data is not', async () => {
    const p = ok(); const { hub } = make([p]);
    await hub.sendPasswordReset({ to: 'a@b.co', resetUrl: 'https://x/1' });
    const dup = await hub.sendPasswordReset({ to: 'a@b.co', resetUrl: 'https://x/1' });
    const other = await hub.sendPasswordReset({ to: 'a@b.co', resetUrl: 'https://x/2' });
    assert.equal(dup.status, 'duplicate'); assert.equal(other.status, 'sent'); assert.equal(p.sent.length, 2);
});

test('transient failure is stored, retried by the worker, then sent', async () => {
    let fail = true; const sent = [];
    const flaky = { name: 'flaky', isConfigured: () => true, async send(m) { if (fail) throw transient(); sent.push(m); return { messageId: 'm1' }; } };
    const { hub, store, advance } = make([flaky]);
    const r = await hub.send({ template: 'welcome', to: 'a@b.co', data: {}, idempotencyKey: 'x' });
    assert.equal(r.status, 'retrying'); assert.equal(store.rows[0].attempts, 1);
    assert.equal(await hub.processOutbox(), 0, 'not due yet');
    fail = false; advance(31_000);
    assert.equal(await hub.processOutbox(), 1);
    assert.equal(store.rows[0].status, 'sent'); assert.equal(sent.length, 1);
});

test('permanent failure stops at once and reports to the monitor hook', async () => {
    const seen = [];
    const { hub, store } = make([failing(permanent())], { onFailure: (e) => seen.push(e) });
    const r = await hub.send({ template: 'welcome', to: 'a@b.co', data: {} });
    assert.equal(r.status, 'failed'); assert.equal(store.rows[0].status, 'failed');
    assert.equal(seen.length, 1); assert.equal(seen[0].permanent, true);
});

test('gives up after the attempt limit', async () => {
    const seen = [];
    const { hub, store, advance } = make([failing(transient())], { maxAttempts: 3, onFailure: (e) => seen.push(e) });
    await hub.send({ template: 'welcome', to: 'a@b.co', data: {} });
    for (let i = 0; i < 5; i++) { advance(7 * 3600_000); await hub.processOutbox(); }
    assert.equal(store.rows[0].status, 'failed'); assert.equal(store.rows[0].attempts, 3); assert.equal(seen.length, 1);
});

test('falls through to the next provider on a transient failure', async () => {
    const good = ok('smtp');
    const { hub, store } = make([failing(transient(), 'ses'), good]);
    const r = await hub.send({ template: 'welcome', to: 'a@b.co', data: {} });
    assert.equal(r.status, 'sent'); assert.equal(store.rows[0].provider, 'smtp');
});

test('does not fall through on a permanent rejection', async () => {
    const good = ok('smtp');
    const { hub } = make([failing(permanent(), 'ses'), good]);
    assert.equal((await hub.send({ template: 'welcome', to: 'a@b.co', data: {} })).status, 'failed');
    assert.equal(good.sent.length, 0);
});

test('admin switches: template, category, global — but auth and security can never be disabled', async () => {
    const p = ok(); const { hub, store } = make([p]);
    await store.setOverride('invoice', { enabled: false });
    assert.equal((await hub.send({ template: 'invoice', to: 'a@b.co', data: SAMPLES.invoice })).status, 'disabled-template');
    await store.setOverride('passwordReset', { enabled: false });
    await store.setSetting('sendingEnabled', false);
    await store.setSetting('categories', { auth: false, security: false });
    assert.equal((await hub.send({ template: 'welcome', to: 'a@b.co', data: {} })).status, 'sent', 'auth mail ignores every switch');
    assert.equal((await hub.send({ template: 'loginAlert', to: 'a@b.co', data: SAMPLES.loginAlert })).status, 'sent');
    assert.equal((await hub.send({ template: 'creditsLow', to: 'a@b.co', data: SAMPLES.creditsLow })).status, 'disabled-global');
});

test('subject override from admin is applied', async () => {
    const p = ok(); const { hub, store } = make([p]);
    await store.setOverride('creditsLow', { enabled: true, subject: 'Top up soon' });
    await hub.send({ template: 'creditsLow', to: 'a@b.co', data: SAMPLES.creditsLow });
    assert.equal(p.sent[0].subject, 'Top up soon');
});

test('suppressed and invalid recipients are not mailed', async () => {
    const p = ok(); const { hub, store } = make([p]);
    await store.suppress('bounced@x.co', 'bounced');
    assert.equal((await hub.send({ template: 'welcome', to: 'Bounced@X.co', data: {} })).status, 'suppressed');
    assert.equal((await hub.send({ template: 'welcome', to: 'not-an-email', data: {} })).status, 'invalid-recipient');
    assert.equal(p.sent.length, 0);
});

test('emit maps module events to templates; unknown event throws', async () => {
    const p = ok(); const { hub } = make([p]);
    const r = await hub.emit('payment.succeeded', { to: 'a@b.co', ...SAMPLES.paymentReceipt, idempotencyKey: 'pay_1' });
    assert.equal(r.status, 'sent'); assert.match(p.sent[0].subject, /Payment received/);
    await assert.rejects(() => hub.emit('nope.event', { to: 'a@b.co' }), /Unknown email event/);
});

test('resend re-delivers a failed email', async () => {
    let fail = true; const sent = [];
    const prov = { name: 'p', isConfigured: () => true, async send(m) { if (fail) throw permanent(); sent.push(m); return { messageId: 'm' }; } };
    const { hub, store } = make([prov]);
    await hub.send({ template: 'welcome', to: 'a@b.co', data: {} });
    fail = false;
    const r = await hub.resend(store.rows[0].id);
    assert.equal(r.status, 'sent'); assert.equal(sent.length, 1);
});

test('escapes data so a hostile value cannot inject markup', async () => {
    const p = ok(); const { hub } = make([p]);
    await hub.send({ template: 'notification', to: 'a@b.co', data: { title: 'T', message: '<script>alert(1)</script>' } });
    assert.ok(!p.sent[0].html.includes('<script>alert(1)'));
});

test('SNS hard bounce suppresses the address', async () => {
    const { hub, store } = make([ok()]);
    const evt = { notificationType: 'Bounce', mail: { messageId: 'sesid', destination: ['gone@x.co'] }, bounce: { bounceType: 'Permanent', bouncedRecipients: [{ emailAddress: 'gone@x.co' }] } };
    const body = JSON.stringify({ Type: 'Notification', Message: JSON.stringify(evt), MessageId: 'n1', TopicArn: 'arn:aws:sns:ap-south-1:1:t' });
    await hub.send({ template: 'welcome', to: 'gone@x.co', data: {} });
    store.rows[0].provider_message_id = 'sesid';
    await hub.handleSns({ body, verify: false });
    assert.equal(store.rows[0].status, 'bounced');
    assert.equal(await store.isSuppressed('gone@x.co'), true);
});

test('with no provider configured nothing pretends to be sent', async () => {
    const { hub, store } = make([]);
    const r = await hub.send({ template: 'welcome', to: 'a@b.co', data: {} });
    assert.equal(r.status, 'skipped'); assert.equal(store.rows[0].status, 'skipped');
});

test('a broken log database never stops the email', async () => {
    const p = ok();
    const store = createMemoryStore();
    store.begin = async () => { throw new Error('db down'); };
    store.getSettings = async () => { throw new Error('db down'); };
    const hub = createEmailHub({ config, logger: quiet, store, providers: [p] });
    const r = await hub.send({ template: 'passwordReset', to: 'a@b.co', data: SAMPLES.passwordReset });
    assert.equal(r.status, 'sent'); assert.equal(p.sent.length, 1);
});

test('provider chain: only configured providers, MAIL_PROVIDER pin, custom provider plugs in', () => {
    const { buildProviders, resendProvider } = require('../src/hub/providers');
    const names = (env, extra) => buildProviders({ config, env, extra }).map((p) => p.name);
    assert.deepEqual(names({}), []);
    assert.deepEqual(names({ SMTP_HOST: 'h' }), ['smtp']);
    assert.deepEqual(names({ SMTP_HOST: 'h', RESEND_API_KEY: 'k' }), ['resend', 'smtp']);
    assert.deepEqual(names({ SMTP_HOST: 'h', RESEND_API_KEY: 'k', EMAIL_PROVIDERS: 'smtp' }), ['smtp']);
    assert.deepEqual(names({ SMTP_HOST: 'h', MAIL_PROVIDER: 'smtp' }), ['smtp']);
    assert.deepEqual(names({ EMAIL_PROVIDERS: 'postmark' }, [{ name: 'postmark', isConfigured: () => true, send: async () => ({}) }]), ['postmark']);
    assert.equal(resendProvider({}).isConfigured(), false);
});

test('resend provider maps a 4xx to a permanent failure', async () => {
    const { resendProvider, classifyError } = require('../src/hub/providers');
    const p = resendProvider({ RESEND_API_KEY: 'k' }, async () => ({ ok: false, status: 422, json: async () => ({ message: 'bad address' }) }));
    await assert.rejects(() => p.send({ from: 'a', to: 'b', subject: 's', html: 'h' }), (e) => classifyError(e) === 'permanent');
    const q = resendProvider({ RESEND_API_KEY: 'k' }, async () => ({ ok: false, status: 503, json: async () => ({}) }));
    await assert.rejects(() => q.send({ from: 'a', to: 'b', subject: 's', html: 'h' }), (e) => classifyError(e) === 'transient');
});

test('a message can carry its own sender name, and others keep the default', async () => {
    const p = ok(); const { hub, store } = make([p]);
    await hub.sendRaw({ to: 'a@example.com', subject: 'Hello', html: '<p>Hi</p>', category: 'auth', idempotencyKey: 'name-1', fromName: 'Baalvion RankDesk' });
    await hub.sendRaw({ to: 'b@example.com', subject: 'Hello', html: '<p>Hi</p>', category: 'auth', idempotencyKey: 'name-2' });
    await hub.sendRaw({ to: 'c@example.com', subject: 'Hello', html: '<p>Hi</p>', category: 'auth', idempotencyKey: 'name-3', fromName: 'Bad"Name\r\nBcc: x@example.com' });
    const from = (to) => store.rows.find((r) => r.recipient === to).sender;
    assert.match(from('a@example.com'), /^"Baalvion RankDesk" </);
    assert.ok(from('b@example.com').startsWith(`"${config.fromName}" <`) || from('b@example.com').startsWith(`"Baalvion" <`));
    assert.ok(!/[\r\n]/.test(from('c@example.com')), 'a sender name cannot inject a header');
});
