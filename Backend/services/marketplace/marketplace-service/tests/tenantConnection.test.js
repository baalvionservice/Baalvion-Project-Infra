'use strict';
/**
 * The request transaction must be committed BEFORE the response is sent. Committing after
 * made the live deal-room check flaky: a client that acted on "201 created" straight away
 * could read the deal back as 404, because the commit had not landed yet.
 */
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { tenantConnection } = require('../middleware/tenantConnection');

const events = [];
let failCommit = false;
const fakeSequelize = {
    query: async () => [[], 0],
    transaction: async () => ({
        commit: () => new Promise((resolve, reject) => setTimeout(() => {
            events.push('commit');
            failCommit ? reject(new Error('serialization failure')) : resolve();
        }, 50)),
        rollback: async () => { events.push('rollback'); },
    }),
};

const app = express();
app.use((req, _res, next) => { req.user = { orgId: 'org-1', roles: [] }; next(); });
app.use(tenantConnection(fakeSequelize));
app.post('/deals', (_req, res) => { events.push('handler'); res.status(201).json({ success: true, data: { id: 'd-1' } }); });

let server; let base;
test.before(async () => {
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());
test.beforeEach(() => { events.length = 0; failCommit = false; });

test('the client gets its answer only after the commit', async () => {
    const res = await fetch(`${base}/deals`, { method: 'POST' });
    events.push('client-received');
    assert.strictEqual(res.status, 201);
    assert.deepStrictEqual(await res.json(), { success: true, data: { id: 'd-1' } });
    assert.deepStrictEqual(events, ['handler', 'commit', 'client-received']);
});

test('a failed commit is reported, not passed off as success', async () => {
    failCommit = true;
    const res = await fetch(`${base}/deals`, { method: 'POST' });
    assert.strictEqual(res.status, 500);
    const body = await res.json();
    assert.strictEqual(body.success, false);
    assert.strictEqual(body.error.code, 'COMMIT_FAILED');
});
