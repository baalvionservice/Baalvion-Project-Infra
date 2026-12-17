'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

process.env.GOOGLE_OAUTH_CLIENT_ID = 'cid';
process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'cs';
process.env.RESEARCH_TOKEN_KEY = 'ab'.repeat(32);
process.env.RESEARCH_SITE_URL = 'https://research.example';
delete process.env.RESEARCH_STATE_KEY;
const g = require('../service/googleChannels');

test('connecting asks only for the two read-only scopes; revenue is a separate request', () => {
  const base = new URL(g.authorizeUrl('u1').url).searchParams;
  assert.deepEqual(base.get('scope').split(' '), g.BASE_SCOPES);
  assert.ok(!base.get('scope').includes(g.MONEY_SCOPE));
  assert.equal(base.get('include_granted_scopes'), 'false');
  const rev = new URL(g.authorizeUrl('u1', { mode: 'revenue' }).url).searchParams;
  assert.ok(rev.get('scope').includes(g.MONEY_SCOPE));
});

test('state is bound to the browser nonce, user and mode', () => {
  const { url, nonce } = g.authorizeUrl('u7', { mode: 'revenue' });
  const state = new URL(url).searchParams.get('state');
  assert.deepEqual(g.readState(state, nonce), { userId: 'u7', mode: 'revenue' });
  assert.equal(g.readState(state, 'someone-elses-nonce'), null);
  assert.equal(g.readState(state, ''), null);
  assert.equal(g.readState(state, undefined), null);
});

test('state expires, and cannot be altered', () => {
  const old = g.makeState('u1', Date.now() - 3_600_000, { nonce: 'n' });
  assert.equal(g.readState(old, 'n'), null);
  const s = g.makeState('u1', Date.now(), { nonce: 'n' });
  assert.equal(g.readState(s.replace('.base.', '.revenue.'), 'n'), null);
  assert.equal(g.readState(s.slice(0, -2) + 'xx', 'n'), null);
  assert.equal(g.readState('a.b.c', 'n'), null);
});

test('state is signed with a key that is not the token-encryption key', () => {
  const s = g.makeState('u1', Date.now(), { nonce: 'n' });
  const payload = s.split('.').slice(0, 5).join('.');
  const withTokenKey = crypto.createHmac('sha256', g.config().tokenKey).update(payload).digest('base64url');
  assert.equal(g.readState(`${payload}.${withTokenKey}`, 'n'), null);
  const withRawKey = crypto.createHmac('sha256', Buffer.from(g.config().tokenKey, 'hex')).update(payload).digest('base64url');
  assert.equal(g.readState(`${payload}.${withRawKey}`, 'n'), null);
});

test('refresh tokens sealed with the existing token key still decrypt', () => {
  const key = Buffer.from(process.env.RESEARCH_TOKEN_KEY, 'hex');
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update('rt-old-token', 'utf8'), c.final()]);
  const legacy = [iv, c.getAuthTag(), body].map((b) => b.toString('base64')).join('.');
  assert.equal(g.unseal(legacy), 'rt-old-token');
  assert.equal(g.unseal(g.seal('rt-new')), 'rt-new');
});

test('the nonce cookie is HttpOnly, SameSite=Lax, limited to the connect path, Secure on https', () => {
  const c = g.nonceCookie('abc');
  assert.match(c, /HttpOnly/);
  assert.match(c, /SameSite=Lax/);
  assert.match(c, /Path=\/api\/connect/);
  assert.match(c, /Max-Age=600/);
  assert.match(c, /Secure/);
  assert.match(g.nonceCookie('', { clear: true }), /Max-Age=0/);
  assert.equal(g.cookieOf('a=1; rc_nonce=xyz; b=2'), 'xyz');
  assert.equal(g.cookieOf('a=1'), '');
});

test('connecting opens on the account the person signed in with, when it is known', () => {
  const hinted = new URL(g.authorizeUrl('u1', { loginHint: 'creator@example.com' }).url).searchParams;
  assert.equal(hinted.get('login_hint'), 'creator@example.com');
  assert.equal(new URL(g.authorizeUrl('u1').url).searchParams.has('login_hint'), false);
});
