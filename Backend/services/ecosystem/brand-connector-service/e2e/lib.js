const path = require('path');
const fs = require('fs');
const jwt = require(require.resolve('jsonwebtoken', { paths: [process.cwd()] }));
const key = fs.readFileSync(process.env.E2E_KEY || path.join(__dirname, 'test.key'));
const BASE = process.env.BASE || 'http://localhost:3106/api/v1';
const token = (sub, roles = ['member'], claims = {}) => jwt.sign({ sub: String(sub), sid: 'test-session-' + sub, jti: require('crypto').randomUUID(), roles, org_id: '00000000-0000-0000-0000-000000000001', email_verified: true, ...claims },
  key, { algorithm: 'RS256', issuer: 'baalvion-auth', audience: 'baalvion-platform', expiresIn: '1h', keyid: 'test' });
let failures = 0;
async function call(who, method, url, body, headers = {}) {
  const res = await fetch(BASE + url, {
    method,
    headers: { ...(who ? { Authorization: `Bearer ${who}` } : {}), ...(Buffer.isBuffer(body) ? {} : { 'Content-Type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body),
  });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data: data && data.success !== undefined ? data.data : data, error: data && data.error, headers: res.headers };
}
function expect(label, res, status) {
  const ok = res.status === status;
  if (!ok) failures += 1;
  if (!ok) console.log(`FAIL ${label}: got ${res.status} want ${status} ${res.error ? res.error.code + ' ' + res.error.message : ''}`);
  return res.data;
}
const check = (label, condition) => { if (!condition) { failures += 1; console.log(`FAIL ${label}`); } };
module.exports = { token, call, expect, check, done: () => { console.log(failures ? `${failures} FAILURES` : 'ALL CHECKS PASSED'); process.exitCode = failures ? 1 : 0; } };
