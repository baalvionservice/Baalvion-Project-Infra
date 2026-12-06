// Integration test against a real Postgres. Run: PG_TEST_URL=postgres://... node --test test/pgstore.integration.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const url = process.env.PG_TEST_URL;
const { createPgStore } = require('../src/hub/pgStore');
const { createEmailHub } = require('../src/hub/EmailHub');
const { loadConfig } = require('../src/config');

test('pg store: dedupe, retry claim, admin settings, stats', { skip: !url }, async () => {
    const { Pool } = require(process.env.PG_MODULE || 'pg');
    const pool = new Pool({ connectionString: url });
    await pool.query('DROP SCHEMA IF EXISTS email CASCADE');
    const store = createPgStore(pool, { logger: { warn() {}, info() {}, error() {}, log() {} } });
    let fail = true; const sent = [];
    const prov = { name: 'p', isConfigured: () => true, async send(m) { if (fail) throw Object.assign(new Error('t'), { name: 'ThrottlingException' }); sent.push(m); return { messageId: 'id-' + sent.length }; } };
    const hub = createEmailHub({ config: loadConfig({}), logger: { warn() {}, info() {}, error() {}, log() {} }, store, providers: [prov] });

    const a = await hub.send({ template: 'welcome', to: 'a@b.co', data: {}, idempotencyKey: 'k1' });
    assert.equal(a.status, 'retrying');
    assert.equal((await hub.send({ template: 'welcome', to: 'a@b.co', data: {}, idempotencyKey: 'k1' })).status, 'duplicate');
    // not due yet
    assert.equal(await hub.processOutbox(), 0);
    await pool.query("UPDATE email.email_log SET next_attempt_at = now() - interval '1 second'");
    fail = false;
    // two workers racing must send exactly once
    const [n1, n2] = await Promise.all([hub.processOutbox(), hub.processOutbox()]);
    assert.equal(n1 + n2, 1);
    assert.equal(sent.length, 1);
    const row = (await store.list({}))[0];
    assert.equal(row.status, 'sent'); assert.equal(row.provider_message_id, 'id-1');

    await store.setOverride('creditsLow', { enabled: false, subject: null }, 'tester');
    assert.equal((await hub.send({ template: 'creditsLow', to: 'a@b.co', data: {} })).status, 'disabled-template');
    await store.setSetting('categories', { billing: false }, 'tester');
    assert.deepEqual((await store.getSettings()).categories, { billing: false });
    await store.suppress('X@Y.co', 'bounced');
    assert.equal(await store.isSuppressed('x@y.co'), true);
    await store.updateStatus('id-1', 'delivered', {});
    assert.equal((await store.get('id-1')).status, 'delivered');
    const st = await store.stats(24);
    assert.equal(st.byStatus.delivered, 1);
    assert.equal(await store.purgeOlderThan(30), 0);
    await pool.end();
});
