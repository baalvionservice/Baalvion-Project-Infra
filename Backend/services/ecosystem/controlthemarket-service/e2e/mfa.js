'use strict';
// Staff pages with two-factor required. Run after journey.js, while the local stack is up.
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const local = path.join(__dirname, '../.local');
const secrets = JSON.parse(fs.readFileSync(path.join(local, 'secrets.json'), 'utf8'));
const AUTH = 'http://127.0.0.1:3101/v1/auth';
const API = 'http://127.0.0.1:3121/v1';

const totp = (secret) => {
  const bits = [...secret.replace(/=+$/, '')].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = crypto.createHmac('sha1', key).update(counter).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
};
const call = async (url, token, body) => {
  const res = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  return { status: res.status, data: json?.data ?? json, code: json?.error?.code };
};

(async () => {
  const api = spawn(process.execPath, ['index.js'], {
    cwd: path.join(__dirname, '..'), stdio: 'ignore',
    env: { ...process.env, PORT: '3121', CTM_REQUIRE_STAFF_MFA: 'true', JWT_PUBLIC_KEY: fs.readFileSync(path.join(local, 'jwt.pub'), 'utf8'),
      CTM_PAYOUT_KEY: secrets.payout, DB_HOST: '127.0.0.1', DB_PORT: '55433', DB_NAME: 'ctm_local', DB_USER: 'postgres', DB_PASSWORD: secrets.db },
  });
  let failed = 0;
  const check = (label, ok, extra) => { if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : ` :: ${JSON.stringify(extra)}`}`); };
  try {
    for (let i = 0; i < 50; i += 1) {
      if (await fetch('http://127.0.0.1:3121/health').then((r) => r.ok, () => false)) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    const email = `mfa${Date.now()}@example.com`;
    const password = 'Str0ng-Passw0rd!9x';
    await call(`${AUTH}/register`, null, { email, password, fullName: 'Two Factor' });
    execFileSync(process.execPath, [path.join(__dirname, '../scripts/local.mjs'), 'admin', email]);
    const { data } = await call(`${AUTH}/login`, null, { email, password });
    const before = await call(`${API}/admin/overview`, data.accessToken);
    check('staff without two-factor are blocked', before.code === 'MFA_REQUIRED', before);
    const setup = await call(`${AUTH}/mfa/enable`, data.accessToken, {});
    const done = await call(`${AUTH}/mfa/verify`, data.accessToken, { code: totp(setup.data.secret) });
    check('two-factor set up', done.status === 200, done);
    const after = await call(`${API}/admin/overview`, data.accessToken);
    check('staff with two-factor are let in', after.status === 200, after);
  } finally {
    api.kill();
  }
  process.exit(failed ? 1 : 0);
})();
