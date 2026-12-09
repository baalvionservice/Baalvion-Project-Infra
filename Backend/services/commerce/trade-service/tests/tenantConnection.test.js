'use strict';
/**
 * The request transaction must be committed BEFORE the response is sent. Committing on
 * 'finish' answered first, so a client acting on the answer straight away could miss its
 * own write, and a failed commit was swallowed while the client was told it succeeded.
 * Pure unit test: a fake Sequelize, no database.
 */
jest.mock('../middleware/tenantContext', () => ({ currentTenant: () => ({ tenantId: 'org-1', bypass: false }) }));

const express = require('express');
const { tenantConnection } = require('../middleware/tenantConnection');

const events = [];
let failCommit = false;
const queries = [];
const fakeSequelize = {
    query: async (sql, options) => { queries.push({ sql, tx: options && options.transaction ? options.transaction.id : null }); return [[], 0]; },
    transaction: async () => {
        const tx = {
            id: 'tx-' + Math.random().toString(36).slice(2, 8),
            commit: () => new Promise((resolve, reject) => setTimeout(() => {
                events.push('commit');
                failCommit ? reject(new Error('serialization failure')) : resolve();
            }, 50)),
            rollback: async () => { events.push('rollback'); },
        };
        return tx;
    },
};

const app = express();
app.use(tenantConnection(fakeSequelize));
app.post('/orders', (_req, res) => { events.push('handler'); res.status(201).json({ success: true, data: { id: 'o-1' } }); });
app.post('/late-write', (_req, res) => {
    res.status(202).json({ success: true });
    // Fired after responding, without waiting: must not be sent to the finished transaction.
    setTimeout(() => { fakeSequelize.query('INSERT late').then(() => events.push('late-ok')); }, 120);
});

let server; let base;
beforeAll(async () => {
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => new Promise((r) => server.close(r)));
beforeEach(() => { events.length = 0; queries.length = 0; failCommit = false; });

test('the client gets its answer only after the commit', async () => {
    const res = await fetch(`${base}/orders`, { method: 'POST' });
    events.push('client-received');
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ success: true, data: { id: 'o-1' } });
    expect(events).toEqual(['handler', 'commit', 'client-received']);
});

test('a failed commit is reported, not passed off as success', async () => {
    failCommit = true;
    const res = await fetch(`${base}/orders`, { method: 'POST' });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('COMMIT_FAILED');
});

test('work fired after the response does not use the finished transaction', async () => {
    const res = await fetch(`${base}/late-write`, { method: 'POST' });
    expect(res.status).toBe(202);
    await new Promise((r) => setTimeout(r, 250));
    expect(events).toContain('late-ok');
    const late = queries.find((q) => q.sql === 'INSERT late');
    expect(late.tx).toBeNull();
});
