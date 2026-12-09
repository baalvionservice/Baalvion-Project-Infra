'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const { accountEmail } = require('../service/accountEmail');

const req = { headers: { authorization: 'Bearer x' } };

test('the sign-in address replaces whatever was typed, and failure saves nothing', async () => {
    delete process.env.AUTH_API_URL;
    assert.strictEqual(await accountEmail(req, 'typed@example.com'), 'typed@example.com');
    process.env.AUTH_API_URL = 'http://auth.test/v1/auth';
    const reply = (data, ok = true) => async () => ({ ok, json: async () => ({ data }) });
    assert.strictEqual(await accountEmail(req, 'victim@example.com', reply({ email: 'mine@example.com' })), 'mine@example.com');
    const log = console.error;
    console.error = () => {};
    for (const fetcher of [reply({}), reply({ email: 'x@example.com' }, false), async () => { throw new Error('down'); }]) {
        await assert.rejects(accountEmail(req, 'victim@example.com', fetcher), { statusCode: 503 });
    }
    console.error = log;
    delete process.env.AUTH_API_URL;
});
