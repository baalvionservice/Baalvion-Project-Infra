// Real login service + real media service. Only the database is a throwaway one.
const fs = require('fs');
const { execFileSync } = require('child_process');
const speakeasy = require(require.resolve('speakeasy', { paths: [process.env.AUTH_DIR] }));
const AUTH = 'http://localhost:3101/v1/auth';
const MEDIA = 'http://localhost:3106/api/v1';
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && extra ? ' :: ' + extra : ''}`); };
const call = async (base, method, url, { token, body, cookie, headers } = {}) => {
  const res = await fetch(base + url, {
    method,
    headers: { 'X-Forwarded-For': visitor, ...(Buffer.isBuffer(body) ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, data: json.data ?? json, error: json.error, cookie: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
};
const why = (r) => `${r.status} ${r.error?.code || ''} ${r.error?.message || ''}`;
const sql = (q) => execFileSync('docker', ['exec', 'consolidated-postgres-1', 'psql', '-U', 'baalvion_app', '-d', 'media_e2e', '-Atc', q]).toString().trim();
const pw = 'Str0ng-Passw0rd!9x';
let visitor = '203.0.113.1';
(async () => {
  const reg = await call(AUTH, 'POST', '/register', { body: { email: 'creator@example.com', password: pw, fullName: 'Real Creator' } });
  check('sign up', reg.status < 300 && reg.data.accessToken, why(reg));
  check('sign up sets the session cookie', reg.cookie.includes('baalvion_refresh='), reg.cookie);
  const me = await call(MEDIA, 'PUT', '/media-creators/me', { token: reg.data.accessToken, body: { display_name: 'Real Creator', email: 'creator@example.com', channel_url: 'https://example.com/real' } });
  check('real login token is accepted by the media service', me.status === 200, why(me));
  const dup = await call(AUTH, 'POST', '/register', { body: { email: 'creator@example.com', password: pw, fullName: 'Again' } });
  check('same email cannot register twice', dup.status === 409, why(dup));
  const weak = await call(AUTH, 'POST', '/register', { body: { email: 'weak@example.com', password: 'short', fullName: 'Weak Person' } });
  check('a password under 8 characters is refused', weak.status === 400, why(weak));
  const bad = await call(AUTH, 'POST', '/login', { body: { email: 'creator@example.com', password: 'wrong-password-1' } });
  check('wrong password refused', bad.status === 401, why(bad));
  const login = await call(AUTH, 'POST', '/login', { body: { email: 'creator@example.com', password: pw } });
  check('log in', login.status === 200 && login.data.accessToken, why(login));
  const refresh = await call(AUTH, 'POST', '/refresh', { cookie: login.cookie });
  check('session restores from the cookie', refresh.status === 200 && refresh.data.accessToken, why(refresh));

  const forgot = await call(AUTH, 'POST', '/forgot-password', { body: { email: 'creator@example.com' } });
  check('ask for a password reset', forgot.status === 200, why(forgot));
  await new Promise((r) => setTimeout(r, 1500));
  const log = fs.readFileSync(process.env.AUTH_LOG, 'utf8');
  const link = [...log.matchAll(/(https?:\/\/[^\s"']*reset[^\s"']*token=([A-Za-z0-9._-]+))/gi)].pop();
  check('a reset link is produced', Boolean(link), 'no link in log');
  if (link) {
    console.log('     reset link points to:', link[1].split('?')[0]);
    const reset = await call(AUTH, 'POST', '/reset-password', { body: { token: link[2], password: 'N3w-Passw0rd!7q', newPassword: 'N3w-Passw0rd!7q' } });
    check('reset the password', reset.status === 200, why(reset));
    const fresh = await call(AUTH, 'POST', '/login', { body: { email: 'creator@example.com', password: 'N3w-Passw0rd!7q' } });
    check('log in with the new password', fresh.status === 200, why(fresh));
  }

  const many = [];
  for (let i = 0; i < 30; i++) { visitor = '198.51.100.' + (i + 1); many.push((await call(AUTH, 'POST', '/register', { body: { email: 'v' + i + '@example.com', password: pw, fullName: 'Visitor ' + i } })).status); }
  check('30 different visitors can all sign up', many.every((st) => st === 201), many.join(','));
  visitor = '192.0.2.9';
  const one = [];
  for (let i = 0; i < 30; i++) one.push((await call(AUTH, 'POST', '/register', { body: { email: 'same' + i + '@example.com', password: pw, fullName: 'Same Address' } })).status);
  check('one address is still limited (' + one.filter((st) => st === 201).length + ' allowed per hour)', one.includes(429));
  visitor = '203.0.113.2';

  // Staff and two-factor
  await call(AUTH, 'POST', '/register', { body: { email: 'boss@example.com', password: pw, fullName: 'Real Boss' } });
  sql("update auth.team_members set role='super_admin' where user_id=(select id from auth.users where email='boss@example.com')");
  let boss = (await call(AUTH, 'POST', '/login', { body: { email: 'boss@example.com', password: pw } })).data.accessToken;
  const who = await call(MEDIA, 'GET', '/staff/me', { token: boss });
  check('super admin is recognised from the real token', who.data.role === 'super_admin', JSON.stringify(who.data));
  const blocked = await call(MEDIA, 'GET', '/media/staff/brands', { token: boss });
  check('staff without two-factor are blocked', blocked.status === 403 && blocked.error.code === 'MFA_REQUIRED', why(blocked));
  const enable = await call(AUTH, 'POST', '/mfa/enable', { token: boss });
  check('start two-factor setup', enable.status === 200 && enable.data.secret, why(enable));
  const code = () => speakeasy.totp({ secret: enable.data.secret, encoding: 'base32' });
  const verify = await call(AUTH, 'POST', '/mfa/verify', { token: boss, body: { code: code() } });
  check('confirm two-factor', verify.status === 200, why(verify));
  const allowed = await call(MEDIA, 'GET', '/media/staff/brands', { token: boss });
  check('staff with two-factor are let in', allowed.status === 200, why(allowed));
  const second = await call(AUTH, 'POST', '/login', { body: { email: 'boss@example.com', password: pw } });
  check('next login asks for the code', second.data.mfa_required === true, why(second));
  const done = await call(AUTH, 'POST', '/mfa/challenge', { body: { challengeToken: second.data.challengeToken, code: code() } });
  check('code completes the login', done.status === 200 && done.data.accessToken, why(done));

  // Virus scanning with a real scanner
  const upload = (buf) => call(MEDIA, 'POST', '/media/documents?kind=identity&name=id.pdf', { token: refresh.data.accessToken, body: buf, headers: { 'Content-Type': 'application/pdf' } });
  const clean = await upload(Buffer.from('%PDF-1.4 ordinary document'));
  check(`clean file stored (scan: ${clean.data.scan})`, clean.status === 201 && clean.data.scan === 'clean', why(clean));
  const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$' + 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
  const virus = await upload(Buffer.from(`%PDF-1.4 ${eicar}`));
  check('test virus refused', virus.status === 400, why(virus));
  console.log(failures ? `${failures} FAILURES` : 'ALL CHECKS PASSED');
})().catch((e) => { console.log('CRASH', e.message); process.exit(1); });
