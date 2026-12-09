'use strict';
// Sign-in with Google passed through the gateway, against a stand-in auth-service.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const path = require('node:path');

const calls = [];
let callbackReply;
const upstream = http.createServer((req, res) => {
    calls.push({ url: req.url, cookie: req.headers.cookie || '', method: req.method });
    if (req.url === '/oauth-providers') return res.setHeader('content-type', 'application/json').end(JSON.stringify({ success: true, data: { google: true } }));
    if (req.url.startsWith('/oauth/google/start')) {
        res.writeHead(302, { location: 'https://accounts.google.com/o/oauth2/v2/auth?state=s', 'set-cookie': 'oauth_tx=abc; Path=/; HttpOnly' });
        return res.end();
    }
    if (req.url.startsWith('/oauth/google/callback')) {
        res.writeHead(302, callbackReply);
        return res.end();
    }
    if (req.url.startsWith('/oauth/apple/callback')) {
        let body = '';
        req.on('data', (c) => { body += c; });
        return req.on('end', () => { calls.push({ appleBody: body, method: req.method, type: req.headers['content-type'] }); res.writeHead(302, callbackReply); res.end(); });
    }
    if (req.url === '/refresh') {
        const claims = Buffer.from(JSON.stringify({ sub: 'u1', sid: 's1', org_id: 'o1', roles: [], exp: Math.floor(Date.now() / 1000) + 900 })).toString('base64url');
        res.setHeader('content-type', 'application/json');
        res.setHeader('set-cookie', 'baalvion_refresh=rotated; Path=/; HttpOnly');
        return res.end(JSON.stringify({ success: true, data: { accessToken: `h.${claims}.s` } }));
    }
    res.statusCode = 404;
    return res.end();
});

let base;
let server;
test.before(async () => {
    await new Promise((r) => { upstream.listen(0, '127.0.0.1', r); });
    process.env.AUTH_SERVICE_URL = `http://127.0.0.1:${upstream.address().port}`;
    // Sessions are kept in memory for this test, and no Redis connection is opened.
    const redis = require.resolve(path.join(__dirname, '../lib/redis'));
    require.cache[redis] = { id: redis, filename: redis, loaded: true, exports: { on: () => {}, get: async () => null, set: async () => {}, del: async () => {}, isOrgSuspended: async () => false } };
    const sessions = require.resolve(path.join(__dirname, '../lib/redisSession'));
    require.cache[sessions] = { id: sessions, filename: sessions, loaded: true, exports: { createSession: async (s) => { calls.push({ session: s.sid }); }, getSession: async () => null, revoke: async () => {}, updateSession: async () => {} } };
    const express = require('express');
    const config = require('../config/appConfig');
    config.authServiceUrl = process.env.AUTH_SERVICE_URL;
    const app = express();
    app.use(require('cookie-parser')());
    app.use('/auth', require('../routes/auth'));
    await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
    base = `http://127.0.0.1:${server.address().port}/auth`;
});
test.after(() => { server.closeAllConnections(); server.close(); upstream.closeAllConnections(); upstream.close(); });

test('says which providers are set up', async () => {
    assert.deepStrictEqual(await (await fetch(`${base}/oauth-providers`)).json(), { google: true });
});

test('start sends the browser to the provider with the state cookie', async () => {
    const r = await fetch(`${base}/oauth/google/start?app=https://ai.example&returnTo=/dashboard`, { redirect: 'manual' });
    assert.strictEqual(r.status, 302);
    assert.match(r.headers.get('location'), /^https:\/\/accounts\.google\.com/);
    assert.match(r.headers.getSetCookie().join(), /oauth_tx=abc/);
});

test('a good callback becomes a gateway session; the provider token cookie is not passed on', async () => {
    callbackReply = { location: 'https://ai.example/dashboard?oauth=ok', 'set-cookie': ['oauth_tx=; Path=/; Max-Age=0', 'baalvion_refresh=first; Path=/; HttpOnly'] };
    const r = await fetch(`${base}/oauth/google/callback?code=c&state=s`, { redirect: 'manual', headers: { cookie: 'oauth_tx=abc' } });
    assert.strictEqual(r.status, 302);
    assert.strictEqual(r.headers.get('location'), 'https://ai.example/dashboard?oauth=ok');
    const cookies = r.headers.getSetCookie().join('\n');
    assert.match(cookies, /baalvion_refresh=rotated/);
    assert.doesNotMatch(cookies, /=first/);
    assert.ok(calls.some((c) => c.url === '/refresh' && c.cookie === 'baalvion_refresh=first'));
    assert.ok(calls.some((c) => c.session === 's1'));
});

test('a refused callback creates no session', async () => {
    calls.length = 0;
    callbackReply = { location: 'https://ai.example/login?oauth_error=provider_denied' };
    const r = await fetch(`${base}/oauth/google/callback?error=access_denied`, { redirect: 'manual' });
    assert.strictEqual(r.headers.get('location'), 'https://ai.example/login?oauth_error=provider_denied');
    assert.ok(!calls.some((c) => c.url === '/refresh' || c.session));
});

test('Apple comes back by POST: the answer is passed to auth-service as a form, the session is made, the browser is sent on with a GET', async () => {
    calls.length = 0;
    callbackReply = { location: 'https://ai.example/dashboard?oauth=ok', 'set-cookie': ['oauth_tx=; Path=/; Max-Age=0; Secure; HttpOnly', 'baalvion_refresh=first; Path=/; Secure; HttpOnly'] };
    const r = await fetch(`${base}/oauth/apple/callback`, {
        method: 'POST', redirect: 'manual',
        headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: 'oauth_tx=abc' },
        body: new URLSearchParams({ code: 'c', state: 's', user: '{"name":{"firstName":"Asha"}}' }),
    });
    assert.strictEqual(r.status, 303);
    assert.strictEqual(r.headers.get('location'), 'https://ai.example/dashboard?oauth=ok');
    const sent = calls.find((c) => c.appleBody !== undefined);
    assert.strictEqual(sent.method, 'POST');
    assert.match(sent.type, /x-www-form-urlencoded/);
    const form = new URLSearchParams(sent.appleBody);
    assert.strictEqual(form.get('code'), 'c');
    assert.strictEqual(form.get('state'), 's');
    assert.match(form.get('user'), /Asha/);
    assert.match(r.headers.getSetCookie().join(','), /baalvion_refresh=rotated/);
    assert.ok(calls.some((c) => c.session === 's1'));
});

test('other providers are not offered here', async () => {
    assert.strictEqual((await fetch(`${base}/oauth/github/start`, { redirect: 'manual' })).status, 404);
});
