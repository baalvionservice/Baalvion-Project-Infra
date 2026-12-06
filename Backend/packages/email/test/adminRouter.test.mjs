import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let express;
try { express = require(process.env.EXPRESS_MODULE || 'express'); } catch { /* express not installed here */ }
const { createEmailAdminRouter } = require('../src/hub/adminRouter');
const { createEmailHub } = require('../src/hub/EmailHub');
const { createMemoryStore } = require('../src/hub/memoryStore');
const { loadConfig } = require('../src/config');
const { TEMPLATE_NAMES } = require('../src/templates');

test('admin API: stats, templates, preview of every template, switches, locked auth mail, resend, test-send', { skip: !express }, async () => {
    const sent = [];
    const prov = { name: 'p', isConfigured: () => true, async send(m) { sent.push(m); return { messageId: 'm' + sent.length }; } };
    const quiet = { info() {}, warn() {}, error() {}, log() {} };
    const hub = createEmailHub({ config: loadConfig({}), logger: quiet, store: createMemoryStore(), providers: [prov] });
    const app = express(); app.use(express.json()); app.use('/e', createEmailAdminRouter({ express, hub }));
    const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}/e`;
    const call = async (path, method = 'GET', body) => { const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
    try {
        const tpls = await call('/templates');
        assert.equal(tpls.json.items.length, TEMPLATE_NAMES.length);
        assert.equal(tpls.json.items.find((t) => t.name === 'passwordReset').locked, true);
        for (const t of TEMPLATE_NAMES) { const p = await call(`/templates/${t}/preview`); assert.equal(p.status, 200, t); assert.ok(p.json.html.length > 200 && p.json.subject, t); }
        assert.equal((await call('/templates/passwordReset', 'PUT', { enabled: false })).status, 400);
        assert.equal((await call('/templates/invoice', 'PUT', { enabled: false, subject: 'X' })).status, 200);
        assert.equal((await call('/templates/nope/preview')).status, 404);
        const ts = await call('/templates/welcome/test-send', 'POST', { to: 'admin@example.com' });
        assert.equal(ts.json.status, 'sent');
        const logs = await call('/logs'); assert.equal(logs.json.items.length, 1);
        assert.equal((await call(`/logs/${logs.json.items[0].id}`)).status, 200);
        assert.equal((await call('/settings', 'PUT', { sendingEnabled: false, categories: { billing: false, auth: false } })).status, 200);
        const st = (await call('/settings')).json; assert.equal(st.sendingEnabled, false); assert.deepEqual(st.categories, { billing: false });
        const stats = await call('/stats'); assert.equal(stats.json.configured, true);
    } finally { srv.close(); }
});
